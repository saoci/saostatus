import { render } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { site, machines, statuses, pingTasks, metrics, pingKeys } from './api.ts';
import { defaults, nodesFor, type Locale } from './model.ts';
import { useClock, usePoll } from './poll.ts';
import { Context, Icon, Notice, Link, getPref, savePref, useText, useUI, date } from './ui.tsx';
import { Home, emptyChoices } from './home.tsx';
import Detail from './detail.tsx';
import { Shell } from './shell.tsx';
import './style.css';
import './dashboard.css';
import './terminal.css';
import './detail.css';

const system = matchMedia('(prefers-color-scheme: dark)');
const initialTitle = document.title;
const route = () => location.pathname + location.hash;
const isHome = (path: string) => path === '/' || path === '/index.html' || path.startsWith('/#');
// The list and deep links each have their own scroll target.
window.history.scrollRestoration = 'manual';
function usePreference(key: string, fallback: string, options: string[]) {
  const [value, set] = useState(() => getPref(key));
  return [
    value && options.includes(value) ? value : fallback,
    (v: string) => {
      savePref(key, v);
      set(v);
    }
  ] as const;
}
function Countdown({ due, busy }: { due?: number; busy?: boolean }) {
  const t = useText();
  useClock();
  return (
    <span class="row">
      <Icon name="clock" />
      {__DEMO__ && t('示例数据 · ', 'Demo · ', '範例資料 · ')}
      {busy || !due
        ? t('正在刷新', 'Refreshing')
        : Math.max(0, Math.ceil((due - Date.now()) / 1000)) + t(' 秒后刷新', 's to refresh', ' 秒後刷新')}
    </span>
  );
}

function Header({
  name,
  mode,
  setMode,
  busy,
  reload,
  language,
  palette
}: {
  name: string;
  mode: string;
  setMode: (v: string) => void;
  busy: boolean;
  reload: () => void;
  language: (v: string) => void;
  palette: (v: string) => void;
}) {
  const { config, dark, lang } = useUI();
  const t = useText();
  const popup = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismiss = (e: Event) => {
      if (popup.current && !popup.current.contains(e.target as Node)) popup.current.open = false;
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);
  return (
    <header class="km-navbar">
      <div class="row lights" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <Link href="/" cls="title ellipsis">
        <span class="glyph">&gt;_ </span>
        {name} — {isHome(route()) ? 'monitor' : 'details'}
      </Link>
      <div class="row actions">
        <button
          class="icon-btn"
          title={t('切换明暗', 'Light / dark', '切換明暗')}
          onClick={() => setMode(dark ? 'light' : 'dark')}
        >
          <Icon name={dark ? 'moon' : 'sun'} />
        </button>
        <button
          class={'icon-btn ' + (busy ? 'busy' : '')}
          id="refresh"
          title={t('刷新', 'Refresh')}
          disabled={busy}
          onClick={reload}
        >
          <Icon name="refresh" />
        </button>
        <details
          class="preferences"
          ref={popup}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.open = false;
          }}
        >
          <summary class="icon-btn" title={t('显示设置', 'Preferences', '顯示設定')}>
            <Icon name="settings" />
          </summary>
          <div class="menu">
            <label>
              {t('语言', 'Language', '語言')}
              <select value={lang} onChange={(e) => language(e.currentTarget.value)}>
                <option value="zh-CN">简体中文</option>
                <option value="zh-TW">繁體中文</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              {t('外观', 'Mode', '外觀')}
              <select value={mode} onChange={(e) => setMode(e.currentTarget.value)}>
                <option value="system">{t('跟随系统', 'System', '跟隨系統')}</option>
                <option value="light">{t('浅色', 'Light', '淺色')}</option>
                <option value="dark">{t('深色', 'Dark')}</option>
              </select>
            </label>
            <label>
              {t('配色', 'Palette')}
              <select value={config.palette} onChange={(e) => palette(e.currentTarget.value)}>
                <option value="paper">{t('纸张', 'Paper', '紙張')}</option>
                <option value="green">{t('复古绿', 'Green', '復古綠')}</option>
                <option value="amber">{t('琥珀', 'Amber')}</option>
              </select>
            </label>
            {config.show_admin && (
              <a class="row" href="/admin">
                <Icon name="admin" />
                {t('管理后台', 'Admin', '管理後台')} ↗
              </a>
            )}
          </div>
        </details>
      </div>
    </header>
  );
}

function Wallpaper({ src, opacity }: { src: string; opacity: number }) {
  const [ready, setReady] = useState(false);
  return (
    <img
      class="wallpaper"
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      decoding="async"
      draggable={false}
      hidden={!ready}
      style={{ opacity: opacity / 100 }}
      onLoad={() => setReady(true)}
      onError={() => setReady(false)}
      src={src}
    />
  );
}

function App() {
  const [page, setPage] = useState(() => ({ path: route(), keepScroll: false }));
  const { path } = page;
  const [choices, setChoices] = useState(emptyChoices);
  const [refresh, setRefresh] = useState(0);
  const [prefersDark, setDark] = useState(system.matches);
  const settings = usePoll('site', 300000, refresh, site);
  const raw = settings.data?.config ?? defaults;
  const [mode, setMode] = usePreference('appearance', raw.appearance, ['light', 'dark', 'system']);
  const [lang, language] = usePreference('sao.language', raw.language, ['zh-CN', 'zh-TW', 'en']);
  const [palette, choosePalette] = usePreference('sao.palette', raw.palette, ['paper', 'green', 'amber']);
  const config = { ...raw, palette: palette as typeof raw.palette };
  const dark = mode === 'dark' || (mode === 'system' && prefersDark);
  const onHome = isHome(path);
  const list = usePoll('machines', 60000, refresh, machines);
  const live = usePoll('live', config.refresh * 1000, refresh, statuses);
  const tasks = usePoll(settings.data && config.show_ping ? 'tasks' : '', 120000, refresh, pingTasks);
  const ids = (list.data ?? [])
    .filter((n) => !config.nodes.length || config.nodes.includes(n.uuid))
    .map((n) => n.uuid);
  const key = settings.data && ids.length ? JSON.stringify(ids) : '';
  const history = usePoll(
    config.show_ping ? key : '',
    60000,
    refresh,
    (s) => metrics(s, ids, pingKeys, 1, 60),
    !onHome
  );
  const net = usePoll(
    config.show_overview ? key : '',
    30000,
    refresh,
    (s) => metrics(s, ids, ['net.in.rate', 'net.out.rate'], 1 / 6, 60),
    !onHome
  );
  const privateSite = [settings, list, live].some((r) => r.error === 'private');
  const stale = !!live.error || !!list.error;
  const nodes = nodesFor(
    list.data ?? [],
    stale ? {} : (live.data ?? {}),
    tasks.data ?? [],
    (onHome && history.data?.series) || [],
    config
  );
  const current = nodes.find((n) => '/instance/' + encodeURIComponent(n.info.uuid) === location.pathname);
  const fatal = privateSite || (!!settings.error && !settings.data) || (!!list.error && !list.data);
  const ready = !!settings.data && !!list.data && (!!live.data || !!live.error);
  const name =
    config.title || settings.data?.title || (initialTitle === 'Komari Monitor' ? 'SaoStatus' : initialTitle);
  const reload = () => setRefresh((n) => n + 1);
  const busy = !!live.busy || !!list.busy || !!settings.busy;
  const homeY = useRef(0);
  function changePage(keepScroll = false) {
    if (onHome) homeY.current = window.scrollY;
    setPage({ path: route(), keepScroll });
  }
  function navigate(url: string, replace = false) {
    if (route() !== url) {
      if (replace) window.history.replaceState({}, '', url);
      else window.history.pushState({}, '', url);
    }
    changePage(replace);
  }
  useLayoutEffect(() => {
    const go = () => changePage();
    window.addEventListener('popstate', go);
    return () => window.removeEventListener('popstate', go);
  }, [onHome]);
  useEffect(() => {
    const theme = () => setDark(system.matches);
    system.addEventListener('change', theme);
    return () => system.removeEventListener('change', theme);
  }, []);
  // Use the new CSS palette before ECharts reads computed colors in its effect.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.palette = config.palette;
    document.documentElement.lang = lang;
    document.title = current ? current.info.name + ' · ' + name : name + ' — monitor';
  }, [name, current?.info.name, dark, lang, config.palette]);
  useLayoutEffect(() => {
    if (!ready || page.keepScroll) return;
    const charts = /#(ping|resources)$/.test(path) && document.getElementById('charts');
    if (charts) charts.scrollIntoView({ block: 'start', behavior: 'instant' });
    else window.scrollTo({ top: onHome ? homeY.current : 0, behavior: 'instant' });
  }, [page, ready]);
  const t = (cn: string, en: string, tw = cn) => (lang === 'en' ? en : lang === 'zh-TW' ? tw : cn);
  const loading = <Notice>{t('正在读取监控数据…', 'Reading monitoring data…', '正在讀取監控資料…')}</Notice>;
  return (
    <Context.Provider value={{ config, dark, lang: lang as Locale, stale, navigate, refresh }}>
      {config.background_image && config.background_opacity > 0 && (
        <Wallpaper
          key={config.background_image}
          src={config.background_image}
          opacity={config.background_opacity}
        />
      )}
      {config.ascii && (
        <div class="ascii" aria-hidden="true">
          {'01   +    $   ~   .    #    /    $    *   |    >_    .   '.repeat(80)}
        </div>
      )}
      <div
        class="terminal km-layout"
        data-page={onHome ? 'nodes' : 'detail'}
        style={{ '--terminal-fill': config.terminal_opacity + '%' }}
      >
        <Header
          name={name}
          mode={mode}
          setMode={setMode}
          busy={busy}
          reload={reload}
          language={language}
          palette={choosePalette}
        />
        <main class="km-main">
          {fatal ? (
            <Notice>
              <p>
                {privateSite
                  ? t('此站点需要登录', 'Sign-in required', '此站點需要登入')
                  : t('暂时无法读取站点配置或节点', 'Unable to load site or nodes', '暫時無法讀取站點或節點')}
              </p>
              {privateSite ? (
                <a href="/admin" class="text-btn">
                  {t('登录', 'Sign in', '登入')}
                </a>
              ) : (
                <button class="text-btn" onClick={reload}>
                  {t('重试', 'Retry', '重試')}
                </button>
              )}
            </Notice>
          ) : !ready ? (
            loading
          ) : (
            <>
              {(stale || settings.error) && (
                <div class="warn-line" role="status">
                  {t(
                    '更新中断，当前状态待确认',
                    'Update interrupted. Status unconfirmed.',
                    '更新中斷，狀態待確認'
                  )}{' '}
                  {live.updated && date(live.updated)}
                </div>
              )}
              {onHome ? (
                <Home
                  nodes={nodes}
                  net={net.data}
                  history={history.data}
                  choices={choices}
                  setChoices={setChoices}
                />
              ) : current ? (
                <Detail key={current.info.uuid} node={current} hash={location.hash} />
              ) : (
                <Notice>
                  {t('未找到节点', 'Node unavailable', '未找到節點')}{' '}
                  <Link cls="text-btn" href="/">
                    {t('返回首页', 'Home', '返回首頁')}
                  </Link>
                </Notice>
              )}
              {config.show_shell && (
                <Shell key={path} nodes={nodes} current={current} reload={reload} setTheme={setMode} />
              )}
            </>
          )}
        </main>
        <footer class="km-footer">
          <span>
            Powered by{' '}
            <a href="https://www.komari.wiki/" rel="noopener" target="_blank">
              Komari Monitor
            </a>
            .
          </span>
          {config.footer && <span>{config.footer}</span>}
          <Countdown busy={busy} due={live.due} />
        </footer>
      </div>
    </Context.Provider>
  );
}
render(<App />, document.getElementById('app')!);
