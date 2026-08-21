// Every path the tooling uses, derived once from this file's own location so
// nothing depends on the caller's working directory.
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = resolve(HERE, '..', '..');
export const SCRIPTS_DIR = join(REPO_ROOT, 'scripts');
export const RUN_DIR = join(REPO_ROOT, 'run');
export const MODS_DIR = join(REPO_ROOT, 'mods');
export const RUN_MODS_DIR = join(RUN_DIR, 'mods');
export const KUBEJS_DIR = join(REPO_ROOT, 'kubejs');
export const CONFIG_DIR = join(REPO_ROOT, 'config');
export const RUN_CONFIG_DIR = join(RUN_DIR, 'config');
export const CACHE_DIR = join(RUN_DIR, '.cache');
export const PID_FILE = join(RUN_DIR, 'server.pid');
export const LATEST_LOG = join(RUN_DIR, 'logs', 'latest.log');
export const LAUNCH_LOG = join(RUN_DIR, 'logs', 'launch.log');
export const DOCS_DIR = join(REPO_ROOT, 'docs');
export const REGISTER_JSON = join(DOCS_DIR, 'mods', 'register.json');
export const REGISTER_MD = join(DOCS_DIR, 'mods', 'register.md');

// Pinned. These must agree with pack.toml; scripts/test/paths.test.mjs enforces it.
export const MINECRAFT_VERSION = '1.21.1';
export const NEOFORGE_VERSION = '21.1.248';
export const LOADER = 'neoforge';

export const isWindows = process.platform === 'win32';

// Modrinth asks for a contact string in the User-Agent. Repo URL, no email.
export const USER_AGENT = 'mc5e-tooling/0.1 (github.com/techgardencode/mc5e)';

export const RCON_HOST = process.env.RCON_HOST ?? '127.0.0.1';
export const RCON_PORT = Number(process.env.RCON_PORT ?? 25575);
export const RCON_PASSWORD = process.env.RCON_PASSWORD ?? 'mc5e';
