// Process control for the headless test server.
//
// run.sh/run.bat is not invoked. It forks java as its last statement without
// exec, so the shell's pid is not the server's — which is why the bash version
// had to hunt for the real process with pgrep. Spawning java with the same two
// @argfiles run.sh uses makes the child pid the server pid... PROVIDED "java"
// on PATH actually becomes the JVM. It might not: observed directly on a real
// machine, Oracle's javapath shim (a common PATH entry on Windows) launches
// the real JDK as a *child* process instead of exec'ing into it, which
// reintroduces exactly the "tracked pid isn't the server" problem the pgrep
// hunt existed to avoid, plus an unwanted console window (the shim's child
// doesn't inherit windowsHide). resolveJavaBinary() below finds the real JDK
// binary once per start so spawn() below launches it directly, with no
// intermediate process.
import { execFile, spawn } from 'node:child_process';
import { access, open, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, posix, win32 } from 'node:path';
import { Rcon, rconSend } from './rcon.mjs';
import {
  LATEST_LOG, LAUNCH_LOG, NEOFORGE_VERSION, PID_FILE,
  RUN_DIR, CONFIG_DIR, RUN_CONFIG_DIR,
} from './paths.mjs';
import { copyInto } from './link.mjs';

const START_TIMEOUT_MS = Number(process.env.START_TIMEOUT ?? 600) * 1000;

export function argsFileName(platform) {
  return platform === 'win32' ? 'win_args.txt' : 'unix_args.txt';
}

export function parseJvmArgs(text) {
  const args = text.split(/\r?\n/).map(l => l.trim()).filter(l => l !== '' && !l.startsWith('#'));
  return args.length ? args : ['-Xmx6G'];
}

export function buildJavaArgs(jvmArgs, argsPath) {
  return [...jvmArgs, `@${argsPath}`, 'nogui'];
}

// Pure string-parsing seam: pulls the `java.home` value out of the stderr
// text of `java -XshowSettings:properties -version` (that flag combination
// writes properties, one per line, to stderr — not stdout). Returns null if
// no such line is present, e.g. on unrecognized output from a very old or
// very new java.
export function parseJavaHomeProperty(text) {
  const match = /^\s*java\.home\s*=\s*(.+?)\s*$/m.exec(text ?? '');
  return match ? match[1] : null;
}

// Uses path.win32/path.posix explicitly, rather than the bare `join` used
// elsewhere in this file, so the platform argument actually controls the
// separator — the plain node:path export is bound to the host OS, which
// would make this untestable cross-platform (and silently wrong if it were
// ever called for a platform other than the one Node is running on).
export function javaBinaryPath(home, platform) {
  const p = platform === 'win32' ? win32 : posix;
  return p.join(home, 'bin', platform === 'win32' ? 'java.exe' : 'java');
}

// Pure decision seam: which java.home to trust, and why. JAVA_HOME wins, but
// only once its binary has been confirmed to exist (`envHomeExists`) — a
// stale JAVA_HOME left over from an old JDK install is common enough that
// trusting it unconditionally would be worse than not having it set. Falls
// through to whatever the probe found, then to a bare "java" on PATH as a
// last resort (`home: null` — the caller decides what that means).
export function decideJavaHome({ envHome, envHomeExists, probedHome }) {
  if (envHome && envHomeExists) return { home: envHome, source: 'JAVA_HOME' };
  if (probedHome) return { home: probedHome, source: 'probe' };
  return { home: null, source: 'fallback' };
}

async function fileExists(path) {
  try { await access(path); return true; } catch { return false; }
}

// Runs `java -XshowSettings:properties -version` and extracts java.home from
// its stderr. windowsHide keeps this probe from popping its own console
// window on Windows (the shim's child inherits no such flag from us, but the
// shim itself does when we spawn it here). Any failure — java missing from
// PATH entirely, an unexpected build that doesn't print the property —
// resolves to null; the caller treats that the same as "nothing found".
function probeJavaHome() {
  return new Promise(resolve => {
    execFile('java', ['-XshowSettings:properties', '-version'], { windowsHide: true }, (_err, _stdout, stderr) => {
      resolve(parseJavaHomeProperty(stderr));
    });
  });
}

// Resolves the real JDK binary to spawn, once per start, so the pid we track
// is the JVM itself and not a launcher shim sitting in front of it (see the
// module-level comment). Tries JAVA_HOME, then asks `java` on PATH for its
// own java.home, then gives up and returns bare "java" — noisily, on stderr,
// so that degradation is visible rather than silent.
export async function resolveJavaBinary() {
  const envHome = process.env.JAVA_HOME;
  const envHomeExists = envHome ? await fileExists(javaBinaryPath(envHome, process.platform)) : false;
  if (envHome && !envHomeExists) {
    console.error(`start: JAVA_HOME is set (${envHome}) but ${javaBinaryPath(envHome, process.platform)} does not exist; ignoring it`);
  }

  const probedHome = await probeJavaHome();

  const decision = decideJavaHome({ envHome, envHomeExists, probedHome });
  if (decision.home) return javaBinaryPath(decision.home, process.platform);

  console.error(
    'start: could not resolve a real JDK binary — tried JAVA_HOME ' +
    `(${envHome ? `set to ${envHome}, but its java binary is missing` : 'not set'}) and probing ` +
    '`java -XshowSettings:properties -version` on PATH (no usable java.home in its output). ' +
    'Falling back to bare "java" on PATH, which may be a launcher shim: the tracked pid could ' +
    'end up being that shim rather than the real JVM, and a console window may appear.',
  );
  return 'java';
}

async function readPid() {
  try { return Number((await readFile(PID_FILE, 'utf8')).trim()); } catch { return null; }
}

function isAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function rconReady() {
  try { await rconSend('list'); return true; } catch { return false; }
}

async function tailLog(path, lines) {
  try {
    const text = await readFile(path, 'utf8');
    return text.split(/\r?\n/).slice(-lines).join('\n');
  } catch { return '(no log)'; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Pure decision logic, deliberately free of any I/O so it can be tested
// directly without booting anything. This is the seam a reviewer flagged:
// both A1 (spawn failure crashing past the CLI's try/catch) and A3 (stop
// stalling 120s for nothing) were "given these facts, what should happen"
// bugs wearing OS interaction as a disguise.

// Whether runStart should refuse to spawn at all, and why. `rconAnswering`
// must only be probed when `trackedAlive` is false — an already-alive
// tracked process is reason enough on its own, and checking RCON first would
// waste a network round trip on the common case.
export function decideStart({ trackedAlive, trackedPid, rconAnswering }) {
  if (trackedAlive) {
    return { action: 'refuse', message: `start: already running (pid ${trackedPid})` };
  }
  if (rconAnswering) {
    return {
      action: 'refuse',
      message:
        'start: something is already answering on the RCON port, but there is no ' +
        'tracked pid for it (stale or missing server.pid, or a crash between spawn ' +
        'and pid write). Refusing to start a second server against the same port — ' +
        'find and stop the untracked process yourself, then retry.',
    };
  }
  return { action: 'spawn' };
}

// How long runStop should wait for a clean exit after asking nicely. If RCON
// never accepted the stop command there was nothing to wait FOR — the full
// 120s is reserved for "the JVM is actually shutting down, give it room";
// 5s is just enough to catch a stop that lands right as RCON comes up, not a
// second guess at a process that was never going to respond.
export function stopWaitMs(stopAccepted) {
  return stopAccepted ? 120000 : 5000;
}

export async function runStart() {
  const existingPid = await readPid();
  const trackedAlive = isAlive(existingPid);
  const rconAnswering = trackedAlive ? false : await rconReady();
  const decision = decideStart({ trackedAlive, trackedPid: existingPid, rconAnswering });
  if (decision.action === 'refuse') {
    console.error(decision.message);
    return 1;
  }

  // Re-deliver our tracked configs on every start, so an edit in config/ takes
  // effect without a full re-setup. Mod-generated files in run/config/ are left
  // untouched — copyInto never deletes.
  await copyInto(CONFIG_DIR, RUN_CONFIG_DIR);

  await mkdir(join(RUN_DIR, 'logs'), { recursive: true });
  const argsPath = join('libraries', 'net', 'neoforged', 'neoforge', NEOFORGE_VERSION, argsFileName(process.platform))
    .replace(/\\/g, '/');

  let jvmArgs = ['-Xmx6G'];
  try { jvmArgs = parseJvmArgs(await readFile(join(RUN_DIR, 'user_jvm_args.txt'), 'utf8')); } catch {}

  const javaBinary = await resolveJavaBinary();

  const launchLog = await open(LAUNCH_LOG, 'w');
  const child = spawn(javaBinary, buildJavaArgs(jvmArgs, argsPath), {
    cwd: RUN_DIR,
    detached: true,
    stdio: ['ignore', launchLog.fd, launchLog.fd],
    // Without this, Windows gives a detached child its own console window, so
    // every start pops a java terminal over whatever you were doing. Nothing
    // reads it — stdio already goes to launch.log, and the server's own log is
    // run/logs/latest.log. No effect on POSIX.
    windowsHide: true,
  });

  // spawn() returning doesn't mean java actually started. If the binary can't
  // be found — no JDK on PATH, a fresh clone, a misconfigured CI runner — the
  // failure surfaces asynchronously as an 'error' event, and with no
  // listener Node treats that as an unhandled exception: it crashes the
  // whole CLI process with a raw stack trace, *outside* the try/catch in
  // mc.mjs (which only wraps the awaited run() chain), before child.pid is
  // even assigned. That's worse than an ordinary error — no diagnostic, no
  // log tails, and (previously) a PID_FILE write of the string "undefined"
  // racing the crash. Waiting for 'spawn' or 'error' here turns that into
  // the same clean, actionable failure as a process that started and then
  // died, and guarantees PID_FILE is never written for a process that never
  // existed.
  const spawnError = await new Promise(resolve => {
    child.once('error', resolve);
    child.once('spawn', () => resolve(null));
  });

  if (spawnError) {
    await launchLog.close();
    console.error(`start: failed to launch java: ${spawnError.message}`);
    console.error('start: java is most likely not installed, or not on PATH (JDK 21 required)');
    return 1;
  }

  child.unref();
  await writeFile(PID_FILE, String(child.pid));

  console.error(`start: pid ${child.pid}, waiting for RCON (up to ${START_TIMEOUT_MS / 1000}s)`);

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (!isAlive(child.pid)) {
      console.error('start: the server process died during startup');
      console.error('----- latest.log -----\n' + await tailLog(LATEST_LOG, 80));
      console.error('----- launch.log -----\n' + await tailLog(LAUNCH_LOG, 40));
      await rm(PID_FILE, { force: true });
      await launchLog.close();
      return 1;
    }
    if (await rconReady()) {
      await launchLog.close();
      console.error(`start: up (pid ${child.pid})`);
      return 0;
    }
    await sleep(2000);
  }

  console.error(`start: RCON never answered within ${START_TIMEOUT_MS / 1000}s`);
  console.error('----- latest.log -----\n' + await tailLog(LATEST_LOG, 80));
  console.error('----- launch.log -----\n' + await tailLog(LAUNCH_LOG, 40));
  await launchLog.close();
  return 1;
}

export async function runStop() {
  const pid = await readPid();
  if (!isAlive(pid)) {
    await rm(PID_FILE, { force: true });
    console.error('stop: not running');
    return 0;
  }

  let stopAccepted = false;
  try { await rconSend('stop'); stopAccepted = true; } catch { /* already going down, or RCON never came up */ }

  const deadline = Date.now() + stopWaitMs(stopAccepted);
  while (Date.now() < deadline && isAlive(pid)) await sleep(1000);

  if (isAlive(pid)) {
    console.error(`stop: did not exit cleanly, terminating pid ${pid}`);
    // SIGTERM then SIGKILL after a 3s grace period — but only on POSIX.
    // Node's Windows signal emulation implements process.kill(pid) (no
    // signal, or 'SIGTERM') as an unconditional TerminateProcess call, so on
    // Windows this is a single hard kill; the SIGKILL branch below never
    // gets anything left to do there. Don't mistake this for a genuine
    // two-stage grace period on that platform.
    try { process.kill(pid); } catch {}
    await sleep(3000);
    try { process.kill(pid, 'SIGKILL'); } catch {}
  }

  await rm(PID_FILE, { force: true });
  console.error('stop: stopped');
  return 0;
}

export async function runStatus() {
  const pid = await readPid();
  if (!isAlive(pid)) { console.log('status: down'); return 1; }
  const rcon = await rconReady();
  console.log(`status: up (pid ${pid}), rcon ${rcon ? 'answering' : 'not answering'}`);
  return rcon ? 0 : 1;
}

export async function runCmd(argv) {
  if (!argv.length) { console.error('usage: node scripts/mc.mjs cmd "<command>"'); return 2; }
  const response = await rconSend(argv.join(' '));
  process.stdout.write(response.endsWith('\n') ? response : `${response}\n`);
  return 0;
}

export { Rcon };
