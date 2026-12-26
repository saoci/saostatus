import { useEffect, useRef, useState } from 'preact/hooks';
import type { EChartsType } from 'echarts/core';
import { valid, type Sample } from './model.ts';
import { date, useUI, useText } from './ui.tsx';

type Engine = typeof import('./chart-engine.ts');
let loadedEngine: Engine | undefined;
export type Curve = { name: string; color: string; points: Sample[] };
type Props = {
  title: string;
  curves: Curve[];
  format: (v: number) => string;
  start: number;
  end: number;
  ping?: boolean;
  clip?: boolean;
  percent?: boolean;
  pending?: boolean;
};

export function Chart({ title, curves, format, start, end, ping, clip, percent, pending }: Props) {
  const t = useText();
  const { dark, lang, config } = useUI();
  const div = useRef<HTMLDivElement>(null);
  const chart = useRef<EChartsType>();
  const [index, setIndex] = useState<number>();
  const [engine, setEngine] = useState(loadedEngine);
  const [failed, setFailed] = useState(false);
  // Fetch the renderer alongside history. The plot keeps its final size throughout.
  useEffect(() => {
    if (engine) return;
    let mounted = true;
    import('./chart-engine.ts').then(
      (module) => {
        loadedEngine = module;
        if (mounted) setEngine(module);
      },
      () => {
        if (mounted) setFailed(true);
      }
    );
    return () => {
      mounted = false;
    };
  }, []);
  const values = curves.flatMap((c) => c.points.map(([, v]) => v).filter(valid));
  const peak = values.length ? Math.max(...values) : 0;
  const scale = [5, 10, 20, 30, 40, 50, 60, 80, 100].find((v) => v >= peak * 1.03) ?? 100;
  const ordered = clip ? [...values].sort((a, b) => a - b) : [];
  const max = clip ? Math.max(1, Math.ceil(ordered[Math.floor((ordered.length - 1) * 0.95)] * 1.05)) : undefined;
  const hasData = values.length > 0;
  const signature = JSON.stringify(curves.map(({ name, color, points }) => [name, color, points]));
  useEffect(() => {
    if (!div.current || !hasData || !engine) return;
    const el = div.current;
    const c = engine.init(el, undefined, { renderer: 'svg' });
    chart.current = c;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== c.getWidth() || el.clientHeight !== c.getHeight()) c.resize();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      c.dispose();
      chart.current = undefined;
    };
  }, [hasData, ping, engine]);
  useEffect(() => {
    if (!chart.current || !div.current || !hasData) return;
    const style = getComputedStyle(div.current);
    const color = (token: string) => style.getPropertyValue('--' + token).trim();
    const c = chart.current;
    c.setOption(
      {
        animation: false,
        textStyle: { fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
        grid: {
          left: 6,
          right: 12,
          top: 14,
          bottom: ping ? 49 : 4,
          outerBoundsMode: 'same',
          outerBoundsContain: 'axisLabel'
        },
        tooltip: {
          trigger: 'axis',
          renderMode: 'richText',
          confine: true,
          backgroundColor: color('card'),
          borderColor: color('rule'),
          textStyle: { color: color('ink'), fontSize: 12 },
          valueFormatter: (v: number) => (valid(v) ? format(v) : '—')
        },
        xAxis: {
          type: 'time',
          min: start,
          max: end,
          splitNumber: 4,
          axisTick: { show: false },
          axisLine: { lineStyle: { color: color('rule') } },
          axisLabel: {
            hideOverlap: true,
            color: color('dim'),
            fontSize: 10,
            formatter: (v: number) => date(v, end - start > 86400000 ? 'date' : 'time').slice(-5)
          }
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: percent ? scale : max,
          splitNumber: 3,
          axisLabel: { color: color('dim'), fontSize: 10, formatter: (v: number) => format(v) },
          splitLine: { lineStyle: { color: color('rule'), opacity: 0.52, type: 'dashed' } }
        },
        ...(ping && {
          dataZoom: [
            {
              type: 'slider',
              height: 20,
              bottom: 10,
              showDetail: false,
              filterMode: 'none',
              borderColor: color('rule'),
              fillerColor: color('hover'),
              handleStyle: { color: color('card'), borderColor: color('active') },
              moveHandleStyle: { color: color('rule') },
              emphasis: {
                handleStyle: { color: color('accent') },
                moveHandleStyle: { color: color('active') }
              },
              dataBackground: {
                lineStyle: { color: color('dim') },
                areaStyle: { color: color('track') }
              },
              selectedDataBackground: {
                lineStyle: { color: color('active') },
                areaStyle: { color: color('track') }
              }
            }
          ]
        }),
        series: curves.map((c) => ({
          name: c.name,
          type: 'line',
          data: c.points,
          showSymbol: c.points.filter(([, v]) => v != null).length === 1,
          symbolSize: 5,
          connectNulls: false,
          clip: true,
          lineStyle: { width: 1.7 },
          itemStyle: { color: color(c.color) },
          areaStyle: ping ? undefined : { opacity: 0.07 }
        }))
      },
      { replaceMerge: ['series'] }
    );
    setIndex(undefined);
  }, [signature, start, end, dark, config.palette, lang, clip, hasData, ping, percent, engine]);
  const reference = curves[0]?.points ?? [];
  return (
    <div class={'chart-output ' + (ping ? 'wide-chart' : '')}>
      <div class="line">
        <h3>{title}</h3>
        {hasData && (
          <span class="small muted">
            {t('峰值', 'Peak')} {format(peak)}
          </span>
        )}
      </div>
      {curves.length > 1 && (
        <div class="legend">
          {curves.map((c) => (
            <span key={c.name}>
              <i style={{ background: `var(--${c.color})` }} />
              {c.name}
            </span>
          ))}
        </div>
      )}
      {hasData && engine ? (
        <div
          class="plot"
          ref={div}
          role="group"
          tabIndex={0}
          aria-label={title + t('，左右键查看', ' · use arrow keys', '，左右鍵查看')}
          onKeyDown={(e) => {
            const length = reference.length;
            if (!length) return;
            const keys: Record<string, number> = {
              ArrowLeft: (index ?? length) - 1,
              ArrowRight: (index ?? -1) + 1,
              Home: 0,
              End: length - 1
            };
            if (e.key === 'Escape') {
              setIndex(undefined);
              chart.current?.dispatchAction({ type: 'hideTip' });
              return;
            }
            if (!Object.hasOwn(keys, e.key)) return;
            e.preventDefault();
            const i = Math.max(0, Math.min(length - 1, keys[e.key]));
            setIndex(i);
            chart.current?.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: i });
          }}
        />
      ) : (
        <p class="plot plot-status muted" role="status">
          {failed
            ? t('图表加载失败，请刷新页面', 'Chart failed to load. Refresh the page.', '圖表載入失敗，請重新整理')
            : pending || hasData
              ? t('正在加载曲线…', 'Loading chart…', '正在載入曲線…')
              : t('此时段暂无样本', 'No samples in this period', '此時段暫無樣本')}
        </p>
      )}
      {index !== undefined && reference[index] && (
        <span class="sr" aria-live="polite">
          {date(reference[index][0])}{' '}
          {curves
            .map((c) => {
              const v = c.points.find(([ts]) => ts === reference[index][0])?.[1];
              return c.name + ' ' + (valid(v) ? format(v) : '—');
            })
            .join(' ')}
        </span>
      )}
    </div>
  );
}
