import { useState, useEffect, useMemo } from 'preact/hooks';
import { Chart, type Curve } from './chart.tsx';
import { metrics, resourceKeys, pingKeys, pingStats } from './api.ts';
import { buckets, valid, bytes, speed, pct, ms, samples, type NodeView, type MetricSet } from './model.ts';
import { usePoll } from './poll.ts';
import {
  Cmd,
  State,
  Icon,
  Price,
  Expiry,
  Uptime,
  Notice,
  Link,
  ProbeStrip,
  regionName,
  date,
  capacity,
  latency,
  useText,
  useUI,
  nodeURL
} from './ui.tsx';

function Profile({ node: n }: { node: NodeView }) {
  const t = useText();
  const { config, lang } = useUI();
  const { info: i, live: l } = n;
  const [more, setMore] = useState(false);
  const groups = [
    [
      [t('系统', 'System', '系統'), i.os],
      [t('内核', 'Kernel', '核心'), i.kernel_version, true],
      [t('架构', 'Arch', '架構'), [i.arch, i.virtualization].filter(Boolean).join(' · '), true],
      ['CPU', [i.cpu_name, i.cpu_cores && '× ' + i.cpu_cores].filter(Boolean).join(' ')]
    ],
    [
      [t('内存', 'RAM', '記憶體'), capacity(l.ram, l.ram_total || i.mem_total)],
      [t('硬盘', 'Disk', '硬碟'), capacity(l.disk, l.disk_total || i.disk_total)],
      ['Swap', l.swap_total === 0 ? '—' : capacity(l.swap, l.swap_total || i.swap_total), true],
      [
        t('负载', 'Load', '負載'),
        <span title={t('1 / 5 / 15 分钟', '1 / 5 / 15 min', '1 / 5 / 15 分鐘')}>
          {[l.load, l.load5, l.load15].map((x) => (valid(x) ? x.toFixed(2) : '—')).join(' · ')}
        </span>,
        true
      ]
    ],
    [
      [t('运行', 'Uptime', '運行'), <Uptime node={n} />],
      [t('上报', 'Report', '上報'), l.time && date(Date.parse(l.time), 'short'), true],
      config.show_expiry && [
        t('到期', 'Expiry'),
        <>
          {valid(n.days) && i.expired_at && (
            <span class={n.days <= 30 ? 'warning' : ''}>{i.expired_at.slice(0, 10)}</span>
          )}{' '}
          <Expiry node={n} />
        </>
      ],
      config.show_billing && [t('金额', 'Price', '金額'), valid(n.price) ? <Price node={n} /> : '—']
    ]
  ] as const;
  return (
    <section class="overview profile">
      <div class="line">
        <Cmd>neofetch</Cmd>
        <Link cls="back row" href="/">
          <Icon name="back" />
          {t('返回首页', 'Back', '返回首頁')}
        </Link>
      </div>
      <div class="identity">
        {n.region && (
          <span class="country" title={regionName(n.region, lang)}>
            {n.region}
          </span>
        )}
        <h1>{i.name}</h1>
        <State node={n} />
        <button
          class="profile-toggle"
          aria-expanded={more}
          aria-controls="system-facts"
          onClick={() => setMore(!more)}
        >
          {more ? t('收起', 'Less') : t('更多', 'More')} {more ? '−' : '+'}
        </button>
      </div>
      <div id="system-facts" class={'facts' + (more ? ' show-all' : '')}>
        {groups.map((group, j) => (
          <dl key={j}>
            {group.map((entry) => {
              if (!entry) return null;
              const [label, value, extra] = entry;
              return (
                <div key={label} class={extra ? 'extra-fact' : ''}>
                  <dt>{label}</dt>
                  <dd>{value == null || value === '' ? '—' : value}</dd>
                </div>
              );
            })}
          </dl>
        ))}
      </div>
    </section>
  );
}

const count = (v: number) => String(Math.round(v));
const reportSlots = 60;
const narrow = matchMedia('(max-width: 650px)');
function useBarCount() {
  const [compact, setCompact] = useState(narrow.matches);
  useEffect(() => {
    const update = () => setCompact(narrow.matches);
    narrow.addEventListener('change', update);
    return () => narrow.removeEventListener('change', update);
  }, []);
  return compact ? 24 : 60;
}

function Resources({
  node: n,
  data,
  duration,
  active,
  choose,
  slots
}: {
  node: NodeView;
  data?: MetricSet;
  duration: string;
  active: number;
  choose: (value: number) => void;
  slots: number;
}) {
  const t = useText();
  const { lang } = useUI();
  const { live: l } = n;
  const start = data ? Date.parse(data.start) : NaN,
    end = data ? Date.parse(data.end) : NaN;
  const current = {
    'cpu.usage': n.cpu,
    'memory.used': l.ram,
    'swap.used': l.swap_total === 0 ? undefined : l.swap,
    'net.in.rate': l.net_in,
    'net.out.rate': l.net_out,
    'disk.used': l.disk,
    'connections.tcp':
      valid(l.connections) && valid(l.connections_udp)
        ? Math.max(0, l.connections - l.connections_udp)
        : undefined,
    'connections.udp': l.connections_udp,
    'process.count': l.process
  };
  const { rows, reports } = useMemo(() => {
    function series(key: keyof typeof current, name: string, color: string) {
      const points = samples(data?.series.find((s) => s.metric_key === key));
      const values = points.map(([, v]) => v).filter(valid);
      const peak = values.length ? Math.max(...values) : undefined;
      const bars = buckets(points, start, end, slots);
      const scale = Math.max(0, ...bars.filter(valid));
      return { key, curve: { name, color, points } satisfies Curve, peak, bars, scale };
    }
    const memory = t('内存', 'RAM', '記憶體'),
      disk = t('硬盘', 'Disk', '硬碟'),
      process = t('进程', 'Processes', '行程');
    const cpu = series('cpu.usage', 'CPU', 'green');
    const rows = [
      { title: t('CPU 使用率', 'CPU usage'), format: pct, series: [cpu], percent: true },
      {
        title: memory + ' / Swap',
        format: bytes,
        series: [series('memory.used', memory, 'gold'), series('swap.used', 'Swap', 'accent')]
      },
      {
        title: t('网络速率', 'Bandwidth', '網路速率'),
        format: speed,
        series: [
          series('net.in.rate', t('下行', 'Down'), 'blue'),
          series('net.out.rate', t('上行', 'Up'), 'accent')
        ]
      },
      { title: disk, format: bytes, series: [series('disk.used', disk, 'blue')] },
      {
        title: t('连接数', 'Connections', '連線數'),
        format: count,
        series: [series('connections.tcp', 'TCP', 'green'), series('connections.udp', 'UDP', 'gold')]
      },
      { title: process, format: count, series: [series('process.count', process, 'violet')] }
    ];
    return { rows, reports: buckets(cpu.curve.points, start, end, reportSlots) };
  }, [data, lang, slots]);
  const selected = rows[active];
  return (
    <>
      <div class="resource-table">
        <div class="metric-line labels muted" aria-hidden="true">
          <span>{t('指标', 'Metric', '指標')}</span>
          <span>{t('实时', 'Live', '即時')}</span>
          <span>
            {duration} {t('趋势', 'trend', '趨勢')}
          </span>
          <span>{t('峰值', 'Peak')}</span>
        </div>
        {rows.map(({ title, series, format }, i) => {
          const label = series.map((s) => s.curve.name).join(' / ');
          const values = (peak: boolean) =>
            series.map((s) => {
              const v = peak ? s.peak : current[s.key];
              return <span key={s.curve.name}>{valid(v) ? format(v) : '—'}</span>;
            });
          return (
            <button
              class="metric-line metric-row"
              key={series[0].key}
              title={title + ' · ' + t('点击切换曲线', 'Click to toggle chart', '點擊切換曲線')}
              aria-expanded={active === i}
              aria-controls={active === i ? 'resource-chart' : undefined}
              onClick={() => choose(active === i ? -1 : i)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                e.preventDefault();
                const next = (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
                e.currentTarget.parentElement?.querySelectorAll('button')[next].focus();
                choose(next);
              }}
            >
              <span class="metric-name">
                <Icon name="right" />
                {label}
              </span>
              <span class="metric-values">
                <span class="sr">{t('实时', 'Live', '即時')}</span>
                {values(false)}
              </span>
              <span class="sparks" aria-hidden="true">
                {series.map(({ curve, bars, scale }) => (
                  <span class="spark" key={curve.name} style={{ color: `var(--${curve.color})` }}>
                    {bars.map((value, k) => (
                      <i
                        key={k}
                        style={{
                          height: (valid(value) && scale ? Math.max(10, (100 * value) / scale) : 10) + '%',
                          background: value === null ? 'var(--track)' : 'currentColor'
                        }}
                        title={
                          date(start + ((end - start) * k) / slots, 'short') +
                          ' · ' +
                          curve.name +
                          ' ' +
                          (valid(value) ? format(value) : '—')
                        }
                      />
                    ))}
                  </span>
                ))}
              </span>
              <span class="metric-values peak">
                <span class="sr">{t('峰值', 'Peak')}</span>
                {values(true)}
              </span>
            </button>
          );
        })}
      </div>
      {selected && (
        <div id="resource-chart">
          <Chart
            key={active}
            pending={!data}
            start={start}
            end={end}
            title={selected.title}
            percent={selected.percent}
            curves={selected.series.map((s) => s.curve)}
            format={selected.format}
          />
        </div>
      )}
      <div class="coverage muted">
        <span>
          {t('上报记录', 'Reports', '上報紀錄')} {data ? reports.filter(valid).length : '—'}/{reportSlots}
        </span>
        <span class="strip">
          {reports.map((v, k) => (
            <i
              key={k}
              style={{ background: v === null ? 'var(--track)' : 'var(--green)' }}
              title={date(start + ((end - start) * k) / reportSlots, 'short') + ' · CPU ' + pct(v)}
            />
          ))}
        </span>
        <span>{t('灰色表示没有样本', 'Gray = no samples', '灰色表示沒有樣本')}</span>
      </div>
    </>
  );
}

export default function Detail({ node: n, hash }: { node: NodeView; hash: string }) {
  const t = useText();
  const { config, refresh, navigate } = useUI();
  const [hours, setHours] = useState(24);
  const slots = useBarCount();
  const [active, setActive] = useState(0);
  const [clip, setClip] = useState(false);
  const [disabled, setDisabled] = useState<string[]>([]);
  const { live: l, info: i } = n;
  const key = i.uuid + '@' + hours;
  const showPing = hash === '#ping' && config.show_ping;
  const data = usePoll(showPing ? '' : key, 60000, refresh, (s) => metrics(s, [i.uuid], resourceKeys, hours, 240));
  const ping = usePoll(showPing ? key : '', 60000, refresh, (s) => metrics(s, [i.uuid], pingKeys, hours, 240));
  const stats = usePoll(showPing ? key : '', 60000, refresh, (s) => pingStats(s, i.uuid, hours));
  const colors = ['green', 'blue', 'accent', 'gold', 'violet', 'bad'];
  const lines = n.lines.map(({ id, name }, j) => {
    const stat = stats.data?.find((s) => String(s.task_id) === id);
    const find = (key: string) =>
      samples(ping.data?.series.find((s) => s.tags?.task_id === id && s.metric_key === key));
    return {
      id,
      name,
      color: colors[j % colors.length],
      stat,
      points: find('ping.latency_ms'),
      loss: find('ping.loss').map(([ts, v]): [number, number | null] => [ts, v === null ? null : v * 100])
    };
  });
  const selected = lines.filter((line) => !disabled.includes(line.id));
  const duration = (h: number) => (h === 168 ? t('7 天', '7 days') : h + t(' 小时', 'h', ' 小時'));
  const empty = t('暂无网络探测任务', 'No public probes', '暫無網路探測任務');
  const failure = t('读取失败，稍后重试', 'Request failed. Retrying…', '讀取失敗，稍後重試');
  const loading = t('正在读取历史记录…', 'Loading history…', '正在讀取歷史紀錄…');
  const query = showPing ? ping : data;
  const trafficModes: Record<string, string> = {
    up: t('上行', 'Upload'),
    down: t('下行', 'Download'),
    sum: t('双向', 'Sum', '雙向'),
    max: t('取较大值', 'Maximum', '取較大值'),
    min: t('取较小值', 'Minimum', '取較小值')
  };
  const pingStart = Date.parse(ping.data?.start ?? ''),
    pingEnd = Date.parse(ping.data?.end ?? '');
  return (
    <div id="detail" class="km-page-instance">
      <Profile node={n} />
      <section id="charts" class="block">
        <div class="range-line">
          <Cmd>
            {showPing ? 'ping' : 'resources'} <span class="muted">--watch</span>
          </Cmd>
          {config.show_ping && (
            <div class="view-options">
              <button aria-pressed={!showPing} onClick={() => navigate(nodeURL(n) + '#resources', true)}>
                {t('资源', 'Resources', '資源')}
              </button>
              <button aria-pressed={showPing} onClick={() => navigate(nodeURL(n) + '#ping', true)}>
                {t('网络延迟', 'Network latency', '網路延遲')}
              </button>
            </div>
          )}
          <div class="time-options">
            {[1, 6, 24, 168].map((v) => (
              <button key={v} aria-pressed={hours === v} onClick={() => setHours(v)}>
                {duration(v)}
              </button>
            ))}
          </div>
        </div>
        {(query.error || (showPing && stats.error)) && <Notice>{failure}</Notice>}
        {!showPing ? (
          <Resources
            slots={slots}
            node={n}
            data={data.data}
            duration={duration(hours)}
            active={active}
            choose={setActive}
          />
        ) : !lines.length ? (
          !ping.error && <Notice>{ping.data ? empty : loading}</Notice>
        ) : (
          <>
            <div class="providers">
              <div class="provider-line labels muted">
                <span>{t('线路', 'Route', '線路')}</span>
                <label title={t('削峰', 'Clip spikes') + ' P95'}>
                  <input
                    aria-label={t('削峰', 'Clip spikes') + ' P95'}
                    type="checkbox"
                    checked={clip}
                    onChange={() => setClip(!clip)}
                  />
                  <span>{t('削峰', 'Clip spikes')}</span> P95
                </label>
                <span>{t('延迟', 'Latency', '延遲')}</span>
                <span>{t('丢包', 'Loss', '丟包')}</span>
              </div>
              {lines.map((line) => {
                const enabled = !disabled.includes(line.id);
                return (
                  <button
                    class="provider-line"
                    key={line.id}
                    aria-pressed={enabled}
                    onClick={() =>
                      setDisabled(enabled ? [...disabled, line.id] : disabled.filter((id) => id !== line.id))
                    }
                  >
                    <span class="probe-label">
                      <b aria-hidden="true" style={{ color: `var(--${line.color})` }}>
                        {enabled ? '[x]' : '[ ]'}
                      </b>
                      <span class="ellipsis" title={line.name}>
                        {line.name}
                      </span>
                    </span>
                    <ProbeStrip
                      points={line.points}
                      losses={line.loss}
                      start={pingStart}
                      end={pingEnd}
                      count={slots}
                    />
                    <span>{latency(line.stat?.latest, t('超时', 'Timeout', '逾時'))}</span>
                    <span class={(line.stat?.loss ?? 0) > 0 ? 'bad' : 'muted'}>{pct(line.stat?.loss)}</span>
                  </button>
                );
              })}
            </div>
            {!selected.length ? (
              <Notice>{t('选择要显示的线路', 'Select a route', '選擇要顯示的線路')}</Notice>
            ) : (
              <div class="network-plots" key="ping">
                <Chart
                  ping
                  pending={!ping.data}
                  clip={clip}
                  start={pingStart}
                  end={pingEnd}
                  curves={selected}
                  title={t('延迟', 'Latency', '延遲') + ' · ' + duration(hours)}
                  format={ms}
                />
                <Chart
                  percent
                  pending={!ping.data}
                  start={pingStart}
                  end={pingEnd}
                  curves={selected.map((s) => ({ ...s, points: s.loss }))}
                  title={t('丢包率', 'Packet loss', '丟包率')}
                  format={pct}
                />
              </div>
            )}
          </>
        )}
      </section>
      {config.show_traffic && (
        <section class="block traffic-section">
          <div class="line">
            <Cmd>traffic</Cmd>
            <b>{n.quota === 0 ? t('不限', 'Unlimited') : pct(n.traffic)}</b>
          </div>
          {!!n.quota && (
            <div class="traffic gauge">
              <i style={{ width: Math.min(n.traffic ?? 0, 100) + '%' }} />
            </div>
          )}
          <div class="line traffic-info">
            <span>
              {t('本期', 'Cycle')} · {trafficModes[i.traffic_limit_type ?? 'sum']} ·{' '}
              {n.quota === 0 ? bytes(n.usage) : capacity(n.usage, n.quota)}
            </span>
            <div class="row">
              <span>
                <b class="up">↑</b> {bytes(l.net_total_up)}
              </span>
              <span>
                <b class="down">↓</b> {bytes(l.net_total_down)}
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
