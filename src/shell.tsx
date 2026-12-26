import { useRef, useState } from 'preact/hooks';
import { pct, type NodeView } from './model.ts';
import { Icon, latency, nodeURL, useText, useUI } from './ui.tsx';

export function Shell({
  nodes,
  current,
  reload,
  setTheme
}: {
  nodes: NodeView[];
  current?: NodeView;
  reload: () => void;
  setTheme: (value: string) => void;
}) {
  const t = useText();
  const { config, navigate, stale } = useUI();
  const [log, setLog] = useState<string[][]>([]);
  const input = useRef<HTMLInputElement>(null);
  const history = useRef<string[]>([]);
  const position = useRef(0);
  function execute(raw: string) {
    const [cmd, arg] = raw.toLowerCase().split(/\s+/);
    const item = arg ? (nodes[Number(arg) - 1] ?? nodes.find((n) => n.info.uuid === arg)) : current;
    const lookup = () =>
      t('请输入节点编号，用 ls 查看。', 'Use ls to find a node number.', '請輸入節點編號，用 ls 查看。');
    switch (cmd) {
      case 'clear':
        setLog([]);
        return;
      case 'help':
        return [
          'status       ' + t('节点概况', 'Summary', '節點概況'),
          'ls           ' + t('列出节点', 'List nodes', '列出節點'),
          'info 1       ' + t('打开节点详情', 'Node details', '打開節點詳情'),
          ...(config.show_ping ? ['ping 1       ' + t('线路延迟与丢包', 'Latency & loss', '線路延遲與丟包')] : []),
          'history 1    ' + t('打开历史图表', 'History charts', '打開歷史圖表'),
          'home         ' + t('返回首页', 'Home', '返回首頁'),
          'refresh      ' + t('刷新数据', 'Refresh', '刷新資料'),
          'clear        ' + t('清空输出', 'Clear output', '清空輸出'),
          'theme light | dark | auto'
        ].join('\n');
      case 'ls':
        return (
          nodes
            .map((n, i) => `${i + 1}  ${n.info.name} · ${stale ? '?' : n.state} · CPU ${pct(n.cpu)}`)
            .join('\n') || '—'
        );
      case 'status':
        return stale
          ? t('数据已过期', 'Stale data', '資料已過期')
          : `${nodes.filter((n) => n.state === 'up').length}/${nodes.length} ${t('在线', 'online', '在線')}`;
      case 'info':
      case 'history':
        if (!item && (cmd === 'info' || arg)) return lookup();
        if (!nodes.length) return '—';
        navigate(nodeURL(item ?? nodes[0]) + (cmd === 'history' ? '#resources' : ''));
        return;
      case 'ping':
        if (!config.show_ping) return '—';
        if (!item) return lookup();
        return (
          item.lines
            .map((l) => `${l.name} · ${latency(l.latest, t('超时', 'Timeout', '逾時'))} · ${pct(l.loss)}`)
            .join('\n') || t('暂无记录', 'No data', '暫無紀錄')
        );
      case 'home':
        navigate('/');
        return;
      case 'refresh':
        reload();
        return t('正在刷新…', 'Refreshing…');
      case 'theme':
        if (!['light', 'dark', 'auto'].includes(arg)) return 'theme light | dark | auto';
        setTheme(arg === 'auto' ? 'system' : arg);
        return 'theme → ' + arg;
      default:
        return t('未知命令，输入 help 查看。', 'Unknown command. Try help.', '未知命令，輸入 help 查看。');
    }
  }
  return (
    <>
      {!!log.length && (
        <div id="output" role="log" tabIndex={0}>
          {log.map(([cmd, result], i) => (
            <div key={i}>
              <strong>~ $ {cmd}</strong>
              <p>{result}</p>
            </div>
          ))}
        </div>
      )}
      <form
        id="shell"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const el = input.current!;
          const raw = el.value.trim() || 'help';
          history.current = [...history.current, raw].slice(-50);
          position.current = history.current.length;
          el.value = '';
          const output = execute(raw);
          if (!output) return;
          setLog([...log, [raw, output]].slice(-20));
          requestAnimationFrame(() => {
            const list = document.getElementById('output');
            if (list) list.scrollTop = list.scrollHeight;
            el.focus({ preventScroll: true });
            el.scrollIntoView({ block: 'nearest' });
          });
        }}
      >
        <label for="command" class="prompt">
          ~ $
        </label>
        <span class="cursor" />
        <input
          ref={input}
          id="command"
          maxLength={96}
          spellcheck={false}
          autoCapitalize="off"
          placeholder={t('输入 help 查看命令', 'Type help for commands', '輸入 help 查看命令')}
          aria-label={t('终端命令', 'Command', '終端命令')}
          onKeyDown={(e) => {
            if (e.isComposing) return;
            if (e.key === 'Escape') e.currentTarget.value = '';
            if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            position.current = Math.max(
              0,
              Math.min(history.current.length, position.current + (e.key === 'ArrowUp' ? -1 : 1))
            );
            e.currentTarget.value = history.current[position.current] ?? '';
          }}
        />
        {!current && (
          <span class="key-hints">
            {t('↑↓ 选择　 → 展开　 ↵ 详情', '↑↓ Select   → Expand   ↵ Details', '↑↓ 選擇　 → 展開　 ↵ 詳情')}
          </span>
        )}
        <button class="icon-btn" id="submit" title={t('执行命令', 'Run command', '執行命令')}>
          <Icon name="enter" />
        </button>
      </form>
    </>
  );
}
