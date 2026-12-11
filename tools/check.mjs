import { access, readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const project = path.resolve(import.meta.dirname, '..');
const root = process.argv[2] ? path.resolve(process.argv[2]) : project;
const gallery = await readFile(path.join(root, 'index.html'), 'utf8');
const previews = await readdir(path.join(root, 'shared/previews'));
const artworks = previews.filter(file => file.endsWith('.jpg')).map(file => path.basename(file, '.jpg'));
const entries = new Set([...artworks, 'Gym', 'Work01', 'SeanPixel']);
const rooms = ['Gym/runner.html', 'Gym/fishing.html', 'Gym/flappy.html'];
const checked = new Set();
let inlineScripts = 0;

// Discover entries in the source even when checking dist, so an omitted build directory is caught.
for (const dir of await readdir(project, { withFileTypes: true })) {
  if (!dir.isDirectory() || dir.name.startsWith('.') || ['dist', 'node_modules'].includes(dir.name)) continue;
  if (existsSync(path.join(project, dir.name, 'index.html'))) entries.add(dir.name);
}

function checkCollection() {
  const html = gallery.replace(/<!--[\s\S]*?-->/g, '');
  const section = /<section\b[^>]*\sid="collection"[^>]*>([\s\S]*?)<\/section>/i.exec(html);
  if (!section) throw new Error('Missing gallery section #collection');

  const cards = new Set();
  const links = new Set();
  for (const [, attrs] of section[1].matchAll(/<a\b([^>]*)>/gi)) {
    const href = /\shref="([^"]+)"/i.exec(attrs)?.[1];
    if (!href || /\shidden(?:\s|=|$)|\saria-hidden="true"/i.test(attrs)) continue;
    links.add(href);
    const classes = /\sclass="([^"]*)"/i.exec(attrs)?.[1].split(/\s+/) || [];
    if (classes.includes('art-card')) cards.add(href);
  }
  if (!links.has('Gym/')) throw new Error('Missing link to Gym/ in #collection');
  const destinations = [...entries].filter(name => name !== 'Gym').map(name => name + '/').concat(rooms);
  const missing = destinations.filter(href => !cards.has(href));
  if (missing.length) throw new Error('Missing artwork cards in #collection: ' + missing.join(', '));
  return destinations.length;
}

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

const cardCount = checkCollection();
await checkHTML(path.join(root, 'index.html'));
for (const name of entries) {
  await checkHTML(path.join(root, name, 'index.html'));
  if (artworks.includes(name)) await access(path.join(root, 'shared/previews/thumb', name + '.webp'));
}
for (const room of rooms) await checkHTML(path.join(root, room));
// The camera loads its model on demand, outside the HTML script graph.
const modelDirectory = path.join(root, 'Gym/vendor/movenet');
const model = JSON.parse(await readFile(path.join(modelDirectory, 'model.json'), 'utf8'));
await access(path.join(root, 'Gym/vendor/tf.min.js'));
for (const group of model.weightsManifest) {
  for (const shard of group.paths) await access(path.join(modelDirectory, shard));
}
console.log(`Checked ${cardCount} gallery cards, ${entries.size} project directories and ${checked.size + inlineScripts} scripts with their local imports.`);
