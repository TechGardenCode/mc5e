import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCoverage, checkDependencies, checkSetting, checkSideHeuristic, FORBIDDEN_VOCABULARY } from '../lib/audit.mjs';
import { renderMarkdown } from '../lib/register.mjs';

const ENTRIES = [
  { slug: 'spell-engine', name: 'Spell Engine', side: 'both' },
  { slug: 'artifacts', name: 'Artifacts', side: 'both' },
];

test('checkCoverage reports a mod with no register record', () => {
  const problems = checkCoverage(ENTRIES, { 'spell-engine': { verdict: 'admitted' } });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /artifacts/);
});

test('checkCoverage reports a record with no mod file', () => {
  const problems = checkCoverage(ENTRIES, {
    'spell-engine': { verdict: 'admitted' },
    artifacts: { verdict: 'admitted' },
    ghost: { verdict: 'admitted' },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /ghost/);
});

test('checkCoverage accepts a fully covered pack', () => {
  assert.deepEqual(
    checkCoverage(ENTRIES, { 'spell-engine': { verdict: 'admitted' }, artifacts: { verdict: 'admitted' } }),
    [],
  );
});

test('checkDependencies flags a required dependency that is not in the pack', () => {
  const problems = checkDependencies(
    { slug: 'spell-engine', name: 'Spell Engine' },
    { requiredDependencies: ['neoforge', 'minecraft', 'architectury', 'owo'] },
    new Set(['architectury']),
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /owo/);
});

test('checkDependencies ignores the neoforge and minecraft pseudo-dependencies', () => {
  assert.deepEqual(
    checkDependencies({ slug: 'x', name: 'X' }, { requiredDependencies: ['neoforge', 'minecraft'] }, new Set()),
    [],
  );
});

test('checkSetting finds firearm vocabulary in a lang blob', () => {
  const hits = checkSetting('{"item.merc.musket":"Flintlock Musket","item.merc.bullet":"Lead Bullet"}');
  assert.deepEqual(hits.sort(), ['bullet', 'flintlock', 'musket']);
});

test('checkSetting does not fire on innocent words that contain a term', () => {
  assert.deepEqual(checkSetting('{"item.x.gunpowder_pouch":"Gunpowder Pouch","block.x.rifling":"Rifling"}'), []);
});

test('checkSetting returns nothing for a clean lang blob', () => {
  assert.deepEqual(checkSetting('{"item.x.longsword":"Longsword","item.x.spell_book":"Spell Book"}'), []);
});

test('the forbidden vocabulary covers the OQ-8 terms', () => {
  for (const term of ['musket', 'pistol', 'rifle', 'gun', 'blunderbuss', 'firearm', 'bullet', 'cartridge']) {
    assert.ok(FORBIDDEN_VOCABULARY.includes(term), `${term} missing`);
  }
});

test('checkSideHeuristic questions a client mod that ships server data', () => {
  const problems = checkSideHeuristic({ slug: 'x', name: 'X', side: 'client' },
    ['assets/x/lang/en_us.json', 'data/x/recipe/thing.json', 'data/x/loot_table/thing.json']);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /data\//);
});

test('checkSideHeuristic accepts a client mod that ships only assets', () => {
  assert.deepEqual(
    checkSideHeuristic({ slug: 'x', name: 'X', side: 'client' }, ['assets/x/lang/en_us.json']),
    [],
  );
});

test('renderMarkdown emits one row per record with all nine fields', () => {
  const md = renderMarkdown({
    records: {
      'spell-engine': {
        name: 'Spell Engine', tier: 'A', need: 'spell system', platforms: 'both stores',
        loader: 'neoforge', maintenance: '2026-05-14', alternatives: 'none comparable',
        side: 'both, verified', setting: 'clean', dependencies: ['owo-lib'],
        verdict: 'admitted', verified: '2026-08-20',
      },
    },
  });
  assert.match(md, /Spell Engine/);
  assert.match(md, /admitted/);
  assert.match(md, /2026-08-20/);
});
