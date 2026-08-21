import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDefinitions, discoverCategories, runLint } from '../lib/lint.mjs';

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

// B1: `rewards ?? []` only substitutes for null/undefined, so a falsy
// non-array rewards value slipped through `.length` (undefined on a number
// or boolean, never 0) and passed silently — the opposite of what this
// linter exists to do. Contrived input, but a silent pass in the one tool
// built to prevent silent passes deserves closing.
test('rewards: 0 is treated as no rewards, not as an empty-but-present value', () => {
  const failures = checkDefinitions('fighter', { stub: { rewards: 0 } });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /fighter\/stub/);
});

test('rewards: false is treated as no rewards', () => {
  const failures = checkDefinitions('fighter', { stub: { rewards: false } });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /fighter\/stub/);
});

test('a non-array truthy rewards value (e.g. a string) is treated as no rewards', () => {
  const failures = checkDefinitions('fighter', { stub: { rewards: 'oops' } });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /fighter\/stub/);
});

// B2: discoverCategories and runLint previously had zero coverage — only
// checkDefinitions was tested. Both take a repoRoot parameter for exactly
// this purpose, following the mkdtemp fixture pattern already used by
// link.test.mjs, setup.test.mjs and download.test.mjs.
async function fixtureRoot() {
  return mkdtemp(join(tmpdir(), 'mc5e-lint-'));
}

async function writeCategory(root, name, definitions) {
  const dir = join(root, 'config', 'puffish_skills', 'categories', name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'definitions.json'), JSON.stringify(definitions));
}

async function writeConfig(root, categories) {
  const dir = join(root, 'config', 'puffish_skills');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'config.json'), JSON.stringify({ categories }));
}

test('discoverCategories reads the registered category list from config.json', async () => {
  const root = await fixtureRoot();
  await writeConfig(root, ['fighter', 'wizard']);

  const categories = await discoverCategories(root);
  assert.deepEqual(categories.map(c => c.name), ['fighter', 'wizard']);
  assert.equal(categories[0].dir, join(root, 'config', 'puffish_skills', 'categories', 'fighter'));
});

test('runLint passes on a clean category and reports the right counts', async () => {
  const root = await fixtureRoot();
  await writeConfig(root, ['fighter']);
  await writeCategory(root, 'fighter', {
    surge: { rewards: [{ type: 'puffish_skills:command' }] },
    cleave: { rewards: [{ type: 'puffish_skills:command' }] },
  });

  const logs = [];
  const originalLog = console.log;
  console.log = msg => logs.push(msg);
  let code;
  try {
    code = await runLint(root);
  } finally {
    console.log = originalLog;
  }

  assert.equal(code, 0);
  assert.ok(logs.some(l => l.includes('2 definition') && l.includes('1 categor')), logs.join('\n'));
});

test('runLint fails with a non-zero exit when a node genuinely does nothing', async () => {
  const root = await fixtureRoot();
  await writeConfig(root, ['fighter']);
  await writeCategory(root, 'fighter', {
    stub: { description: 'Action Surge' },
  });

  const code = await runLint(root);
  assert.equal(code, 1);
});

test('runLint reports the distinct "nothing to check" message when no categories are registered', async () => {
  const root = await fixtureRoot();
  await writeConfig(root, []);

  const logs = [];
  const originalLog = console.log;
  console.log = msg => logs.push(msg);
  let code;
  try {
    code = await runLint(root);
  } finally {
    console.log = originalLog;
  }

  assert.equal(code, 0);
  assert.ok(logs.some(l => l.includes('nothing to check')), logs.join('\n'));
});

// B3: readFile(path, 'utf8') does not strip a leading BOM, and JSON.parse
// throws on one. Not a regression (the Python original had the same gap),
// but this project authors on Windows where several editors default to
// BOM-prefixed UTF-8, so it is a plausible way to hit a confusing failure.
test('a BOM-prefixed config.json does not crash discoverCategories', async () => {
  const root = await fixtureRoot();
  const dir = join(root, 'config', 'puffish_skills');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'config.json'), '﻿' + JSON.stringify({ categories: ['fighter'] }));

  const categories = await discoverCategories(root);
  assert.deepEqual(categories.map(c => c.name), ['fighter']);
});

test('a BOM-prefixed definitions.json does not crash runLint', async () => {
  const root = await fixtureRoot();
  await writeConfig(root, ['fighter']);
  const dir = join(root, 'config', 'puffish_skills', 'categories', 'fighter');
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, 'definitions.json'),
    '﻿' + JSON.stringify({ surge: { rewards: [{ type: 'puffish_skills:command' }] } }),
  );

  const code = await runLint(root);
  assert.equal(code, 0);
});

test('a registered category missing its definitions.json fails in the linter\'s own voice', async () => {
  const root = await fixtureRoot();
  await writeConfig(root, ['ghost']);
  // No categories/ghost/definitions.json written at all.

  const errors = [];
  const originalError = console.error;
  console.error = msg => errors.push(msg);
  let code;
  try {
    code = await runLint(root);
  } finally {
    console.error = originalError;
  }

  assert.equal(code, 1);
  assert.ok(errors.some(l => l.includes('ghost') && l.includes('does not exist')), errors.join('\n'));
});
