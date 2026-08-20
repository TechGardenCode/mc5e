// Process control for the headless test server.
//
// run.sh/run.bat is not invoked. It forks java as its last statement without
// exec, so the shell's pid is not the server's — which is why the bash version
// had to hunt for the real process with pgrep. Spawning java with the same two
// @argfiles run.sh uses makes the child pid the server pid, and works
// identically on Windows.
import { spawn } from 'node:child_process';
import { open, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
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

export async function runStart() {
  const existing = await readPid();
  if (isAlive(existing)) {
    console.error(`start: already running (pid ${existing})`);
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

  const launchLog = await open(LAUNCH_LOG, 'w');
  const child = spawn('java', buildJavaArgs(jvmArgs, argsPath), {
    cwd: RUN_DIR,
    detached: true,
    stdio: ['ignore', launchLog.fd, launchLog.fd],
  });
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

  try { await rconSend('stop'); } catch { /* already going down, or RCON never came up */ }

  const deadline = Date.now() + 120000;
  while (Date.now() < deadline && isAlive(pid)) await sleep(1000);

  if (isAlive(pid)) {
    console.error(`stop: did not exit cleanly, terminating pid ${pid}`);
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
