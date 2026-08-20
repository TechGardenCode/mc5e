// Exercises the Rcon class's state machine against an in-process fake server,
// built with node:net and speaking the framing encodePacket/decodePackets
// already implement. No Minecraft server is needed or started here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  Rcon,
  encodePacket,
  decodePackets,
  TYPE_RESPONSE,
  TYPE_AUTH,
  TYPE_AUTH_RESPONSE,
  TYPE_COMMAND,
} from '../lib/rcon.mjs';

// Starts a fake RCON server on 127.0.0.1 with an OS-assigned port. `onPacket`
// is invoked as (id, type, body, socket) for every decoded packet from any
// connected client; test bodies drive server behaviour by writing
// encodePacket(...) responses directly to `socket`.
function startFakeServer(onPacket) {
  return new Promise((resolve) => {
    const server = net.createServer((socket) => {
      let buf = Buffer.alloc(0);
      socket.on('data', (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        const { packets, rest } = decodePackets(buf);
        buf = rest;
        for (const p of packets) onPacket(p.id, p.type, p.body, socket);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function stopFakeServer(server) {
  return new Promise((resolve) => server.close(resolve));
}

// The real command in send() is followed by an empty sentinel command. A
// server that behaves like Minecraft answers both with TYPE_RESPONSE; tests
// distinguish them by body: '' is always the sentinel.
function respondAuthOk(id, socket) {
  socket.write(encodePacket(id, TYPE_AUTH_RESPONSE, ''));
}

test('successful auth, then a single-packet command response is returned to the caller', { timeout: 5000 }, async () => {
  const { server, port } = await startFakeServer((id, type, body, socket) => {
    if (type === TYPE_AUTH) return respondAuthOk(id, socket);
    if (type === TYPE_COMMAND) socket.write(encodePacket(id, TYPE_RESPONSE, body === '' ? '' : 'ok'));
  });
  const rcon = new Rcon({ host: '127.0.0.1', port, password: 'x', timeoutMs: 2000 });
  try {
    await rcon.connect();
    const result = await rcon.send('list');
    assert.equal(result, 'ok');
  } finally {
    rcon.close();
    await stopFakeServer(server);
  }
});

test('failed auth (server replies with id -1) rejects with a clear error rather than hanging', { timeout: 5000 }, async () => {
  const { server, port } = await startFakeServer((id, type, body, socket) => {
    if (type === TYPE_AUTH) socket.write(encodePacket(-1, TYPE_AUTH_RESPONSE, ''));
  });
  const rcon = new Rcon({ host: '127.0.0.1', port, password: 'wrong', timeoutMs: 2000 });
  try {
    await assert.rejects(() => rcon.connect(), /authentication failed/);
  } finally {
    rcon.close();
    await stopFakeServer(server);
  }
});

test('a fragmented response (two packets sharing the command id) is reassembled before the sentinel resolves it', { timeout: 5000 }, async () => {
  const { server, port } = await startFakeServer((id, type, body, socket) => {
    if (type === TYPE_AUTH) return respondAuthOk(id, socket);
    if (type !== TYPE_COMMAND) return;
    if (body === '') {
      socket.write(encodePacket(id, TYPE_RESPONSE, '')); // sentinel reply
    } else {
      // Two packets, same id as the real command: exercises chunks.push / chunks.join.
      socket.write(encodePacket(id, TYPE_RESPONSE, 'part1-'));
      socket.write(encodePacket(id, TYPE_RESPONSE, 'part2'));
    }
  });
  const rcon = new Rcon({ host: '127.0.0.1', port, password: 'x', timeoutMs: 2000 });
  try {
    await rcon.connect();
    const result = await rcon.send('list');
    assert.equal(result, 'part1-part2');
  } finally {
    rcon.close();
    await stopFakeServer(server);
  }
});

test('a lost sentinel does not hang: send() rejects instead of waiting forever', { timeout: 5000 }, async () => {
  const { server, port } = await startFakeServer((id, type, body, socket) => {
    if (type === TYPE_AUTH) return respondAuthOk(id, socket);
    if (type === TYPE_COMMAND && body !== '') {
      socket.write(encodePacket(id, TYPE_RESPONSE, 'ok')); // real command answered
    }
    // sentinel (body === '') is deliberately never answered
  });
  // Short timeout so a correct fix rejects promptly; the test's own timeout
  // is the backstop in case the fix is absent and the promise never settles.
  const rcon = new Rcon({ host: '127.0.0.1', port, password: 'x', timeoutMs: 200 });
  try {
    await rcon.connect();
    await assert.rejects(() => rcon.send('list'));
  } finally {
    rcon.close();
    await stopFakeServer(server);
  }
});

test('close() with a command in flight rejects rather than hanging', { timeout: 5000 }, async () => {
  const { server, port } = await startFakeServer((id, type, body, socket) => {
    if (type === TYPE_AUTH) return respondAuthOk(id, socket);
    // commands are never answered; the pending send() is still in flight when close() runs
  });
  const rcon = new Rcon({ host: '127.0.0.1', port, password: 'x', timeoutMs: 30000 });
  try {
    await rcon.connect();
    const pending = rcon.send('list');
    rcon.close();
    await assert.rejects(() => pending);
  } finally {
    await stopFakeServer(server);
  }
});

test('auth does not resolve on a packet sharing the auth id but not typed AUTH_RESPONSE', { timeout: 5000 }, async () => {
  const { server, port } = await startFakeServer((id, type, body, socket) => {
    if (type === TYPE_AUTH) {
      // A preliminary/spurious response sharing the auth id, wrong type. Must
      // not satisfy auth: the real AUTH_RESPONSE never arrives, so connect()
      // should stay pending until the idle timeout rejects it.
      socket.write(encodePacket(id, TYPE_RESPONSE, ''));
    }
  });
  const rcon = new Rcon({ host: '127.0.0.1', port, password: 'x', timeoutMs: 200 });
  try {
    await assert.rejects(() => rcon.connect());
  } finally {
    rcon.close();
    await stopFakeServer(server);
  }
});
