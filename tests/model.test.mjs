import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregate,
  billing,
  buckets,
  bytes,
  code,
  defaults,
  nodesFor,
  parseSettings,
  ratio,
  samples,
  usage
} from '../src/model.ts';

const base = { uuid: 'a', name: 'HK', region: '🇭🇰', traffic_limit: 100, traffic_limit_type: 'max' };
test('only explicitly visible nodes, ordered, without invented online state', () => {
  const nodes = nodesFor(
    [base, { uuid: 'b', hidden: true }, { uuid: 'c', weight: -1 }, { uuid: 'd' }],
    { c: { online: false }, a: { online: true } },
    [],
    [],
    defaults
  );
  assert.deepEqual(
    nodes.map((n) => n.state),
    ['down', 'up', 'unknown']
  );
  assert.equal(nodes[1].region, 'HK');
  assert.equal(code('nl'), 'NL');
  assert.equal(nodes[1].ram, undefined);
  assert.equal(ratio(1, 0), undefined);
  assert.equal(bytes(0), '0 B');
});
test('a partial live response does not turn missing values into zero', () => {
  assert.equal(usage('up', 3, undefined), 3);
  assert.equal(usage('sum', 3, undefined), undefined);
  assert.deepEqual(
    ['sum', 'up', 'down', 'max', 'min'].map((type) => usage(type, 3, 7)),
    [10, 3, 7, 7, 3]
  );
  const [node] = nodesFor([base], { a: { net_total_up: 100, net_total_down: 110 } }, [], [], defaults);
  assert.equal(Math.round(node.traffic), 110);
});
test('actual zero, timeout and missing time windows remain distinct', () => {
  const start = '2026-01-01T00:00:00Z';
  const ts = Date.parse(start);
  const serie = {
    entity_id: 'a',
    metric_key: 'ping.loss',
    tags: { task_id: '8' },
    points: [
      { time: start, value: 0.25, count: 4 },
      { time: new Date(ts + 1000).toISOString(), value: 0, count: 0 }
    ]
  };
  const [n] = nodesFor([base], { a: { ping: { 8: { latest: -1, loss: 25 }, 9: { latest: 10 } } } }, [], [serie], {
    ...defaults,
    pingtasks: [8]
  });
  assert.deepEqual(n.lines[0].losses, [
    [ts, 25],
    [ts + 1000, null]
  ]);
  assert.equal(n.lines[0].loss, 25);
  assert.equal(n.ping, undefined);
  assert.deepEqual(
    buckets(
      [
        [0, 0],
        [2, null],
        [4, 100]
      ],
      0,
      5,
      5
    ),
    [0, null, null, null, 100]
  );
  assert.deepEqual(samples({ points: [{ time: start, value: -1 }] }), [[ts, null]]);
  assert.deepEqual(aggregate([serie], 'ping.loss', new Set(['b']), ts, ts + 1000), []);
});

test('the total rate averages per node before summing staggered samples', () => {
  const at = (ms, value) => ({ time: new Date(ms).toISOString(), value });
  const series = [
    { metric_key: 'net.in.rate', entity_id: 'a', points: [at(1, 20), at(30, 10)] },
    { metric_key: 'net.in.rate', entity_id: 'b', points: [at(250, 4), at(11000, null), at(599999, 0)] },
    { metric_key: 'net.out.rate', entity_id: 'a', points: [at(1, 80)] }
  ];
  assert.deepEqual(aggregate(series, 'net.in.rate', new Set(['a', 'b']), 0, 600000), [
    [0, 19],
    [600000, 0]
  ]);
});

test('far-future dates are long term and cannot inflate remaining cost', () => {
  const config = { ...defaults, show_billing: true };
  const info = { ...base, billing_cycle: 30, price: 10, expired_at: '2226-12-19T00:00:00Z' };
  const [item] = nodesFor([info], {}, [], [], config, Date.parse('2026-12-26'));
  assert.equal(item.days, undefined);
  assert.equal(billing([item], config)[0].remaining, 0);
  const [expired] = nodesFor(
    [{ ...info, expired_at: '2026-12-25' }],
    {},
    [],
    [],
    config,
    Date.parse('2026-12-26')
  );
  assert.equal(expired.days, -1);
});
test('managed values and currency conversion preserve original denominations by default', () => {
  const config = parseSettings({
    columns: '4',
    refresh: -1,
    show_billing: 'true',
    show_globe: 'false',
    pingtasks: null
  });
  assert.ok(!Object.hasOwn(config, 'columns'), 'ignore retired card settings');
  assert.equal(config.refresh, 2);
  assert.equal(config.show_globe, false);
  const items = nodesFor(
    [{ ...base, billing_cycle: 365, price: 120, currency: '$', expired_at: '2026-01-11' }],
    {},
    [],
    [],
    config,
    Date.parse('2026-01-01')
  );
  assert.equal(items[0].days, 10);
  assert.equal(billing(items, config)[0].monthly, 10);
  assert.equal(billing(items, { ...config, usd_cny: 7 })[0].monthly, 70);
  assert.equal(
    billing(
      nodesFor([{ ...base, price: 120, billing_cycle: 30 }], {}, [], [], { ...defaults, show_billing: false }),
      defaults
    ).length,
    0
  );
});
