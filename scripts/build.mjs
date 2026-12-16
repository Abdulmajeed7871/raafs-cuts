import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';

const type = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', jpg: 'image/jpeg', png: 'image/png',
  woff2: 'font/woff2', woff: 'font/woff' };
const assets = {};
async function collect(directory = '') {
  for (const entry of await readdir('out' + directory, { withFileTypes: true })) {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) {
      await collect(path);
      continue;
    }
    const extension = entry.name.split('.').pop();
    if (!Object.hasOwn(type, extension)) continue;
    if (/^\/(?:beard|fade|haircut|raf-barbershop|raf-portrait)\.jpg$|^\/raf-illustration\.png$/.test(path)) continue;
    const binary = ['jpg', 'png', 'woff2', 'woff'].includes(extension);
    const data = await readFile('out' + path, binary ? 'base64' : 'utf8');
    const asset = { type: type[extension], binary, data };
    if (extension === 'html') {
      asset.inlineScripts = [...data.matchAll(/<script\b[^>]*>([^]*?)<\/script>/g)]
        .filter(([, content]) => content.length)
        .map(([, content]) => "'sha256-" + createHash('sha256').update(content).digest('base64') + "'");
    }
    assets[path] = asset;
  }
}
await collect();
await mkdir('dist/server', { recursive: true });
const worker = await readFile('worker.js', 'utf8');
const business = await readFile('lib/business.js', 'utf8');
await writeFile('dist/server/index.js', worker.replace(
  "import assets from './assets.generated.js';",
  () => 'const assets = ' + JSON.stringify(assets) + ';',
).replace("import { services, hours } from './lib/business.js';", () => business.replace(/^export /gm, '')));
await mkdir('dist/.openai', { recursive: true });
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
