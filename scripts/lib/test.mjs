// Lint, reload, run the suite, and judge the result.
//
// The scoreboards are the authoritative signal, not the chat output: the suite
// reports through `tellraw @a`, and on a headless server with no players that
// goes nowhere. The assertion floor is the second half of the signal — see
// evaluate().
import { Rcon } from './rcon.mjs';
import { runLint } from './lint.mjs';

// The harness self-test makes exactly five assertions (see
// kubejs/data/mc5e/function/test/suite/harness.mcfunction). Raise this in step
// with the suite; never lower it to make a red run green.
export const MIN_ASSERTIONS = 5;

// Minecraft is pinned to 1.21.1 here (see CLAUDE.md), so this relies on that
// version's exact `scoreboard players get` success-response shape:
//
//   <holder> has <score> [<objective display name>]
//
// as one single-line response with nothing after the closing bracket. A
// holder name can itself contain arbitrary text — including something that
// looks like "has 7" — because nothing enforces that fake-player holders are
// restricted the way real Minecraft usernames are ([A-Za-z0-9_] only).
// Requiring the number to be immediately followed by "[...]" and for that
// bracket to be the last thing in the response pins the match to the one
// place that shape can legitimately occur: right before the objective name,
// at the end of the line. A decoy "has N" earlier in a holder name is never
// followed by "[...]$", so it can't satisfy this pattern, whether it appears
// in a success response (the real score comes after it) or an error
// response (no real score exists at all, so nothing here should match).
const SCORE_RESPONSE = /\bhas\s+(-?\d+)\s+\[[^\]]*\]\s*$/;

export function parseScore(response) {
  const match = SCORE_RESPONSE.exec(response ?? '');
  return match ? Number(match[1]) : null;
}

// Parses `--min-assertions N` out of argv, the way mods.mjs's
// parseOnlyFlag parses `--only`. Two outcomes, deliberately distinct:
//   - flag absent            -> MIN_ASSERTIONS (the default floor)
//   - flag present, usable   -> the integer given
//   - flag present, unusable -> throws
// "Unusable" covers a missing value (`--min-assertions` as the last arg,
// or immediately followed by another flag, e.g. `--min-assertions --foo`),
// an empty string, and anything non-numeric. All of those coerce through
// `Number()` to NaN except the empty string, which coerces to 0 -- checked
// separately below rather than relying on that coincidence. This matters
// because `total < minAssertions` in evaluate() is always false when
// minAssertions is NaN, so an unusable value used to silently disable the
// assertion floor -- the exact "assertions vanished" failure this command
// exists to catch would then report success instead of erroring out.
export function parseMinAssertionsFlag(argv) {
  const floorIndex = argv.indexOf('--min-assertions');
  if (floorIndex === -1) return MIN_ASSERTIONS;

  const raw = argv[floorIndex + 1];
  if (raw === undefined || raw === '') {
    throw new Error('mc5e: --min-assertions given with no usable value');
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`mc5e: --min-assertions expects a number, got '${raw}'`);
  }
  return value;
}

// The RCON `reload` command's response ('Reloading!') only acknowledges that
// a reload has started — observed directly on a real boot: the RCON response
// landed instantly, but 'Reloaded with no KubeJS errors!' didn't appear in
// the server log until ~770ms later. Dispatching the suite the instant the
// acknowledgment lands risks running it against the *previous* datapack,
// which reads as an unrelated green pass — the exact "silence looks like
// success" failure this whole command exists to catch, sitting inside the
// command itself.
//
// mc5e:test/init is on #minecraft:load, which fires on every reload, and it
// increments the mc5e.reloads counter each time it runs. That makes "the
// reload actually completed" externally observable: read the counter before
// sending `reload`, then poll it until it moves past that value.
//
// 200ms between polls keeps overhead small relative to the observed 770ms
// reload (under 4 extra polls on the typical case) without hammering RCON.
// A 20s ceiling is roughly 26x that baseline — generous headroom for a
// slower machine or a much larger datapack set — while still failing loudly
// well within a human's patience if a reload has genuinely hung, rather than
// waiting indefinitely.
const RELOAD_POLL_INTERVAL_MS = 200;
const RELOAD_TIMEOUT_MS = 20000;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Polls mc5e.reloads until it advances past `previousCount`, proving the
// #minecraft:load tag has run again since `reload` was sent. Throws on
// timeout rather than returning a falsy value: a reload that never completes
// must not silently become a green test run (see module doc above).
export async function waitForReloadToComplete(rcon, previousCount) {
  const deadline = Date.now() + RELOAD_TIMEOUT_MS;
  for (;;) {
    const current = parseScore(await rcon.send('scoreboard players get $test mc5e.reloads'));
    if (current !== null && current > previousCount) return current;
    if (Date.now() >= deadline) {
      throw new Error(
        `reload did not complete within ${RELOAD_TIMEOUT_MS}ms — mc5e.reloads ` +
        `stayed at ${previousCount}. Either the reload hung, or mc5e:test/init ` +
        `failed to run (which would itself be the undeclared-objective failure ` +
        `mode: mc5e.reloads would read null, not just fail to advance).`,
      );
    }
    await sleep(RELOAD_POLL_INTERVAL_MS);
  }
}

export function evaluate({ passed, failed, minAssertions, lintOk }) {
  const total = passed + failed;

  if (!lintOk) return { code: 1, reason: 'lint failed' };
  if (failed > 0) return { code: 1, reason: `${failed} assertion(s) failed` };
  if (total < minAssertions) {
    return {
      code: 1,
      reason:
        `only ${total} assertion(s) ran, below the floor of ${minAssertions} — ` +
        `assertions vanished. An undeclared objective makes assert_eq no-op silently, ` +
        `and a macro line without $(...) stops its whole function loading`,
    };
  }
  return { code: 0, reason: `${passed} passed, ${failed} failed` };
}

export async function run(argv = []) {
  const minAssertions = parseMinAssertionsFlag(argv);

  console.log('--- lint ---');
  const lintOk = (await runLint()) === 0;

  // Short-circuit here rather than only consulting lintOk at the very end:
  // otherwise a lint failure still pays for a reload and a full suite run,
  // and if the server also happens to be down (plausible after editing a
  // Puffish config and running `test` without starting anything), the
  // developer gets an ECONNREFUSED exception instead of the well-formatted
  // lint failure that had already been computed — masking the real,
  // already-diagnosed cause behind an unrelated one.
  if (!lintOk) {
    const verdict = evaluate({ passed: 0, failed: 0, minAssertions, lintOk });
    console.error(`mc5e: FAIL — ${verdict.reason}`);
    return verdict.code;
  }

  const rcon = new Rcon();
  await rcon.connect();
  try {
    console.log('--- reload ---');
    // Read the pre-reload counter first — null (objective not yet declared,
    // e.g. the very first reload of a freshly started server) counts as 0.
    const preReloadCount =
      parseScore(await rcon.send('scoreboard players get $test mc5e.reloads')) ?? 0;
    console.log(await rcon.send('reload'));
    await waitForReloadToComplete(rcon, preReloadCount);

    console.log('--- function mc5e:test/run_all ---');
    console.log(await rcon.send('function mc5e:test/run_all'));

    const passed = parseScore(await rcon.send('scoreboard players get $test mc5e.test.pass'));
    const failed = parseScore(await rcon.send('scoreboard players get $test mc5e.test.fail'));

    if (passed === null || failed === null) {
      console.error(
        'mc5e: could not read the test scoreboards — the objectives may not be declared, ' +
        'which is exactly the state that makes assert_eq no-op silently',
      );
      return 1;
    }

    const verdict = evaluate({ passed, failed, minAssertions, lintOk });
    console.log(`mc5e: ${passed} passed, ${failed} failed`);
    if (verdict.code !== 0) console.error(`mc5e: FAIL — ${verdict.reason}`);
    return verdict.code;
  } finally {
    rcon.close();
  }
}
