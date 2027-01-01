import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'scripts', 'start-tm.mjs');
function run() {
  const child = spawn(process.execPath, [script], { cwd: root, stdio: 'inherit', env: { ...process.env, SUPERVISED: '1' } });
  child.on('exit', (code) => {
    console.log(`tunnel worker exited code=${code}, restarting in 4s...`);
    setTimeout(run, 4000);
  });
}
run();
setInterval(() => {}, 60000);
