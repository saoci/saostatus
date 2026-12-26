import { useEffect, useRef, useState } from 'preact/hooks';
import { regionName, useText, useUI } from './ui.tsx';

export function Globe({ regions }: { regions: string[] }) {
  const { lang, dark } = useUI();
  const t = useText();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);
  const countries = [...new Set(regions)].filter((key) => Array.isArray(__COORDINATES__[key]));
  const signature = regions.join(',');
  useEffect(() => {
    const el = canvas.current;
    if (!el || fallback) return;
    let closed = false;
    let teardown = () => {};
    import('cobe')
      .then(({ default: createGlobe }) => {
        if (closed) return;
        if (!el.getContext('webgl2') && !el.getContext('webgl')) {
          setFallback(true);
          return;
        }
        const [lat, lon] = __COORDINATES__[countries[0]] ?? [0, 0];
        let phi = -Math.PI / 2 - (lon * Math.PI) / 180;
        const globe = createGlobe(el, {
          width: el.clientWidth * 2,
          height: el.clientHeight * 2,
          devicePixelRatio: 2,
          phi,
          theta: (lat * Math.PI) / 180,
          dark: dark ? 1 : 0,
          diffuse: 1.3,
          mapSamples: 12000,
          mapBrightness: 4,
          baseColor: dark ? [0.45, 0.44, 0.39] : [0.9, 0.82, 0.72],
          glowColor: dark ? [0.12, 0.12, 0.11] : [1, 0.96, 0.89],
          markerColor: [1, 0.34, 0.04],
          markers: countries
            .slice(0, 64)
            .map((key) => ({
              location: __COORDINATES__[key],
              size: 0.05 + Math.min(0.09, 0.012 * regions.filter((r) => r === key).length)
            })),
          onRender: (s) => {
            s.phi = phi;
            s.width = el.width;
            s.height = el.height;
          }
        });
        let idle: number;
        function draw() {
          globe.toggle(true);
          clearTimeout(idle);
          idle = window.setTimeout(() => globe.toggle(false), 250);
        }
        el.onpointerdown = (e) => {
          el.setPointerCapture(e.pointerId);
        };
        el.onpointermove = (e) => {
          if (el.hasPointerCapture(e.pointerId)) {
            phi += e.movementX / 80;
            draw();
          }
        };
        el.onkeydown = (e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            phi += e.key === 'ArrowLeft' ? -0.4 : 0.4;
            draw();
          }
        };
        const observer = new ResizeObserver(draw);
        observer.observe(el);
        teardown = () => {
          clearTimeout(idle);
          observer.disconnect();
          globe.destroy();
        };
      })
      .catch(() => {
        if (!closed) setFallback(true);
      });
    return () => {
      closed = true;
      teardown();
    };
  }, [signature, dark, fallback]);
  return (
    <div class="globe">
      {!fallback && (
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label={t('节点分布，左右键旋转', 'Regions, arrow keys to rotate', '節點分佈，左右鍵旋轉')}
        />
      )}
      <div>
        {countries.length
          ? countries.map((key) => (
              <span key={key}>
                {regionName(key, lang)} × {regions.filter((r) => r === key).length}
              </span>
            ))
          : '—'}
      </div>
    </div>
  );
}
