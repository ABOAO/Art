import { copyFile, mkdir, mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const fishBuild = process.argv[2] === '--fish';
if (process.argv.length > (fishBuild ? 3 : 2)) throw new Error('Usage: node tools/build.mjs [--fish]');
const destination = path.join(root, fishBuild ? 'Fish/dist' : 'dist');
const artworks = ['Fish', 'Karesansui', 'Onepiece', 'Paintings', 'SadWheels', 'SplashInk', 'Universe'];

// Each rule names a public directory. Nested directories are opt-in.
const publicDirectories = [
  ...artworks.map(name => [name, /^(?:[\w-]+\.(?:js|css)|README\.md)$/]),
  ['shared', /^(?:[\w-]+\.(?:js|css)|favicon\.svg)$/],
  ['shared/vendor', /\.js$/],
  ['shared/previews', /\.(?:jpg|webp)$/, true],
  ['Fish/textures', /^(?:Facade\d+_(?:Color|Emission)\.jpg|README\.md)$/],
  ['Karesansui/assets', /\.webp$/],
  ['SadWheels/assets', /\.webp$/],
  ['SplashInk/assets', /\.webp$/],
  ['Onepiece/assets', /\.(?:png|jpe?g|webp)$/],
  ['Onepiece/vendor', /\.js$/],
  ['Onepiece/data', /\.json$/],
  ['Onepiece/models', /^(?:sunny|merry)\.glb$|^(?:sunny|merry)\/.+\.(?:glb|gltf|bin|png|jpe?g|webp|ktx2|md|txt)$/i, true],
  ['Paintings/assets', /\.webp$/],
  ['Paintings/lib', /\.js$/],
  ['Universe/assets', /\.(?:png|jpe?g|webp)$|^ATTRIBUTION\.md$/],
  ['Gym', /\.(?:js|css)$|^(?:runner|fishing|flappy)\.html$/],
  ['Gym/assets', /\.(?:png|ttf)$|^FONT-LICENSE\.md$/],
  ['Gym/vendor', /^(?:tf\.min\.js|LICENSE\.txt|SOURCES\.md)$/],
  ['Gym/vendor/movenet', /\.(?:json|bin)$/],
  ['SeanPixel', /\.(?:js|css|jpe?g|webp|png|svg|woff2)$/],
  ['Work01/preview', /\.(?:js|css)$/, true],
  ['Work01/public/art', /\.(?:webp|jpg|svg)$/]
];
const backupName = /(?:^|[._-])(?:backup|original|prewarp)(?:[._-]|$)/i;

async function copyDirectory(site, directory, pattern, nested = false, subdirectory = '') {
  const relativeDir = path.join(directory, subdirectory);
  const source = path.join(root, relativeDir);
  const target = path.join(site, relativeDir);
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const name = entry.name;
    if (name.startsWith('.') || name === 'node_modules' || backupName.test(name)) continue;
    const relativeName = path.posix.join(subdirectory, name);
    if (entry.isDirectory() && nested) {
      await copyDirectory(site, directory, pattern, true, relativeName);
    } else if (entry.isFile() && pattern.test(relativeName)) {
      await copyFile(path.join(source, name), path.join(target, name));
    }
  }
}

const staging = await mkdtemp(path.join(path.dirname(destination), '.art-build-'));
const site = path.join(staging, 'site');
const previous = path.join(staging, 'previous');
try {
  for (const directory of ['', ...artworks, 'Gym', 'Work01', 'SeanPixel']) {
    await mkdir(path.join(site, directory), { recursive: true });
    await copyFile(path.join(root, directory, 'index.html'), path.join(site, directory, 'index.html'));
  }
  for (const [directory, pattern, nested] of publicDirectories) {
    await copyDirectory(site, directory, pattern, nested);
  }

  let hasPrevious = true;
  try {
    await rename(destination, previous);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    hasPrevious = false;
  }
  try {
    await rename(site, destination);
  } catch (error) {
    // If another build has just published, its complete directory remains in place.
    if (hasPrevious && !['EEXIST', 'ENOTEMPTY'].includes(error.code)) await rename(previous, destination);
    throw error;
  }
} finally {
  await rm(staging, { recursive: true, force: true });
}
console.log('Built the gallery, seven artworks, exercise arcade, quiz and SeanPixel in ' + path.relative(root, destination) + '/');
