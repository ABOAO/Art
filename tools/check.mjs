import { access, readFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(import.meta.dirname, '..');
const gallery = await readFile(path.join(root, 'index.html'), 'utf8');
const entries = new Set([...gallery.matchAll(/href="([\w-]+)\/"/g)].map(match => match[1]));
const previews = await readdir(path.join(root, 'shared/previews'));
const artworks = previews.filter(file => file.endsWith('.jpg')).map(file => path.basename(file, '.jpg'));
const checked = new Set();
let inlineScripts = 0;

function checkSyntax(source, file, module) {
  const result = spawnSync(process.execPath, ['--check', '--input-type=' + (module ? 'module' : 'commonjs')], {
    input: source, encoding: 'utf8'
  });
  if (result.status !== 0) throw new Error(`${path.relative(root, file)}: ${result.stderr || result.error}`);
}

async function checkScript(file, module) {
  if (checked.has(file)) return;
  checked.add(file);
  const source = await readFile(file, 'utf8');
  checkSyntax(source, file, module);
  if (module) {
    for (const match of source.matchAll(/\b(?:from\s*|import\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
      await checkScript(path.resolve(path.dirname(file), match[1]), true);
    }
  }
}

async function checkHTML(file) {
  const html = await readFile(file, 'utf8');
  const resolve = reference => path.resolve(path.dirname(file), reference);
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(?:[a-z]+:|#)/i.test(match[1])) continue;
    await access(resolve(match[1].endsWith('/') ? match[1] + 'index.html' : match[1]));
  }
  for (const match of html.matchAll(/srcset="([^"]+)"/g)) {
    for (const entry of match[1].split(',')) await access(resolve(entry.trim().split(/\s+/)[0]));
  }
  for (const [, attrs, script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = /\bsrc="([^"]+)"/.exec(attrs)?.[1];
    const module = /\btype="module"/.test(attrs);
    if (src && !/^[a-z]+:/i.test(src)) await checkScript(resolve(src), module);
    if (script.trim()) {
      checkSyntax(script, file, module);
      inlineScripts++;
    }
  }
}

await checkHTML(path.join(root, 'index.html'));
for (const name of [...artworks, 'Gym', 'Work01', 'SeanPixel']) {
  if (!entries.has(name)) throw new Error(`Missing gallery link to ${name}/`);
}
for (const name of entries) {
  await checkHTML(path.join(root, name, 'index.html'));
  if (artworks.includes(name)) await access(path.join(root, 'shared/previews/thumb', name + '.webp'));
}
for (const room of ['runner', 'fishing', 'flappy']) {
  await checkHTML(path.join(root, 'Gym', room + '.html'));
}
// The camera loads its model on demand, outside the HTML script graph.
const modelDirectory = path.join(root, 'Gym/vendor/movenet');
const model = JSON.parse(await readFile(path.join(modelDirectory, 'model.json'), 'utf8'));
await access(path.join(root, 'Gym/vendor/tf.min.js'));
for (const group of model.weightsManifest) {
  for (const shard of group.paths) await access(path.join(modelDirectory, shard));
}
console.log(`Checked the gallery, ${entries.size} entries and ${checked.size + inlineScripts} scripts with their local imports.`);
