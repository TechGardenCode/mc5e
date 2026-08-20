import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodePacket, decodePackets, TYPE_COMMAND, TYPE_AUTH, TYPE_RESPONSE } from '../lib/rcon.mjs';

test('encodePacket frames length, id, type, body and two nulls', () => {
  const buf = encodePacket(7, TYPE_COMMAND, 'list');
  assert.equal(buf.length, 4 + 10 + 4);
  assert.equal(buf.readInt32LE(0), 14);        // length excludes its own field
  assert.equal(buf.readInt32LE(4), 7);
  assert.equal(buf.readInt32LE(8), TYPE_COMMAND);
  assert.equal(buf.toString('ascii', 12, 16), 'list');
  assert.equal(buf.readUInt8(16), 0);
  assert.equal(buf.readUInt8(17), 0);
});

test('encode then decode round-trips', () => {
  const { packets, rest } = decodePackets(encodePacket(3, TYPE_RESPONSE, 'hello world'));
  assert.equal(rest.length, 0);
  assert.deepEqual(packets, [{ id: 3, type: TYPE_RESPONSE, body: 'hello world' }]);
});

test('decodePackets splits several packets from one buffer', () => {
  const buf = Buffer.concat([
    encodePacket(1, TYPE_RESPONSE, 'first'),
    encodePacket(2, TYPE_RESPONSE, 'second'),
  ]);
  const { packets, rest } = decodePackets(buf);
  assert.equal(rest.length, 0);
  assert.deepEqual(packets.map(p => p.body), ['first', 'second']);
});

test('decodePackets keeps a partial trailing packet in rest', () => {
  const whole = encodePacket(1, TYPE_RESPONSE, 'complete');
  const buf = Buffer.concat([whole, encodePacket(2, TYPE_RESPONSE, 'truncated').subarray(0, 6)]);
  const { packets, rest } = decodePackets(buf);
  assert.equal(packets.length, 1);
  assert.equal(rest.length, 6);
});

test('decodePackets tolerates an empty body', () => {
  const { packets } = decodePackets(encodePacket(9, TYPE_RESPONSE, ''));
  assert.deepEqual(packets, [{ id: 9, type: TYPE_RESPONSE, body: '' }]);
});

test('auth and command types match the protocol constants', () => {
  assert.equal(TYPE_AUTH, 3);
  assert.equal(TYPE_COMMAND, 2);
  assert.equal(TYPE_RESPONSE, 0);
});

test('a non-ASCII body survives the round trip with its length intact', () => {
  // Minecraft responses carry § formatting codes and player names with
  // diacritics. Node's 'ascii' encoding masks these to 8 bits instead of
  // failing, so the corruption would be silent — and the declared length would
  // still look self-consistent, hiding it from every framing check.
  const body = 'say §ahéllo wörld';
  const buf = encodePacket(7, TYPE_COMMAND, body);

  assert.equal(buf.readInt32LE(0), buf.length - 4, 'length field must exclude itself');

  const { packets, rest } = decodePackets(buf);
  assert.equal(packets[0].body, body);
  assert.equal(rest.length, 0);
});
