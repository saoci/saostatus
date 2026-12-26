export type Locale = 'zh-CN' | 'zh-TW' | 'en';
export type Settings = {
  title: string;
  language: Locale;
  appearance: 'system' | 'light' | 'dark';
  palette: 'paper' | 'green' | 'amber';
  background_image: string;
  background_opacity: number;
  terminal_opacity: number;
  refresh: number;
  nodes: string[];
  pingtasks: number[];
  show_billing: boolean;
  show_expiry: boolean;
  show_ping: boolean;
  show_traffic: boolean;
  show_globe: boolean;
  show_overview: boolean;
  show_admin: boolean;
  show_shell: boolean;
  ascii: boolean;
  usd_cny: number;
  eur_cny: number;
  footer: string;
};

export const defaults: Settings = {
  title: '',
  language: 'zh-CN',
  appearance: 'system',
  palette: 'paper',
  background_image: '',
  background_opacity: 100,
  terminal_opacity: 93,
  refresh: 3,
  nodes: [],
  pingtasks: [],
  show_billing: true,
  show_expiry: true,
  show_ping: true,
  show_traffic: true,
  show_globe: false,
  show_overview: true,
  show_admin: true,
  show_shell: true,
  ascii: false,
  usd_cny: 0,
  eur_cny: 0,
  footer: ''
};

function backgroundImage(input: unknown) {
  if (typeof input !== 'string') return '';
  const src = input.trim();
  if (/[\\\x00-\x1f]/.test(src)) return '';
  if (src.startsWith('/') && !src.startsWith('//')) return src;
  if (!/^https?:\/\//i.test(src)) return '';
  try {
    const url = new URL(src);
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}

function percentSetting(input: unknown, fallback: number, min: number) {
  if (typeof input !== 'number' && (typeof input !== 'string' || !input.trim())) return fallback;
  const n = Number(input);
  return Number.isFinite(n) ? Math.min(100, Math.max(min, n)) : fallback;
}

export function parseSettings(input: unknown): Settings {
  const out = { ...defaults };
  if (!input || typeof input !== 'object') return out;
  const obj = input as Record<string, unknown>;
  for (const [key, defaultValue] of Object.entries(defaults)) {
    const value = obj[key];
    if (typeof defaultValue === 'boolean') {
      if ([true, false, 'true', 'false', '0', '1', 0, 1].includes(value as string))
        Object.assign(out, { [key]: [true, 'true', '1', 1].includes(value as string) });
    }
  }
  const option = <T extends string>(value: unknown, list: T[], fallback: T) =>
    list.includes(value as T) ? (value as T) : fallback;
  out.language = option(obj.language, ['zh-CN', 'zh-TW', 'en'], out.language);
  out.appearance = option(obj.appearance, ['light', 'dark', 'system'], out.appearance);
  out.palette = option(obj.palette, ['paper', 'green', 'amber'], out.palette);
  out.background_image = backgroundImage(obj.background_image);
  out.background_opacity = percentSetting(obj.background_opacity, defaults.background_opacity, 0);
  out.terminal_opacity = percentSetting(obj.terminal_opacity, defaults.terminal_opacity, 75);
  out.refresh = Math.max(2, Math.min(120, Math.floor(Number(obj.refresh) || 3)));
  for (const key of ['usd_cny', 'eur_cny'] as const) {
    const rate = Number(obj[key]);
    out[key] = Number.isFinite(rate) && rate > 0 ? rate : 0;
  }
  if (typeof obj.title === 'string') out.title = obj.title.trim();
  if (typeof obj.footer === 'string') out.footer = obj.footer.trim();
  if (Array.isArray(obj.nodes)) out.nodes = obj.nodes.filter((id) => typeof id === 'string');
  if (Array.isArray(obj.pingtasks)) out.pingtasks = obj.pingtasks.map(Number).filter(Number.isSafeInteger);
  return out;
}

export interface Machine {
  uuid: string;
  name: string;
  region?: string;
  group?: string;
  tags?: string;
  hidden?: boolean;
  weight?: number;
  os?: string;
  kernel_version?: string;
  arch?: string;
  virtualization?: string;
  cpu_name?: string;
  cpu_cores?: number;
  mem_total?: number;
  disk_total?: number;
  swap_total?: number;
  price?: number;
  currency?: string;
  billing_cycle?: number;
  expired_at?: string | null;
  traffic_limit?: number;
  traffic_limit_type?: string;
}
export type Ping = {
  name?: string;
  latest?: number;
  avg?: number;
  loss?: number;
  total?: number;
  task_id?: string;
};
export interface Status {
  online?: boolean;
  time?: string;
  uptime?: number;
  cpu?: number;
  ram?: number;
  ram_total?: number;
  disk?: number;
  disk_total?: number;
  swap?: number;
  swap_total?: number;
  load?: number;
  load5?: number;
  load15?: number;
  process?: number;
  connections?: number;
  connections_udp?: number;
  net_in?: number;
  net_out?: number;
  net_total_up?: number;
  net_total_down?: number;
  traffic_cycle_mode?: string;
  ping?: Record<string, Ping>;
}
export type Task = { id: number; name: string; clients?: string[]; weight?: number; interval?: number };
export type Point = { time: string; value: number | null; count?: number };
export type Series = {
  metric_key: string;
  entity_id: string;
  tags?: { task_id?: string };
  interval_seconds?: number;
  points: Point[];
};
export type MetricSet = { series: Series[]; start: string; end: string };
export type Sample = [number, number | null];
export type Line = Ping & { id: string; name: string; latency: Sample[]; losses: Sample[] };
export type NodeView = {
  info: Machine;
  live: Status;
  state: 'up' | 'down' | 'unknown';
  region: string;
  group: string;
  cpu?: number;
  ram?: number;
  disk?: number;
  usage?: number;
  quota?: number;
  traffic?: number;
  ping?: number;
  lines: Line[];
  days?: number;
  currency: string;
  price?: number;
};

export const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
export const ratio = (used?: number, total?: number) =>
  valid(used) && valid(total) && total > 0 ? (used / total) * 100 : undefined;
export function usage(type: string | undefined, up?: number, down?: number) {
  if (type === 'up') return up;
  if (type === 'down') return down;
  if (!valid(up) || !valid(down)) return undefined;
  if (type === 'min') return Math.min(up, down);
  if (type === 'max') return Math.max(up, down);
  return up + down;
}
export function code(region = '') {
  const value = region.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(value)) return value;
  if (/^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(value))
    return Array.from(value, (s) => String.fromCharCode(s.codePointAt(0)! - 127397)).join('');
  return value;
}

export function samples(s?: Series): Sample[] {
  if (!Array.isArray(s?.points)) return [];
  return s.points
    .flatMap((p): Sample[] => {
      const time = Date.parse(p.time);
      if (!valid(time)) return [];
      return [[time, p.count !== 0 && valid(p.value) && p.value >= 0 ? p.value : null]];
    })
    .sort((a, b) => a[0] - b[0]);
}

// Times are aligned to server buckets. Never interpolate across a missing measurement.
export function buckets(points: Sample[], start: number, end: number, count: number, peak = false) {
  const sum = new Float64Array(count);
  const n = new Uint32Array(count);
  const step = (end - start) / count;
  if (!Number.isFinite(step) || step <= 0) return Array<number | null>(count).fill(null);
  for (const [ts, v] of points) {
    if (!valid(v) || ts < start || ts > end) continue;
    const i = Math.min(count - 1, Math.floor((ts - start) / step));
    sum[i] = peak ? Math.max(sum[i], v) : sum[i] + v;
    n[i]++;
  }
  return Array.from(n, (num, i) => (num ? sum[i] / (peak ? 1 : num) : null));
}

export function pingLines(
  info: Machine,
  status: Status,
  tasks: Task[],
  series: Series[],
  config: Settings
): Line[] {
  if (!config.show_ping) return [];
  const ids = new Set([
    ...tasks.filter((t) => !t.clients?.length || t.clients.includes(info.uuid)).map((t) => String(t.id)),
    ...Object.keys(status.ping ?? {}),
    ...series.map((s) => s.tags?.task_id).filter((x): x is string => !!x)
  ]);
  return Array.from(ids)
    .filter((id) => !config.pingtasks.length || config.pingtasks.includes(Number(id)))
    .map((id) => {
      const stat = status.ping?.[id];
      const related = series.filter((s) => s.tags?.task_id === id);
      const latency = samples(related.find((s) => s.metric_key === 'ping.latency_ms'));
      const losses = samples(related.find((s) => s.metric_key === 'ping.loss')).map(
        ([ts, v]): Sample => [ts, v === null ? null : v * 100]
      );
      return {
        ...stat,
        id,
        name: tasks.find((t) => String(t.id) === id)?.name || stat?.name || '#' + id,
        latency,
        losses
      };
    });
}

export function nodesFor(
  machines: Machine[],
  latest: Record<string, Status>,
  tasks: Task[],
  metrics: Series[],
  config: Settings,
  now = Date.now()
): NodeView[] {
  const history = new Map<string, Series[]>();
  for (const s of metrics) {
    if (!history.has(s.entity_id)) history.set(s.entity_id, []);
    history.get(s.entity_id)!.push(s);
  }
  return machines
    .filter((n) => n?.uuid && !n.hidden && (!config.nodes.length || config.nodes.includes(n.uuid)))
    .sort((a, b) => (a.weight ?? 0) - (b.weight ?? 0))
    .map((info) => {
      const live = latest[info.uuid] ?? {};
      const state = live.online === true ? 'up' : live.online === false ? 'down' : 'unknown';
      const amount = usage(info.traffic_limit_type, live.net_total_up, live.net_total_down);
      const quota = info.traffic_limit;
      const lines = pingLines(info, live, tasks, history.get(info.uuid) ?? [], config);
      const latency = lines.map((l) => l.latest).filter((v): v is number => valid(v) && v >= 0);
      const expiry = config.show_expiry && info.expired_at ? Date.parse(info.expired_at) : NaN;
      const cur = info.currency?.trim().toUpperCase() || 'USD';
      const currency =
        ({ $: 'USD', US$: 'USD', '¥': 'CNY', '￥': 'CNY', RMB: 'CNY', '€': 'EUR' } as Record<string, string>)[
          cur
        ] ?? cur;
      return {
        info,
        live,
        state,
        region: code(info.region),
        group: info.group?.trim() || '',
        cpu: live.cpu,
        ram: ratio(live.ram, live.ram_total || info.mem_total),
        disk: ratio(live.disk, live.disk_total || info.disk_total),
        usage: amount,
        quota,
        traffic: ratio(amount, quota),
        lines,
        ping: latency.length ? Math.min(...latency) : undefined,
        days: expiry > 0 && expiry - now < 36525 * 86400000 ? Math.ceil((expiry - now) / 86400000) : undefined,
        currency,
        price: config.show_billing && info.price !== 0 ? info.price : undefined
      };
    });
}

export const bytes = (n?: number | null) => {
  if (!valid(n) || n < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.max(0, Math.min(units.length - 1, Math.floor(Math.log(n || 1) / Math.log(1024))));
  const amount = n / 1024 ** i;
  return `${+amount.toFixed(i === 0 || amount >= 100 ? 0 : amount >= 10 ? 1 : 2)} ${units[i]}`;
};
export const speed = (n?: number | null) => (valid(n) && n >= 0 ? bytes(n) + '/s' : '—');
export const pct = (n?: number | null) => (valid(n) ? +n.toFixed(1) + '%' : '—');
export const ms = (n?: number | null) => (valid(n) && n >= 0 ? Math.round(n) + ' ms' : '—');
export const money = (n: number, currency: string) => {
  const symbol = currency === 'USD' ? 'US$' : currency === 'CNY' ? '¥' : currency === 'EUR' ? '€' : currency + ' ';
  return symbol + n.toFixed(2);
};
export function billing(nodes: NodeView[], config: Settings) {
  const totals = new Map<string, [number, number]>();
  for (const { info, price, days, currency } of nodes) {
    if (!valid(price) || price <= 0 || !info.billing_cycle || info.billing_cycle < 0) continue;
    const rate = currency === 'USD' ? config.usd_cny : currency === 'EUR' ? config.eur_cny : 0;
    const key = rate ? 'CNY' : currency;
    const pair = totals.get(key) ?? [0, 0];
    const cost = price * (rate || 1);
    const frequency = info.billing_cycle;
    pair[0] += cost / (frequency === 365 ? 12 : frequency === 180 ? 6 : frequency === 90 ? 3 : frequency / 30);
    if (valid(days)) pair[1] += (cost * Math.max(days, 0)) / frequency;
    totals.set(key, pair);
  }
  return Array.from(totals, ([cur, values]) => ({ cur, monthly: values[0], remaining: values[1] }));
}
// Agents rarely report at identical timestamps. Average each node per time slot before summing rates.
export function aggregate(series: Series[], key: string, ids: Set<string>, start: number, end: number) {
  const totals = new Map<number, number>();
  const count = 60;
  for (const s of series) {
    if (s.metric_key !== key || !ids.has(s.entity_id)) continue;
    buckets(samples(s), start, end, count).forEach((value, i) => {
      if (value === null) return;
      const time = start + ((end - start) * i) / (count - 1);
      totals.set(time, (totals.get(time) ?? 0) + value);
    });
  }
  return [...totals].sort((a, b) => a[0] - b[0]);
}
