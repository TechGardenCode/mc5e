import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScore, evaluate, MIN_ASSERTIONS } from '../lib/test.mjs';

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
