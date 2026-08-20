import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScore, evaluate, parseMinAssertionsFlag, MIN_ASSERTIONS } from '../lib/test.mjs';

test('parseScore reads the count out of a scoreboard get response', () => {
  assert.equal(parseScore('[$test] has 5 [mc5e tests passed]'), 5);
  assert.equal(parseScore('$test has 0 [mc5e tests failed]'), 0);
});

test('parseScore returns null when the objective does not exist', () => {
  assert.equal(parseScore("Can't get value of mc5e.test.pass for $test; none is set"), null);
});

test('parseScore returns null on an empty response', () => {
  assert.equal(parseScore(''), null);
});

test('parseScore returns null on null', () => {
  assert.equal(parseScore(null), null);
});

test('parseScore returns null on undefined', () => {
  assert.equal(parseScore(undefined), null);
});

test('parseScore parses a negative score', () => {
  assert.equal(parseScore('$test has -3 [mc5e tests passed]'), -3);
});

test('parseScore returns null for the unknown-objective error', () => {
  assert.equal(parseScore("Unknown scoreboard objective 'mc5e.test.pass'"), null);
});

test('parseScore is not fooled by a decoy "has N" inside a holder name in an error response', () => {
  assert.equal(
    parseScore("Can't get value of mc5e.test.pass for weird player has 7 apples; none is set"),
    null,
  );
});

test('parseScore returns the real trailing score, not a decoy "has N" embedded earlier in a holder name', () => {
  assert.equal(
    parseScore('[weird player has 7 apples] has 12 [mc5e tests passed]'),
    12,
  );
});

test('parseScore still returns null when a decoy "has7" is fused to adjacent word characters, with no real score present', () => {
  assert.equal(parseScore("Can't get value of mc5e.test.pass for whohas7; none is set"), null);
});

test('evaluate passes on failures=0 and enough assertions', () => {
  const result = evaluate({ passed: 5, failed: 0, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 0);
});

test('evaluate fails when any assertion failed', () => {
  const result = evaluate({ passed: 4, failed: 1, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 1);
  assert.match(result.reason, /1 assertion/);
});

test('evaluate fails a green run whose assertion total is below the floor', () => {
  const result = evaluate({ passed: 2, failed: 0, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 1);
  assert.match(result.reason, /assertions vanished|below the floor/i);
});

test('evaluate fails the 0/0 case that an undeclared objective produces', () => {
  const result = evaluate({ passed: 0, failed: 0, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 1);
});

test('evaluate fails when the lint failed even if the suite was green', () => {
  const result = evaluate({ passed: 5, failed: 0, minAssertions: 5, lintOk: false });
  assert.equal(result.code, 1);
  assert.match(result.reason, /lint/);
});

test('the floor matches the harness self-test assertion count', () => {
  assert.equal(MIN_ASSERTIONS, 5);
});

test('parseMinAssertionsFlag defaults to MIN_ASSERTIONS when the flag is absent', () => {
  assert.equal(parseMinAssertionsFlag([]), MIN_ASSERTIONS);
});

test('parseMinAssertionsFlag reads a valid integer value', () => {
  assert.equal(parseMinAssertionsFlag(['--min-assertions', '10']), 10);
});

test('parseMinAssertionsFlag reads zero', () => {
  assert.equal(parseMinAssertionsFlag(['--min-assertions', '0']), 0);
});

test('parseMinAssertionsFlag throws when the flag is the last argv element', () => {
  assert.throws(() => parseMinAssertionsFlag(['--min-assertions']), /--min-assertions/);
});

test('parseMinAssertionsFlag throws when the next argv element is another flag, not a value', () => {
  assert.throws(() => parseMinAssertionsFlag(['--min-assertions', '--verbose']), /--min-assertions/);
});

test('parseMinAssertionsFlag throws on a non-numeric value', () => {
  assert.throws(() => parseMinAssertionsFlag(['--min-assertions', 'abc']), /--min-assertions/);
});

test('parseMinAssertionsFlag throws on an empty-string value', () => {
  assert.throws(() => parseMinAssertionsFlag(['--min-assertions', '']), /--min-assertions/);
});
