// Export the pack and explain how to point a client at it.
import { spawn } from 'node:child_process';
import { readdir, rm } from 'node:fs/promises';
import { REPO_ROOT } from './paths.mjs';

const BOOTSTRAP =
  'https://github.com/packwiz/packwiz-installer-bootstrap/releases/download/v0.0.3/packwiz-installer-bootstrap.jar';

function runPackwiz(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('packwiz', args, { cwd: REPO_ROOT, stdio: 'inherit', shell: false });
    child.on('error', err => reject(new Error(
      `packwiz not found on PATH (${err.code}) — install it with: go install github.com/packwiz/packwiz@latest`,
    )));
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`packwiz exited ${code}`)));
  });
}

export async function run() {
  for (const file of (await readdir(REPO_ROOT)).filter(f => f.endsWith('.mrpack'))) {
    await rm(file, { force: true });
  }

  await runPackwiz(['refresh']);
  await runPackwiz(['mr', 'export']);

  const exported = (await readdir(REPO_ROOT)).filter(f => f.endsWith('.mrpack'));
  console.log(`\nclient: exported ${exported.join(', ')}\n`);
  console.log(`Live instance (preferred while the mod list is still moving):

  1. In this repo:            packwiz serve
  2. In Prism, create a 1.21.1 / NeoForge 21.1.248 instance.
  3. Edit > Settings > Custom commands > Pre-launch command:

       "$INST_JAVA" -jar packwiz-installer-bootstrap.jar http://localhost:8080/pack.toml

  4. Drop packwiz-installer-bootstrap.jar into the instance's .minecraft folder:
       ${BOOTSTRAP}
  5. Settings > Java > Maximum memory: 6144 MiB. The headless server holds 6G
     of its own while you play, so both are live on the same machine.

  The instance re-resolves the mod list on every launch, so Phase 3 and 4
  changes arrive without re-importing anything.

Snapshot instance (for handing the pack to someone else):

  Prism > Add Instance > Import from zip > select the .mrpack above.
`);
  return 0;
}
