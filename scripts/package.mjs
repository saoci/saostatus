import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { zipSync, unzipSync, strToU8 } from 'fflate';
import assert from 'node:assert/strict';

const readJSON = (name) => JSON.parse(readFileSync(name, 'utf8'));
const manifest = readJSON('komari-theme.json');
assert.equal(manifest.version, readJSON('package.json').version);
assert.match(manifest.short, /^[\w-]+$/);
assert.notEqual(manifest.short.toLowerCase(), 'default');
const page = readFileSync('dist/index.html', 'utf8');
for (const part of [
  '<title>Komari Monitor</title>',
  '<meta name="description" content="A simple server monitor tool." />',
  '</head>',
  '</body>'
]) {
  assert.ok(page.includes(part), 'Missing Komari placeholder ' + part);
}

const files = {
  'komari-theme.json': readFileSync('komari-theme.json'),
  'preview.png': readFileSync(manifest.preview),
  'licenses/JetBrains-Mono.txt': readFileSync('fonts/OFL.txt'),
  'licenses/echarts-NOTICE.txt': readFileSync('node_modules/echarts/NOTICE'),
  'licenses/tslib.txt': readFileSync('node_modules/tslib/LICENSE.txt'),
  'licenses/tslib-notice.txt': readFileSync('node_modules/tslib/CopyrightNotice.txt')
};
for (const name of ['world-countries', 'preact', 'cobe', 'phenomenon', 'echarts', 'zrender']) {
  files['licenses/' + name + '.txt'] = readFileSync('node_modules/' + name + '/LICENSE');
}
files['licenses/coordinates.json'] = strToU8(
  JSON.stringify(
    Object.fromEntries(readJSON('node_modules/world-countries/countries.json').map((c) => [c.cca2, c.latlng]))
  )
);
files['licenses/coordinates.txt'] = strToU8(
  'Country coordinates derived from https://github.com/mledoze/countries under ODbL 1.0. See world-countries.txt. The adapted dataset is in coordinates.json.'
);
for (const name of readdirSync('node_modules/echarts/licenses')) {
  files['licenses/echarts/' + name] = readFileSync('node_modules/echarts/licenses/' + name);
}
function collect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const file = dir + '/' + entry.name;
    if (entry.isDirectory()) {
      collect(file);
      continue;
    }
    assert.ok(entry.isFile() && /\.(html|js|css|woff2|svg|txt)$/i.test(file), 'Unexpected artifact ' + file);
    const bytes = readFileSync(file);
    if (/\.(html|js|css)$/i.test(file)) {
      assert.doesNotMatch(
        bytes.toString(),
        /kmk_[a-z0-9]{10,}|hk-01|jp-01|__DEMO__|KOMARI_ORIGIN|127\.0\.0\.1:\d+/i,
        'Check bundle for development data in ' + file
      );
    }
    files[file] = bytes;
  }
}
collect('dist');
for (const [, url] of page.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)) assert.ok(files['dist' + url], url);
const result = zipSync(files, { level: 9 });
const unpacked = unzipSync(result);
assert.deepEqual(Object.keys(unpacked).sort(), Object.keys(files).sort());
for (const [name, bytes] of Object.entries(files)) assert.ok(Buffer.from(unpacked[name]).equals(bytes), name);
const name = 'release/SaoStatus-v' + manifest.version + '.zip';
mkdirSync('release', { recursive: true });
writeFileSync(name, result);
console.log(name, Object.keys(files).length + ' entries, ' + (result.length / 1024 / 1024).toFixed(2) + ' MiB');
