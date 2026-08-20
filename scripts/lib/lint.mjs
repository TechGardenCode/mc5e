// Port of the parked scripts/check_puffish_tree.py.
//
// It closes a blind spot the in-game harness structurally cannot reach: the
// suite calls the .mcfunction a tree node's reward points at, directly, and
// never touches the tree's own JSON. A definition with an empty rewards array
// therefore passes every assertion while doing nothing when a player clicks it.
// That exact bug shipped once. No vanilla command reads datapack JSON as data
// (/data get only targets entities, blocks and storage), so this cannot be an
// in-game assertion and runs as a repo-local check instead.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { REPO_ROOT } from './paths.mjs';

const STUB_MARKER = 'not yet implemented';

export function checkDefinitions(categoryName, definitions) {
  const failures = [];
  for (const [skillId, definition] of Object.entries(definitions)) {
    const rewards = definition.rewards ?? [];
    const raw = definition.description ?? '';
    const description = typeof raw === 'object' ? (raw.text ?? '') : String(raw);
    const marked = description.toLowerCase().includes(STUB_MARKER);
    if (rewards.length === 0 && !marked) {
      failures.push(
        `${categoryName}/${skillId}: no rewards and the description does not say ` +
        `"${STUB_MARKER}" — this node silently does nothing when unlocked`,
      );
    }
  }
  return failures;
}

// The category list comes from Puffish's own config, not from the directory
// listing: a category directory that is not registered there is invisible to
// Puffish too, so linting it would report on something the game never loads.
export async function discoverCategories(repoRoot = REPO_ROOT) {
  const configPath = join(repoRoot, 'config', 'puffish_skills', 'config.json');
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  return (config.categories ?? []).map(name => ({
    name,
    dir: join(repoRoot, 'config', 'puffish_skills', 'categories', name),
  }));
}

export async function runLint(repoRoot = REPO_ROOT) {
  const categories = await discoverCategories(repoRoot);

  if (categories.length === 0) {
    console.log('lint: no Puffish categories registered — nothing to check');
    return 0;
  }

  let checked = 0;
  const failures = [];
  for (const category of categories) {
    const definitions = JSON.parse(await readFile(join(category.dir, 'definitions.json'), 'utf8'));
    checked += Object.keys(definitions).length;
    failures.push(...checkDefinitions(category.name, definitions));
  }

  if (failures.length) {
    console.error('lint: FAIL');
    for (const failure of failures) console.error(`  ${failure}`);
    return 1;
  }

  console.log(`lint: OK — ${checked} definition(s) across ${categories.length} categor(ies)`);
  return 0;
}

export const run = () => runLint();
