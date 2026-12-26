// Imported only by the local Vite demo. Never substituted for a failed API request.
import type { Method } from './api.ts';
import type { Machine, Status, Series, Task } from './model.ts';

const gb = 1024 ** 3;
const names = ['香港 01', '东京 01', '新加坡 01', '洛杉矶 01', '法兰克福 01', '阿姆斯特丹', '伦敦 01', '巴黎 01'];
const nodes: Machine[] = names.map((name, i) => ({
  uuid: ['hk-01', 'jp-01', 'sg-01', 'us-01', 'de-01', 'nl-01', 'gb-01', 'fr-01'][i],
  name,
  region: ['HK', 'JP', 'SG', 'US', 'DE', 'NL', 'GB', 'FR'][i],
  group: ['亚洲', '亚洲', '亚洲', '美洲', '欧洲', '欧洲', '欧洲', '欧洲'][i],
  arch: 'amd64',
  virtualization: 'kvm',
  kernel_version: '6.1.0',
  cpu_name: 'AMD EPYC 7B13',
  cpu_cores: [4, 4, 2, 8, 4, 2, 4, 2][i],
  mem_total: 8 * gb,
  disk_total: 100 * gb,
  swap_total: 2 * gb,
  os: i % 2 ? 'Debian 12' : 'Ubuntu 24.04 LTS',
  price: [39, 12, 49.9, 30, 0, 25, -1, 15][i],
  billing_cycle: i < 2 ? 30 : 365,
  currency: i === 0 ? '¥' : i > 3 ? '€' : '$',
  expired_at:
    i !== 4 ? new Date(Date.now() + [24, 21, 150, 76, 0, 120, 130, 45][i] * 86400000).toISOString() : null,
  traffic_limit: [1000, 256, 1000, 500, 0, 500, 500, 1000][i] * gb,
  traffic_limit_type: 'sum'
}));
const tasks: Task[] = ['电信', '联通', '移动'].map((name, i) => ({
  name,
  id: i + 1,
  clients: nodes.map((n) => n.uuid),
  interval: 60
}));
function status(i: number): Status {
  const phase = Date.now() / 15000;
  return {
    online: true,
    time: new Date().toISOString(),
    cpu: [22, 17, 25, 36, 20, 31, 18, 23][i],
    ram: [0.48, 0.41, 0.38, 0.62, 0.32, 0.51, 0.39, 0.57][i] * 8 * gb,
    swap: 0.14 * gb,
    disk: [31, 56, 28, 44, 27, 39, 53, 36][i] * gb,
    uptime: [128, 97, 63, 201, 76, 102, 45, 88][i] * 86400 + 21712,
    load: 0.43,
    load5: 0.39,
    load15: 0.31,
    process: 133,
    connections: 364,
    connections_udp: 23,
    net_in: ([4.4, 6.2, 3.1, 2.8, 3.2, 2.1, 2.7, 1.7][i] + 0.3 * Math.sin(i + phase)) * 1024 ** 2,
    net_out: ([2.4, 1.5, 1.1, 0.8, 1.3, 0.9, 1, 0.6][i] + 0.12 * Math.cos(i + phase)) * 1024 ** 2,
    net_total_up: [146, 80, 214, 91, 99, 83, 48, 98][i] * gb,
    net_total_down: [212, 156, 268, 113, 146, 258, 34, 135][i] * gb,
    traffic_cycle_mode: 'monthly',
    ping: Object.fromEntries(
      tasks.map(({ id, name }) => [
        id,
        {
          name,
          latest: [12, 24, 42, 143, 168, 181, 189, 195][i] + (id - 1) * 11,
          loss: i === 3 && id === 3 ? 4 : 0
        }
      ])
    )
  };
}

export function demo(method: Method, params: Record<string, unknown>) {
  if (method === 'common:getNodes') return Object.fromEntries(nodes.map((n) => [n.uuid, n]));
  if (method === 'common:getNodesLatestStatus')
    return Object.fromEntries(nodes.map((n, i) => [n.uuid, status(i)]));
  if (method === 'public:getPublicPingTasks') return tasks;
  const current = status(nodes.findIndex((n) => n.uuid === params.entity_id));
  if (method === 'public:getPingMetricStats')
    return { stats: Object.entries(current.ping!).map(([task_id, p]) => ({ ...p, task_id, total: 60 })) };
  const count = Number(params.max_points);
  const end = Date.now();
  const start = end - Number(params.hours) * 3600000;
  const series: Series[] = [];
  nodes.forEach(({ uuid }, i) => {
    if (!(params.entity_ids as string[]).includes(uuid)) return;
    const n = status(i);
    const values: Record<string, number | undefined> = {
      'cpu.usage': n.cpu,
      'memory.used': n.ram,
      'swap.used': n.swap,
      'disk.used': n.disk,
      'net.in.rate': n.net_in,
      'net.out.rate': n.net_out,
      'connections.tcp': 341,
      'connections.udp': 23,
      'process.count': 133
    };
    for (const metric_key of params.metric_keys as string[]) {
      const ping = metric_key.startsWith('ping.');
      for (const id of ping ? [1, 2, 3] : [0]) {
        const base = ping ? n.ping![id].latest! : values[metric_key]!;
        series.push({
          metric_key,
          entity_id: uuid,
          tags: ping ? { task_id: String(id) } : undefined,
          points: Array.from({ length: count }, (_, j) => {
            const phase = (j + i + id) * 0.51;
            // Shared changes in demand are visible in the combined ten-minute preview.
            const demand = metric_key.startsWith('net.')
              ? 0.82 + 0.56 * Math.sin(j * 0.37 + (metric_key === 'net.out.rate' ? 1.9 : 0))
              : 1;
            const loss = i === 3 && id === 3 && j % 25 === 7;
            const variance = ping ? 0.12 : metric_key.includes('used') ? 0.06 : 0.45;
            const value =
              metric_key === 'ping.loss'
                ? Number(loss)
                : loss
                  ? -1
                  : base *
                    demand *
                    (ping && (j + id * 13) % 35 === 4 ? 12 : 1) *
                    (1 + variance * (Math.cos(phase) + Math.sin(phase * 3.3) * 0.65));
            return { time: new Date(start + ((end - start) * j) / (count - 1)).toISOString(), value, count: 1 };
          })
        });
      }
    }
  });
  return { series, start: new Date(start).toISOString(), end: new Date(end).toISOString() };
}
