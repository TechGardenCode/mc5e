import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDefinitions } from '../lib/lint.mjs';

test('a definition with rewards passes', () => {
  const failures = checkDefinitions('fighter', {
    surge: { rewards: [{ type: 'puffish_skills:command' }] },
  });
  assert.deepEqual(failures, []);
});

test('a definition with no rewards and no marker fails', () => {
  const failures = checkDefinitions('fighter', { stub: { description: 'Action Surge' } });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /fighter\/stub/);
});

test('an empty rewards array is treated as no rewards', () => {
  assert.equal(checkDefinitions('fighter', { stub: { rewards: [] } }).length, 1);
});

test('the stub marker excuses an empty rewards array', () => {
  const failures = checkDefinitions('fighter', {
    stub: { rewards: [], description: 'Second Wind - not yet implemented' },
  });
  assert.deepEqual(failures, []);
});

test('the stub marker is matched case-insensitively', () => {
  assert.deepEqual(
    checkDefinitions('fighter', { stub: { description: 'NOT YET IMPLEMENTED' } }),
    [],
  );
});

test('a translatable description object is read through its text field', () => {
  assert.deepEqual(
    checkDefinitions('fighter', { stub: { description: { text: 'not yet implemented' } } }),
    [],
  );
});

test('several bad definitions all report', () => {
  assert.equal(checkDefinitions('f', { a: {}, b: {}, c: { rewards: [1] } }).length, 2);
});
