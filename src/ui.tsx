import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { icons } from './icons.ts';
import {
  defaults,
  valid,
  bytes,
  money,
  ms,
  pct,
  buckets,
  type Sample,
  type NodeView,
  type Locale
} from './model.ts';
import { useClock } from './poll.ts';

export const Context = createContext({
  config: defaults,
  lang: 'zh-CN' as Locale,
  dark: false,
  stale: false,
  navigate: (_url: string, _replace = false) => {},
  refresh: 0
});
export const useUI = () => useContext(Context);
export function useText() {
  const { lang } = useUI();
  return (zh: string, en: string, tw = zh) => (lang === 'en' ? en : lang === 'zh-TW' ? tw : zh);
}
export const getPref = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
export const savePref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* session only */
  }
};
export const nodeURL = (node: NodeView) => '/instance/' + encodeURIComponent(node.info.uuid);
export const pad = (n: number) => String(n).padStart(2, '0');
export function date(ts: number, part: 'date' | 'time' | 'both' | 'short' = 'both') {
  if (!valid(ts)) return '—';
  const d = new Date(ts);
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return part === 'date'
    ? day
    : part === 'time'
      ? clock
      : part === 'short'
        ? day.slice(5) + ' ' + clock
        : day + ' ' + clock + ':' + pad(d.getSeconds());
}
export function Clock() {
  const value = date(useClock());
  return (
    <time id="clock" class="row">
      <Icon name="clock" />
      <span>
        <span class="calendar">{value.slice(0, 11)}</span>
        {value.slice(11)}
      </span>
    </time>
  );
}

const glyphs = {
  ...icons,
  settings:
    '<path d="M3 6h6m4 0h8M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  admin: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"/>',
  server:
    '<rect x="2" y="4" width="20" height="7" rx="2"/><rect x="2" y="13" width="20" height="7" rx="2"/><path d="M6 7.5h.5M6 16.5h.5"/>'
};
export function Icon({ name, cls = '' }: { name: keyof typeof glyphs; cls?: string }) {
  // Only the constant local path definitions above may be rendered as markup.
  return (
    <svg
      class={'icon ' + cls}
      aria-hidden="true"
      viewBox="0 0 24 24"
      dangerouslySetInnerHTML={{ __html: glyphs[name] }}
    />
  );
}
export function Cmd({ children }: { children: ComponentChildren }) {
  return (
    <h2>
      <span class="prompt">~ $</span> {children}
    </h2>
  );
}
export function Link({
  href,
  cls,
  children,
  title
}: {
  href: string;
  cls?: string;
  children: ComponentChildren;
  title?: string;
}) {
  const { navigate } = useUI();
  return (
    <a
      href={href}
      class={cls}
      title={title}
      onClick={(e) => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(href);
      }}
    >
      {children}
    </a>
  );
}

const regions = new Map<string, Intl.DisplayNames>();
export function regionName(key: string, locale: Locale) {
  if (!/^[A-Z]{2}$/.test(key)) return key;
  if (!regions.has(locale)) regions.set(locale, new Intl.DisplayNames([locale], { type: 'region' }));
  return regions.get(locale)!.of(key) ?? key;
}
export function State({ node }: { node: NodeView }) {
  const { stale } = useUI();
  const t = useText();
  const state = stale ? 'unknown' : node.state;
  const label =
    state === 'up'
      ? t('在线', 'Online', '在線')
      : state === 'down'
        ? t('离线', 'Offline', '離線')
        : t('未知', 'Unknown');
  return (
    <span class="state" data-state={state} title={label}>
      {label}
    </span>
  );
}

export function Uptime({ node }: { node: NodeView }) {
  const t = useText();
  const seconds = node.live.uptime;
  if (!valid(seconds) || seconds < 0) return <>—</>;
  const days = Math.floor(seconds / 86400);
  return (
    <span class="runtime">
      {days > 0 && (
        <>
          {days}
          {t(' 天', 'd')}{' '}
        </>
      )}
      {pad(Math.floor(seconds / 3600) % 24)}:{pad(Math.floor(seconds / 60) % 60)}
    </span>
  );
}
export function Expiry({ node }: { node: NodeView }) {
  const t = useText();
  const { config } = useUI();
  if (!config.show_expiry) return null;
  const days = node.days;
  return (
    <span
      class={valid(days) && days <= 30 ? 'warning' : 'muted'}
      title={valid(days) ? node.info.expired_at?.slice(0, 10) : ''}
    >
      {!valid(days)
        ? t('长期', 'No expiry', '長期')
        : days <= 0
          ? t('已到期', 'Expired')
          : days + t(' 天后到期', 'd left', ' 天後到期')}
    </span>
  );
}
export function Price({ node, inline = false }: { node: NodeView; inline?: boolean }) {
  const t = useText();
  const { config } = useUI();
  const {
    price,
    days,
    info: { billing_cycle: cycle },
    currency
  } = node;
  if (!config.show_billing) return null;
  if (!valid(price)) return inline ? <>—</> : null;
  if (price < 0) return <span>{t('免费', 'Free', '免費')}</span>;
  const period =
    cycle === 365
      ? t('年付', 'year', '年付')
      : cycle === 30
        ? t('月付', 'month')
        : cycle === 90
          ? t('季付', 'quarter')
          : cycle === 180
            ? t('半年付', '6 months')
            : cycle && cycle > 0
              ? cycle + t(' 天', 'd')
              : '';
  const label = money(price, currency) + (period ? ' / ' + period : '');
  if (inline) return <>{label}</>;
  return (
    <div class="price line">
      <span>{label}</span>
      {valid(days) && !!cycle && cycle > 0 && (
        <span>
          {t('剩余', 'Left', '剩餘')} {money((price * Math.max(days, 0)) / cycle, currency)}
        </span>
      )}
    </div>
  );
}

export const capacity = (used?: number, total?: number) =>
  bytes(used) + ' / ' + (total === 0 ? '∞' : bytes(total));
export const latency = (v: number | undefined, timeout: string) => (valid(v) && v < 0 ? timeout : ms(v));
export function ProbeStrip({
  points,
  losses,
  start,
  end,
  count
}: {
  points: Sample[];
  losses: Sample[];
  start: number;
  end: number;
  count: number;
}) {
  const lat = buckets(points, start, end, count);
  const loss = buckets(losses, start, end, count, true);
  return (
    <span class="strip" aria-hidden="true">
      {lat.map((v, i) => {
        const drop = loss[i];
        const color =
          drop === 100
            ? 'bad'
            : v === null
              ? 'track'
              : v >= 250
                ? 'bad'
                : v >= 100 || (drop ?? 0) > 0
                  ? 'gold'
                  : 'green';
        const tip =
          end > start
            ? date(start + ((end - start) * i) / count, end - start > 3600000 ? 'short' : 'time') +
              ' · ' +
              ms(v) +
              ' · ' +
              pct(drop)
            : '—';
        return <i key={i} style={{ background: `var(--${color})` }} title={tip} />;
      })}
    </span>
  );
}
export function Notice({ children }: { children: ComponentChildren }) {
  return (
    <div class="notice" role="status">
      {children}
    </div>
  );
}
