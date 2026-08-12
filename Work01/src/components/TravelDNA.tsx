'use client';

import { useEffect, useState } from 'react';
import type { RadarAxis, TravelDnaMetric } from '@/lib/quiz/scoring';

interface Props {
  radar: RadarAxis[];
  metrics: TravelDnaMetric[];
  accent: string;
  accentSoft: string;
}

const SIZE = 260;
const CENTER = SIZE / 2;
const RADIUS = 92;

function pointFor(value: number, index: number, total: number, radius = RADIUS) {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
  const distance = (Math.max(0, Math.min(100, value)) / 100) * radius;
  return {
    x: CENTER + Math.cos(angle) * distance,
    y: CENTER + Math.sin(angle) * distance,
  };
}

function polygon(values: number[], radius = RADIUS): string {
  return values
    .map((value, index) => {
      const point = pointFor(value, index, values.length, radius);
      return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    })
    .join(' ');
}

/** Travel DNA：六維雷達圖 + 七項細節長條。 */
export function TravelDNA({ radar, metrics, accent, accentSoft }: Props) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setMounted(true), 120);
    return () => window.clearTimeout(id);
  }, []);

  const values = radar.map((axis) => axis.value);
  const rings = [100, 75, 50, 25];

  return (
    <section className="mt-4">
      <div className="shell">
        <h2 className="text-[13px] font-bold tracking-[0.14em] text-muted">TRAVEL DNA</h2>
        <p className="mt-2 text-[15px] font-bold">你的旅行偏好長這樣</p>

        <div className="card mt-4 overflow-hidden p-5">
          <div className="flex justify-center">
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="w-full max-w-[300px]"
              role="img"
              aria-label="旅行人格六維度雷達圖"
            >
              {rings.map((ring) => (
                <polygon
                  key={ring}
                  points={polygon(values.map(() => ring))}
                  fill="none"
                  stroke="var(--color-hairline)"
                  strokeWidth="1"
                />
              ))}

              {values.map((_, index) => {
                const outer = pointFor(100, index, values.length);
                return (
                  <line
                    key={index}
                    x1={CENTER}
                    y1={CENTER}
                    x2={outer.x}
                    y2={outer.y}
                    stroke="var(--color-hairline)"
                    strokeWidth="1"
                  />
                );
              })}

              <g
                style={{
                  transformOrigin: `${CENTER}px ${CENTER}px`,
                  transform: mounted ? 'scale(1)' : 'scale(0.2)',
                  opacity: mounted ? 1 : 0,
                  transition: 'transform 700ms var(--ease-smooth), opacity 500ms var(--ease-smooth)',
                }}
              >
                <polygon points={polygon(values)} fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="2" />
                {values.map((value, index) => {
                  const point = pointFor(value, index, values.length);
                  return <circle key={index} cx={point.x} cy={point.y} r="3.4" fill={accent} />;
                })}
              </g>

              {radar.map((axis, index) => {
                const label = pointFor(126, index, radar.length);
                return (
                  <text
                    key={axis.dimension}
                    x={label.x}
                    y={label.y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="var(--color-ink-soft)"
                  >
                    {axis.label}
                  </text>
                );
              })}
            </svg>
          </div>

          <ul className="mt-5 space-y-3 border-t border-hairline/70 pt-5">
            {metrics.map((metric, index) => (
              <li key={metric.key} className="flex items-center gap-3">
                <span className="w-[64px] shrink-0 text-[13px] font-medium text-ink-soft">
                  {metric.label}
                </span>
                <span className="h-[8px] flex-1 overflow-hidden rounded-full" style={{ background: accentSoft }}>
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: mounted ? `${metric.value}%` : '0%',
                      background: accent,
                      transition: `width 800ms var(--ease-smooth) ${80 + index * 70}ms`,
                    }}
                  />
                </span>
                <span className="w-[38px] shrink-0 text-right text-[13px] font-bold tabular-nums">
                  {metric.value}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
