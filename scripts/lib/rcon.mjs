// Source RCON over a raw socket. Four int32 fields and two null terminators —
// small enough that a dependency would cost more than it saves.
import net from 'node:net';
import { RCON_HOST, RCON_PORT, RCON_PASSWORD } from './paths.mjs';

export const TYPE_RESPONSE = 0;
export const TYPE_COMMAND = 2;
export const TYPE_AUTH_RESPONSE = 2;
export const TYPE_AUTH = 3;

export function encodePacket(id, type, body) {
  // utf8, not 'ascii'. Node's 'ascii' is not 7-bit-clean: on encode it masks
  // each code unit to 8 bits, and on decode (buffer.toString('ascii', ...))
  // it masks each byte to 7 bits — a different, bigger corruption on the read
  // path. Either way a non-ASCII character is silently mangled rather than
  // rejected. Minecraft's RCON carries UTF-8 in practice, and the length
  // field below is measured from the encoded bytes either way, so framing is
  // unaffected. For pure-ASCII bodies the two encodings are byte-identical.
  const payload = Buffer.from(body, 'utf8');
  const buf = Buffer.alloc(14 + payload.length);
  buf.writeInt32LE(10 + payload.length, 0);
  buf.writeInt32LE(id, 4);
  buf.writeInt32LE(type, 8);
  payload.copy(buf, 12);
  buf.writeUInt8(0, 12 + payload.length);
  buf.writeUInt8(0, 13 + payload.length);
  return buf;
}

export function decodePackets(buffer) {
  const packets = [];
  let offset = 0;
  while (buffer.length - offset >= 4) {
    const length = buffer.readInt32LE(offset);
    if (length < 10 || buffer.length - offset - 4 < length) break;
    packets.push({
      id: buffer.readInt32LE(offset + 4),
      type: buffer.readInt32LE(offset + 8),
      body: buffer.toString('utf8', offset + 12, offset + 4 + length - 2),
    });
    offset += 4 + length;
  }
  return { packets, rest: buffer.subarray(offset) };
}

export class Rcon {
  constructor({ host = RCON_HOST, port = RCON_PORT, password = RCON_PASSWORD, timeoutMs = 30000 } = {}) {
    Object.assign(this, { host, port, password, timeoutMs });
    this.socket = null;
    this.nextId = 1;
    this.pending = new Map();   // id -> {resolve, reject, chunks}
    this.buffer = Buffer.alloc(0);
  }

  connect() {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      socket.setTimeout(this.timeoutMs);
      const onConnectError = err => reject(this.#wrapError(err));
      socket.once('error', onConnectError);
      // socket.setTimeout is an idle timer for the socket's whole life, not
      // just the connect phase — it can fire while a command is in flight
      // (e.g. a slow /reload). By then connect()'s own reject is already
      // spent, so it must be safe to call again (a no-op on a settled
      // promise), and #failAll must run unconditionally to drain any
      // commands left pending — otherwise their promises never settle.
      socket.once('timeout', () => {
        const err = new Error('rcon: socket timed out');
        socket.destroy();
        reject(err);
        this.#failAll(err);
      });
      socket.once('connect', () => {
        socket.removeListener('error', onConnectError);
        socket.on('error', err => this.#failAll(this.#wrapError(err)));
        socket.on('data', chunk => this.#onData(chunk));
        this.socket = socket;
        this.#auth().then(resolve, reject);
      });
    });
  }

  // Deliberate 'rcon: ...' errors already carry the prefix; raw socket
  // errors (e.g. connect ECONNREFUSED 127.0.0.1:25575) don't, which makes
  // them invisible to a log grep for 'rcon:'. Wrap them, but keep the
  // original message text — ECONNREFUSED is the most useful token when the
  // server just isn't running.
  #wrapError(err) {
    if (err instanceof Error && err.message.startsWith('rcon:')) return err;
    const wrapped = new Error(`rcon: ${err.message}`);
    wrapped.cause = err;
    return wrapped;
  }

  async #auth() {
    const id = this.nextId++;
    const authed = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, chunks: [], isAuth: true });
    });
    this.socket.write(encodePacket(id, TYPE_AUTH, this.password));
    return authed;
  }

  // Minecraft splits long responses across packets. Sending an empty follow-up
  // command gives us a sentinel: when its id comes back, the real response is
  // complete. Cheap, and correct whether or not the server actually split.
  send(command) {
    if (!this.socket) throw new Error('rcon: not connected');
    const id = this.nextId++;
    const sentinelId = this.nextId++;
    const done = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, chunks: [] });
      this.pending.set(sentinelId, { resolve: () => {}, reject: () => {}, chunks: [], sentinelFor: id });
    });
    this.socket.write(encodePacket(id, TYPE_COMMAND, command));
    this.socket.write(encodePacket(sentinelId, TYPE_COMMAND, ''));
    return done;
  }

  #onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const { packets, rest } = decodePackets(this.buffer);
    this.buffer = rest;

    for (const packet of packets) {
      if (packet.id === -1) { this.#failAll(new Error('rcon: authentication failed')); return; }

      const entry = this.pending.get(packet.id);
      if (!entry) continue;

      if (entry.isAuth) {
        // The Source protocol allows a preliminary, empty SERVERDATA_RESPONSE_VALUE
        // (type 0) bearing the auth id before the real SERVERDATA_AUTH_RESPONSE
        // (type 2). Vanilla Minecraft appears not to send one, but resolving on
        // any packet with the right id — regardless of type — works only by
        // assumption. Check the type; a wrong-typed packet is ignored and auth
        // keeps waiting for the real response (or the idle timeout).
        if (packet.type !== TYPE_AUTH_RESPONSE) continue;
        this.pending.delete(packet.id);
        entry.resolve(this);
        continue;
      }

      if (entry.sentinelFor !== undefined) {
        const real = this.pending.get(entry.sentinelFor);
        this.pending.delete(packet.id);
        if (real) {
          this.pending.delete(entry.sentinelFor);
          real.resolve(real.chunks.join(''));
        }
        continue;
      }

      entry.chunks.push(packet.body);
    }
  }

  #failAll(err) {
    for (const [id, entry] of this.pending) { this.pending.delete(id); entry.reject(err); }
  }

  close() {
    this.socket?.end();
    this.socket = null;
    // Anything still awaiting a response (send() promises, or an in-flight
    // auth) would otherwise hang forever — close() previously touched only
    // the socket, never `pending`.
    this.#failAll(new Error('rcon: connection closed'));
  }
}

// One-shot helper for callers that do not want to manage a connection.
export async function rconSend(command, options) {
  const rcon = new Rcon(options);
  await rcon.connect();
  try { return await rcon.send(command); } finally { rcon.close(); }
}
