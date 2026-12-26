import { parseSettings, type Machine, type MetricSet, type Ping, type Status, type Task } from './model.ts';

export type Method =
  | 'common:getNodes'
  | 'common:getNodesLatestStatus'
  | 'public:getPublicPingTasks'
  | 'public:queryMetrics'
  | 'public:getPingMetricStats';

let requestId = 0;
export class PrivateSite extends Error {}
async function request(path: string, signal: AbortSignal, data?: object) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    ...(data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
  });
  if ([401, 403].includes(response.status)) throw new PrivateSite();
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function rpc<T>(method: Method, signal: AbortSignal, params: Record<string, unknown> = {}): Promise<T> {
  if (__DEMO__) return (await import('./demo')).demo(method, params) as T;
  const id = ++requestId;
  const payload = await request('/api/rpc2', signal, { jsonrpc: '2.0', method, params, id });
  if (payload?.error || payload?.id !== id || payload?.result == null || typeof payload.result !== 'object')
    throw new Error('Invalid response: ' + method);
  return payload.result;
}

export async function site(signal: AbortSignal) {
  if (__DEMO__) return { title: 'SaoStatus', config: parseSettings({}) };
  const payload = await request('/api/public', signal);
  if (!payload.data || typeof payload.data !== 'object') throw new Error('Missing public settings');
  const theme = payload.data.theme;
  return {
    title: String(payload.data.sitename || ''),
    config: parseSettings(!theme || theme === 'saostatus' ? payload.data.theme_settings : {})
  };
}

export async function machines(signal: AbortSignal) {
  const data = await rpc<Record<string, Machine>>('common:getNodes', signal);
  return Object.values(data).filter(
    (n) => n && !n.hidden && typeof n.uuid === 'string' && n.uuid && typeof n.name === 'string'
  );
}
export const statuses = (signal: AbortSignal) =>
  rpc<Record<string, Status>>('common:getNodesLatestStatus', signal);
export async function pingTasks(signal: AbortSignal) {
  const result = await rpc<Task[]>('public:getPublicPingTasks', signal);
  if (!Array.isArray(result)) throw new Error('Missing tasks');
  return result.slice().sort((a, b) => (a.weight ?? 0) - (b.weight ?? 0));
}

export const resourceKeys = [
  'cpu.usage',
  'memory.used',
  'swap.used',
  'disk.used',
  'process.count',
  'connections.tcp',
  'connections.udp',
  'net.in.rate',
  'net.out.rate'
];
export const pingKeys = ['ping.latency_ms', 'ping.loss'];

export async function metrics(
  signal: AbortSignal,
  ids: string[],
  keys: string[],
  hours: number,
  maxPoints: number
) {
  const result = await rpc<MetricSet>('public:queryMetrics', signal, {
    entity_ids: ids,
    metric_keys: keys,
    hours,
    max_points: maxPoints,
    fill_empty: true,
    aggregation: 'avg'
  });
  if (!Array.isArray(result.series)) throw new Error('Missing series');
  return result;
}

export async function pingStats(signal: AbortSignal, id: string, hours: number) {
  const result = await rpc<{ stats: Ping[] }>('public:getPingMetricStats', signal, {
    entity_id: id,
    hours,
    max_points: 240
  });
  return result.stats ?? [];
}
