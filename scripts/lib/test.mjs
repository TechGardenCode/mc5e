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
    console.log(await rcon.send('reload'));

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
