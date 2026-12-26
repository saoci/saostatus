import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, parseSettings, nodesFor } from '../src/model.ts';

const theme = JSON.parse(readFileSync('komari-theme.json', 'utf8'));
test('the managed form and the public theme agree on keys and defaults', () => {
  assert.equal(theme.configuration.type, 'managed');
  const fields = theme.configuration.data.filter((f) => f.type !== 'title');
  assert.equal(fields.length, Object.keys(defaults).length);
  const values = Object.fromEntries(fields.map((field) => [field.key, field.default]));
  assert.deepEqual(Object.keys(values).sort(), Object.keys(defaults).sort());
  assert.deepEqual(parseSettings(values), defaults);
  for (const item of fields) {
    if (item.type === 'select') assert.ok(item.options.split(',').includes(item.default));
    if (item.type === 'switch') assert.equal(typeof item.default, 'boolean');
  }
});
test('node and ping task selectors limit row, deep-link and probe data', () => {
  const config = parseSettings({ nodes: ['a', 'c'], pingtasks: ['2'] });
  const [a, ...others] = nodesFor(
    [{ uuid: 'a' }, { uuid: 'b' }, { uuid: 'c', hidden: true }],
    { a: { ping: { 1: { latest: 20 }, 2: { latest: 100 } } } },
    [],
    [],
    config
  );
  assert.equal(a.info.uuid, 'a');
  assert.equal(a.ping, 100);
  assert.deepEqual(others, []);
});
test('the terminal disclosure honors independent billing and expiry preferences', () => {
  const record = { uuid: 'a', price: 49.9, currency: '￥', billing_cycle: 30, expired_at: '2027-01-31' };
  const node = (options = {}, machine = record) =>
    nodesFor([machine], {}, [], [], parseSettings(options), Date.parse('2027-01-01'))[0];
  assert.equal(node().price, 49.9);
  assert.equal(node().currency, 'CNY');
  assert.equal(node().days, 30);
  assert.equal(node({ show_billing: 'false' }).price, undefined);
  assert.equal(node({ show_billing: false }).days, 30);
  assert.equal(node({ show_expiry: false }).price, 49.9);
  assert.equal(node({ show_expiry: false }).days, undefined);
  assert.equal(node({}, { ...record, price: 0 }).price, undefined);
  assert.equal(node({}, { ...record, price: -1 }).price, -1);
});

test('managed wallpaper supports image links and root paths on both page routes', () => {
  const src = 'https://images.example.org/paper.webp?size=lg&v=2';
  assert.equal(parseSettings({ background_image: ' ' + src + ' ' }).background_image, src);
  assert.equal(parseSettings({ background_image: '/images/paper.webp' }).background_image, '/images/paper.webp');
  for (const value of [
    undefined, '', '  ', false, {}, 'file:///paper.jpg', 'data:text/plain,hello', 'javascript:void(0)',
    '//other.example.org/paper.jpg', '/\\other.example.org/x', 'https://example.org@images.example.org/x',
    'https://', 'https://bad host/x', 'images/paper.jpg'
  ]) {
    assert.equal(parseSettings({ background_image: value }).background_image, '');
  }
});

test('wallpaper opacity accepts zero and the terminal fill is bounded separately', () => {
  const settings = parseSettings({ background_opacity: '0', terminal_opacity: '86' });
  assert.equal(settings.background_opacity, 0);
  assert.equal(settings.terminal_opacity, 86);
  for (const [input, image, fill] of [[-10, 0, 75], [120, 100, 100], [null, 100, 93], ['', 100, 93], ['x', 100, 93]]) {
    const parsed = parseSettings({ background_opacity: input, terminal_opacity: input });
    assert.equal(parsed.background_opacity, image);
    assert.equal(parsed.terminal_opacity, fill);
  }
});
