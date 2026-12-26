import { useEffect, useRef, useState } from 'preact/hooks';
import {
  aggregate,
  billing,
  buckets,
  bytes,
  valid,
  money,
  ms,
  pct,
  speed,
  type NodeView,
  type MetricSet
} from './model.ts';
import {
  Cmd,
  Clock,
  Icon,
  Link,
  State,
  Price,
  Expiry,
  Notice,
  nodeURL,
  regionName,
  capacity,
  latency,
  ProbeStrip,
  useUI,
  useText
} from './ui.tsx';
import { Globe } from './globe.tsx';

type Field = 'cpu' | 'ram' | 'disk' | 'traffic' | 'usage' | 'ping' | 'days' | 'price' | 'speed' | 'name' | '';
const mean = (list: (number | undefined)[]) => {
  const values = list.filter(valid);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
};
const sum = (list: (number | undefined)[]) =>
  list.some(valid) ? list.filter(valid).reduce((a, b) => a + b, 0) : undefined;
const rate = (n: NodeView) => sum([n.live.net_in, n.live.net_out]);
const numeric = (n: NodeView, key: Exclude<Field, 'name' | ''>) => (key === 'speed' ? rate(n) : n[key]);

function Bandwidth({ nodes, data }: { nodes: NodeView[]; data?: MetricSet }) {
  const t = useText();
  const ids = new Set(nodes.map((n) => n.info.uuid));
  const start = data ? Date.parse(data.start) : 0;
  const end = data ? Date.parse(data.end) : 0;
  const series = data?.series ?? [];
  const down = buckets(aggregate(series, 'net.in.rate', ids, start, end), start, end, 12);
  const up = buckets(aggregate(series, 'net.out.rate', ids, start, end), start, end, 12);
  const online = nodes.filter((n) => n.state === 'up');
  function trend(values: (number | null)[], name: string) {
    const peak = Math.max(1, ...values.filter(valid));
    const title = t('近 10 分钟', 'Last 10 min', '近 10 分鐘') + ' · ' + name;
    return (
      <span class="trend" role="img" aria-label={title} title={title}>
        {values.map((v, i) => (
          <i
            key={i}
            style={{
              height: (v === null ? 8 : Math.max(12, (100 * v) / peak)) + '%',
              opacity: v === null ? 0.18 : 1
            }}
            title={name + ' ' + speed(v)}
          />
        ))}
      </span>
    );
  }
  return (
    <>
      <span class="net-value net-down">
        {trend(down, t('下行', 'Down'))}
        <span class="down">↓</span> {speed(sum(online.map((n) => n.live.net_in)))}
      </span>
      <span class="net-value net-up">
        {trend(up, t('上行', 'Up'))}
        <span class="up">↑</span> {speed(sum(online.map((n) => n.live.net_out)))}
      </span>
    </>
  );
}

function Summary({ nodes, net }: { nodes: NodeView[]; net?: MetricSet }) {
  const t = useText();
  const { config, stale } = useUI();
  const online = nodes.filter((n) => n.state === 'up');
  const offline = nodes.filter((n) => n.state === 'down');
  const unknown = nodes.length - online.length - offline.length;
  const peak = online.filter((n) => valid(n.cpu)).sort((a, b) => b.cpu! - a.cpu!)[0];
  const next = nodes.filter((n) => valid(n.days)).sort((a, b) => a.days! - b.days!)[0];
  const costs = billing(nodes, config);
  const state = stale || !nodes.length ? 'unknown' : offline.length ? 'down' : unknown ? 'unknown' : 'up';
  const heading = stale
    ? t('数据更新中断', 'Updates interrupted', '資料更新中斷')
    : !nodes.length
      ? t('暂无可见节点', 'No visible nodes', '暫無可見節點')
      : offline.length
        ? offline.length + t(' 台服务器离线', ' servers offline', ' 台伺服器離線')
        : unknown
          ? unknown + t(' 台服务器状态待确认', ' servers pending', ' 台伺服器狀態待確認')
          : t('所有服务器运行正常', 'All servers online', '所有伺服器運行正常');
  const [more, setMore] = useState(false);
  const overview = config.show_overview && nodes.length > 0;
  return (
    <section class="overview">
      <div class="line">
        <Cmd>
          {overview ? (
            <button
              class="status-toggle"
              aria-expanded={more}
              title={t('展开统计', 'Toggle statistics', '展開統計')}
              onClick={() => setMore(!more)}
            >
              status
            </button>
          ) : (
            'status'
          )}
        </Cmd>
        <Clock />
      </div>
      <div class={'monitor-stats' + (config.show_globe && nodes.length ? ' has-globe' : '')}>
        <h1 class="heading" data-state={state}>
          {heading}
        </h1>
        {!!nodes.length && !stale && (
          <div class="stats">
            <span>
              <b>
                {online.length}/{nodes.length}
              </b>{' '}
              {t('在线', 'online', '在線')}
            </span>
            <span>
              CPU <b>{pct(mean(online.map((n) => n.cpu)))}</b>
            </span>
            <span>
              {t('内存', 'RAM', '記憶體')} <b>{pct(mean(online.map((n) => n.ram)))}</b>
            </span>
          </div>
        )}
        {overview && <Bandwidth nodes={nodes} data={net} />}
        {config.show_globe && !!nodes.length && <Globe regions={nodes.map((n) => n.region)} />}
      </div>
      {overview && more && (
        <div class="summary-extra">
          {peak && (
            <span>
              CPU {t('最高', 'max')} <Link href={nodeURL(peak)}>{peak.info.name} ↗</Link> <b>{pct(peak.cpu)}</b>
            </span>
          )}
          {config.show_traffic && (
            <span>
              {t('本期流量', 'Cycle traffic')}{' '}
              <b>
                ↓ {bytes(sum(nodes.map((n) => n.live.net_total_down)))} ↑{' '}
                {bytes(sum(nodes.map((n) => n.live.net_total_up)))}
              </b>
            </span>
          )}
          {costs.length > 0 && (
            <span>
              {t('月均支出', 'Monthly', '月均支出')}{' '}
              <b>≈ {costs.map((c) => money(c.monthly, c.cur)).join(' + ')}</b>
            </span>
          )}
          {costs.length > 0 && next && (
            <span>
              {t('剩余价值', 'Remaining', '剩餘價值')}{' '}
              <b>≈ {costs.map((c) => money(c.remaining, c.cur)).join(' + ')}</b>
            </span>
          )}
          {next && (
            <span>
              {t('最近到期', 'Next expiry')}{' '}
              <Link href={nodeURL(next)}>
                {next.info.name} · <Expiry node={next} />
              </Link>
            </span>
          )}
        </div>
      )}
    </section>
  );
}

function PingBars({ node, history }: { node: NodeView; history?: MetricSet }) {
  const t = useText();
  if (!node.lines.length) return null;
  const start = history ? Date.parse(history.start) : 0;
  const end = history ? Date.parse(history.end) : 0;
  const count = 28;
  return (
    <Link
      href={nodeURL(node) + '#ping'}
      cls="ping-lines"
      title={t('近一小时探测详情', 'Last hour of probes', '近一小時探測詳情')}
    >
      {node.lines.map((line) => {
        return (
          <div class="ping-line" key={line.id}>
            <span class="probe-label">
              <span class="branch" aria-hidden="true">
                {line === node.lines.at(-1) ? '└─' : '├─'}
              </span>
              <span class="ellipsis" title={line.name}>
                {line.name}
              </span>
            </span>
            <ProbeStrip points={line.latency} losses={line.losses} start={start} end={end} count={count} />
            <span class="number">{latency(line.latest, t('超时', 'Timeout', '逾時'))}</span>
            <span class={(line.loss ?? 0) > 0 ? 'bad' : 'muted'} title={t('丢包率', 'Packet loss', '丟包率')}>
              {pct(line.loss)}
            </span>
          </div>
        );
      })}
    </Link>
  );
}

function Usage({ name, value }: { name: 'CPU' | 'RAM'; value?: number }) {
  return (
    <span class={'reading ' + name.toLowerCase()} title={name + ' ' + pct(value)}>
      <span class="unit-name">{name}</span>
      <span class="gauge" aria-hidden="true">
        <i style={{ width: (valid(value) ? Math.max(0, Math.min(value, 100)) : 0) + '%' }} />
      </span>
      <span>{valid(value) ? Math.round(value) + '%' : '—'}</span>
    </span>
  );
}

function Rate({ value, up = false }: { value?: number; up?: boolean }) {
  const full = speed(value);
  return (
    <span class="rate" title={full}>
      <span class="long-rate">{full}</span>
      <span class="short-rate">
        <span class={up ? 'up' : 'down'}>{up ? '↑' : '↓'}</span>{' '}
        {full.replace(' B/s', 'B').replace(/ ([KMGTPE])B\/s/, '$1')}
      </span>
    </span>
  );
}

function Expanded({ node, history }: { node: NodeView; history?: MetricSet }) {
  const t = useText();
  const { config } = useUI();
  return (
    <div class="node-extra" id={'readout-' + node.info.uuid}>
      {config.show_ping &&
        (node.lines.length ? (
          <PingBars node={node} history={history} />
        ) : (
          <span class="no-probes muted">{t('暂无探测线路', 'No probes', '暫無探測線路')}</span>
        ))}
      <dl class="account">
        {config.show_expiry && (
          <div>
            <dt>{t('到期', 'Expiry')}</dt>
            <dd class={valid(node.days) && node.days <= 30 ? 'warning' : ''}>
              {valid(node.days) ? (
                <>
                  <time dateTime={node.info.expired_at?.slice(0, 10)}>{node.info.expired_at?.slice(0, 10)}</time>
                  {node.days <= 0 && ' ' + t('已到期', 'Expired')}
                </>
              ) : (
                <Expiry node={node} />
              )}
            </dd>
          </div>
        )}
        {config.show_billing && (
          <div>
            <dt>{t('金额', 'Price', '金額')}</dt>
            <dd>
              <Price inline node={node} />
            </dd>
          </div>
        )}
        {config.show_traffic && (
          <div class="cycle">
            <dt>{t('流量', 'Traffic')}</dt>
            <dd>{capacity(node.usage, node.quota)}</dd>
          </div>
        )}
      </dl>
      <Link cls="detail-link" href={nodeURL(node)}>
        {t('详情', 'Details', '詳情')} ↗
      </Link>
    </div>
  );
}

function NodeLine({
  node: n,
  history,
  expanded,
  toggle
}: {
  node: NodeView;
  history?: MetricSet;
  expanded: boolean;
  toggle: () => void;
}) {
  const { config, lang, navigate } = useUI();
  const t = useText();
  const { live, info } = n;
  const seconds = live.uptime;
  const uptime =
    valid(seconds) && seconds >= 0
      ? seconds >= 86400
        ? Math.floor(seconds / 86400) + t(' 天', 'd')
        : seconds >= 3600
          ? Math.floor(seconds / 3600) + t(' 小时', 'h', ' 小時')
          : Math.floor(seconds / 60) + t(' 分', 'm')
      : '—';
  return (
    <li class="node-line" data-open={expanded}>
      <button
        type="button"
        class="node-trigger node-columns"
        aria-expanded={expanded}
        aria-controls={expanded ? 'readout-' + info.uuid : undefined}
        title={info.name}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            navigate(nodeURL(n));
          }
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Escape') {
            e.preventDefault();
            if ((e.key === 'ArrowRight') !== expanded) toggle();
          }
        }}
      >
        <span class="machine-name">
          <span class="caret" aria-hidden="true">
            <Icon name="right" />
          </span>
          <State node={n} />
          {n.region && (
            <span class="country" title={regionName(n.region, lang)}>
              {n.region}
            </span>
          )}
          <strong class="ellipsis">{info.name}</strong>
        </span>
        <Usage name="CPU" value={n.cpu} />
        <Usage name="RAM" value={n.ram} />
        <span class="disk-cell" title={capacity(live.disk, live.disk_total || info.disk_total)}>
          <span class="sr">DISK </span>
          {valid(n.disk) ? Math.round(n.disk) + '%' : '—'}
        </span>
        <Rate value={n.state === 'up' ? live.net_in : undefined} />
        <Rate up value={n.state === 'up' ? live.net_out : undefined} />
        {config.show_ping && (
          <span class="response" title={t('最低延迟', 'Lowest latency', '最低延遲')}>
            {valid(n.ping)
              ? ms(n.ping)
              : n.lines.some((line) => valid(line.latest) && line.latest < 0)
                ? t('超时', 'Timeout', '逾時')
                : '—'}
          </span>
        )}
        <span class="uptime">{uptime}</span>
      </button>
      <Link cls="compact-detail" href={nodeURL(n)} title={info.name + ' · ' + t('详情', 'Details', '詳情')}>
        <Icon name="right" />
      </Link>
      {expanded && <Expanded node={n} history={history} />}
    </li>
  );
}
export type Choices = {
  expanded?: string;
  query: string;
  group: string | null;
  region: string | null;
  sort: Field;
  status: string;
};
export const emptyChoices: Choices = { query: '', group: null, region: null, sort: '', status: '' };

export function Home({
  nodes,
  net,
  history,
  choices,
  setChoices
}: {
  nodes: NodeView[];
  net?: MetricSet;
  history?: MetricSet;
  choices: Choices;
  setChoices: (c: Choices) => void;
}) {
  const { config, lang } = useUI();
  const t = useText();
  const [panel, setPanel] = useState<'search' | 'group' | 'sort' | ''>('');
  const toolbar = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const groups = [...new Set(nodes.map((n) => n.group))];
  const regions = [...new Set(nodes.map((n) => n.region))].filter(Boolean);
  const { query, group, region, status, sort } = choices;
  const change = (patch: Partial<Choices>) => setChoices({ ...choices, ...patch });
  const sortLabels: Partial<Record<Field, string>> = {
    '': t('默认排序', 'Default', '預設排序'),
    name: t('名称', 'Name', '名稱'),
    cpu: 'CPU ↓',
    ram: 'RAM ↓',
    disk: 'DISK ↓',
    speed: t('网速 ↓', 'Speed ↓', '網速 ↓')
  };
  if (config.show_traffic) sortLabels.usage = t('流量 ↓', 'Traffic ↓');
  if (config.show_ping) sortLabels.ping = t('延迟 ↑', 'Latency ↑', '延遲 ↑');
  if (config.show_expiry) sortLabels.days = t('到期 ↑', 'Expiry ↑');
  if (config.show_billing) sortLabels.price = t('价格 ↑', 'Price ↑', '價格 ↑');
  const items = nodes.filter((n) => {
    if ((group !== null && n.group !== group) || (region && n.region !== region)) return false;
    if (
      status === 'quota'
        ? (n.traffic ?? 0) < 80
        : status === 'expiry'
          ? (n.days ?? Infinity) > 30
          : status && status !== n.state
    )
      return false;
    return [n.info.name, n.info.os, n.info.tags, n.group, n.region, regionName(n.region, lang)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  if (sort && sortLabels[sort])
    items.sort((a, b) => {
      if (sort === 'name') return a.info.name.localeCompare(b.info.name, lang);
      const x = numeric(a, sort),
        y = numeric(b, sort);
      if (!valid(x) || !valid(y)) return Number(!valid(x)) - Number(!valid(y));
      return ['ping', 'days', 'price'].includes(sort) ? x - y : y - x;
    });
  const filtered = !!(query || group !== null || region || status || sort);
  function clear() {
    setChoices(emptyChoices);
    setPanel('');
  }
  useEffect(() => {
    if (!panel) return;
    toolbar.current?.querySelector<HTMLElement>('#' + panel)?.focus();
    const dismiss = (e: Event) => {
      if (!toolbar.current?.contains(e.target as Node)) setPanel('');
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [panel]);
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return;
      const el = e.target as HTMLElement;
      if (el.closest('input,select,textarea,details,[contenteditable],#shell')) return;
      const command = e.key === '/' ? 'search' : e.key === 's' ? 'sort' : e.key === 'g' ? 'group' : '';
      if (command) {
        e.preventDefault();
        setPanel(command);
        return;
      }
      if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
      const all = Array.from(rows.current?.querySelectorAll<HTMLButtonElement>('.node-trigger') ?? []);
      if (!all.length) return;
      e.preventDefault();
      const index = all.indexOf(el as HTMLButtonElement);
      const next =
        index < 0
          ? e.key === 'ArrowUp'
            ? all.length - 1
            : 0
          : Math.max(0, Math.min(all.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)));
      all[next].focus();
    }
    document.addEventListener('keydown', shortcuts);
    return () => document.removeEventListener('keydown', shortcuts);
  }, []);
  return (
    <div id="home">
      <Summary nodes={nodes} net={net} />
      <section class="block watch">
        <div
          ref={toolbar}
          class="watch-tools"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setPanel('');
            }
          }}
        >
          <div class="line">
            <Cmd>
              nodes <span class="muted">--watch</span>
            </Cmd>
            <div class="watch-actions">
              <button
                title={t('搜索', 'Search', '搜尋')}
                aria-expanded={panel === 'search'}
                onClick={() => setPanel(panel === 'search' ? '' : 'search')}
              >
                <span>/ {t('搜索', 'Search', '搜尋')}</span>
                <Icon name="search" />
              </button>
              <button
                title={t('筛选与排序', 'Filter and sort', '篩選與排序')}
                aria-expanded={panel === 'sort'}
                onClick={() => setPanel(panel === 'sort' ? '' : 'sort')}
              >
                <span>s {t('排序', 'Sort')}</span>
                <Icon name="filter" />
              </button>
              <button
                class="group-toggle"
                aria-expanded={panel === 'group'}
                onClick={() => setPanel(panel === 'group' ? '' : 'group')}
              >
                g {t('分组', 'Group', '分組')}
              </button>
            </div>
          </div>
          {panel === 'search' && (
            <form
              class="search-line"
              onSubmit={(e) => {
                e.preventDefault();
                setPanel('');
                rows.current?.querySelector('button')?.focus();
              }}
            >
              <label for="search" class="prompt">
                /
              </label>
              <input
                type="search"
                id="search"
                autoComplete="off"
                aria-label={t('搜索节点', 'Search nodes', '搜尋節點')}
                placeholder={t('搜索节点、系统或地区', 'Search node, OS, or region', '搜尋節點、系統或地區')}
                value={query}
                onInput={(e) => change({ query: e.currentTarget.value })}
              />
              <button type="submit" title={t('完成', 'Done')}>
                ↵
              </button>
            </form>
          )}
          {(panel === 'sort' || panel === 'group') && (
            <div id="filter-panel">
              <label>
                {t('分组', 'Group', '分組')}
                <select
                  id="group"
                  value={group === null ? 'all' : 'g' + group}
                  onChange={(e) =>
                    change({ group: e.currentTarget.value === 'all' ? null : e.currentTarget.value.slice(1) })
                  }
                >
                  <option value="all">{t('全部', 'All')}</option>
                  {groups.map((g) => (
                    <option key={g} value={'g' + g}>
                      {g || t('未分组', 'Ungrouped', '未分組')} ({nodes.filter((n) => n.group === g).length})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                {t('地区', 'Region', '地區')}
                <select value={region ?? ''} onChange={(e) => change({ region: e.currentTarget.value || null })}>
                  <option value="">{t('全部', 'All')}</option>
                  {regions.map((key) => (
                    <option key={key} value={key}>
                      {regionName(key, lang)} ({nodes.filter((n) => n.region === key).length})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('状态', 'Status', '狀態')}
                <select value={status} onChange={(e) => change({ status: e.currentTarget.value })}>
                  <option value="">{t('全部', 'All')}</option>
                  <option value="up">{t('在线', 'Online', '在線')}</option>
                  <option value="down">{t('离线', 'Offline', '離線')}</option>
                  <option value="unknown">{t('未知', 'Unknown')}</option>
                  {config.show_traffic && <option value="quota">{t('流量', 'Quota')} ≥80%</option>}
                  {config.show_expiry && <option value="expiry">{t('到期 ≤30 天', 'Expiry ≤30d')}</option>}
                </select>
              </label>
              <label>
                {t('排序', 'Sort')}
                <select id="sort" value={sort} onChange={(e) => change({ sort: e.currentTarget.value as Field })}>
                  {Object.entries(sortLabels).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <button class="text-btn" onClick={() => setPanel('')}>
                {t('完成', 'Done')} ↵
              </button>
            </div>
          )}
          {filtered && (
            <div class="filter-note">
              <span>
                {items.length}/{nodes.length}　
                {[
                  query,
                  group === null ? '' : group || t('未分组', 'Ungrouped', '未分組'),
                  region && regionName(region, lang),
                  status &&
                    {
                      up: t('在线', 'Online', '在線'),
                      down: t('离线', 'Offline', '離線'),
                      unknown: t('未知', 'Unknown'),
                      quota: '≥80%',
                      expiry: '≤30d'
                    }[status],
                  sort && sortLabels[sort]
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <button class="text-btn" onClick={clear}>
                {t('清除筛选', 'Reset', '清除篩選')} ×
              </button>
            </div>
          )}
        </div>
        {!items.length ? (
          <Notice>
            {nodes.length
              ? t('没有符合条件的节点', 'No matching nodes', '沒有符合條件的節點')
              : t('暂无公开监控数据', 'No public nodes', '暫無公開監控資料')}
          </Notice>
        ) : (
          <div class={config.show_ping ? 'node-table' : 'node-table no-ping'}>
            <div class="column-names node-columns" aria-hidden="true">
              <span>{t('节点', 'Node', '節點')}</span>
              <span>CPU</span>
              <span>RAM</span>
              <span>DISK</span>
              <span>
                <i class="down">↓</i> {t('下行', 'Down')}
              </span>
              <span>
                <i class="up">↑</i> {t('上行', 'Up')}
              </span>
              {config.show_ping && <span>{t('延迟', 'Ping', '延遲')}</span>}
              <span>{t('运行', 'Uptime', '運行')}</span>
            </div>
            <ul ref={rows} class="node-rows">
              {items.map((node) => (
                <NodeLine
                  key={node.info.uuid}
                  node={node}
                  history={history}
                  expanded={choices.expanded === node.info.uuid}
                  toggle={() =>
                    change({ expanded: choices.expanded === node.info.uuid ? undefined : node.info.uuid })
                  }
                />
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
