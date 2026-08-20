// Bootstrap run/ from nothing. Idempotent: every step checks for its own
// output first, so re-running after a failure resumes rather than restarting.
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchBuffer, writeVerified } from './download.mjs';
import { copyInto, linkDir, mergeProperties } from './link.mjs';
import {
  CACHE_DIR, CONFIG_DIR, KUBEJS_DIR, NEOFORGE_VERSION,
  RUN_CONFIG_DIR, RUN_DIR, RUN_MODS_DIR,
} from './paths.mjs';

const MAVEN = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';
const INSTALLER_URL = `${MAVEN}/${NEOFORGE_VERSION}/neoforge-${NEOFORGE_VERSION}-installer.jar`;

// Server settings we own. Everything else is left at the server's own default.
//
// max-tick-time=-1 disables the watchdog. With seventy mods a single chunk-gen
// or datapack-reload tick can exceed the 60s default and the watchdog kills the
// server mid-boot — which reads as a crash and is not one.
const PROPERTIES = {
  'enable-rcon': 'true',
  'rcon.port': '25575',
  'rcon.password': 'mc5e',
  'broadcast-rcon-to-ops': 'true',
  'online-mode': 'false',
  'max-tick-time': '-1',
  'sync-chunk-writes': 'false',
  'view-distance': '6',
  'simulation-distance': '4',
  'level-seed': 'mc5e',
  'motd': 'mc5e baseline',
};

const exists = async p => { try { await access(p); return true; } catch { return false; } };

function execute(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit', shell: false });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)));
  });
}

async function installServer() {
  const installedMarker = join(RUN_DIR, 'libraries', 'net', 'neoforged', 'neoforge', NEOFORGE_VERSION);
  if (await exists(installedMarker)) {
    console.log(`setup: NeoForge ${NEOFORGE_VERSION} already installed`);
    return;
  }

  const installer = join(CACHE_DIR, `neoforge-${NEOFORGE_VERSION}-installer.jar`);
  if (!(await exists(installer))) {
    console.log(`setup: fetching NeoForge ${NEOFORGE_VERSION} installer`);
    // Maven publishes a .sha1 sidecar next to every artifact. Using it means the
    // hash is the publisher's, not one pasted into this repo by hand.
    const expected = (await fetchBuffer(`${INSTALLER_URL}.sha1`)).toString('utf8').trim().split(/\s+/)[0];
    const jar = await fetchBuffer(INSTALLER_URL);
    await writeVerified(installer, jar, { algorithm: 'sha1', expected, label: 'neoforge installer' });
  }

  console.log('setup: running --installServer (this takes a few minutes)');
  await execute('java', ['-jar', installer, '--installServer'], RUN_DIR);
}

export async function runSetup() {
  await mkdir(RUN_DIR, { recursive: true });
  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(RUN_MODS_DIR, { recursive: true });

  await installServer();

  await writeFile(join(RUN_DIR, 'eula.txt'), 'eula=true\n');

  // The installer writes this file with everything commented out. 6G is
  // comfortable for a ~70-mod server and leaves the machine room to run a
  // client instance beside it during the play pass.
  await writeFile(join(RUN_DIR, 'user_jvm_args.txt'), '# Managed by scripts/lib/setup.mjs\n-Xmx6G\n-Xms2G\n');

  const propsPath = join(RUN_DIR, 'server.properties');
  const existing = (await exists(propsPath)) ? await readFile(propsPath, 'utf8') : '';
  await writeFile(propsPath, mergeProperties(existing, PROPERTIES));

  // kubejs/ is linked because we edit it and /reload. config/ is copied because
  // linking it would let seventy mods write their generated defaults into the
  // tracked tree, where packwiz would index them and ship them to clients.
  await linkDir(KUBEJS_DIR, join(RUN_DIR, 'kubejs'));
  await copyInto(CONFIG_DIR, RUN_CONFIG_DIR);

  console.log('setup: run/ is ready — next: node scripts/mc.mjs mods');
  return 0;
}

export const run = runSetup;
