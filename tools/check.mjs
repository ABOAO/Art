import { readdir, readFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const artworks = ['Fish', 'Karesansui', 'Onepiece', 'Paintings', 'SadWheels', 'SplashInk', 'Universe'];
let count = 0;
async function checkHTML(file) {
  const html = await readFile(file, 'utf8');
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(?:https?:|data:|#)/.test(match[1])) continue;
    await access(path.resolve(path.dirname(file), match[1]));
  }
  for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    if (!match[1].trim()) continue;
    const result = spawnSync(process.execPath, ['--check', '--input-type=commonjs'], { input: match[1], encoding: 'utf8' });
    if (result.status) throw new Error(`${file}: ${result.stderr}`); count++;
  }
}
for (const directory of [...artworks, 'shared']) {
  for (const name of await readdir(path.join(root, directory))) {
    const file = path.join(root, directory, name);
    if (name.endsWith('.js')) {
      const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      if (result.status) throw new Error(result.stderr); count++;
    }
    if (name === 'index.html') {
      await checkHTML(file);
    }
  }
}
await checkHTML(path.join(root, 'index.html'));
console.log(`Checked ${count} scripts, gallery assets and all artwork entry-point links.`);
