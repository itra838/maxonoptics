"use client";
// Two compact charts for the target planner: altitude through tonight (with twilight shading) and
// average altitude in darkness for each month of the year.
import { useState } from "react";
import type { MonthAltitude, NightCurve } from "@/lib/astronomy/visibility";
import { formatTime } from "@/lib/astronomy/time";
import { useIsPhone } from "./use-media";

const PAD = { l: 30, r: 10, t: 10, b: 24 };
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function skyShade(sunAlt: number): string {
  if (sunAlt > 0) return "rgb(120 150 210 / 0.22)";
  if (sunAlt > -6) return "rgb(90 115 180 / 0.16)";
  if (sunAlt > -12) return "rgb(60 80 140 / 0.12)";
  if (sunAlt > -18) return "rgb(40 55 100 / 0.09)";
  return "transparent";
}

export function AltitudeChart({
  curve,
  minAlt,
  now,
  tz,
}: {
  curve: NightCurve;
  minAlt: number;
  now: Date;
  tz: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn near its real size on a phone, so the labels aren't shrunk with the chart.
  const phone = useIsPhone();
  const W = phone ? 330 : 640;
  const H = phone ? 170 : 190;
  const t0 = curve.start.getTime();
  const t1 = curve.end.getTime();
  const x = (t: number) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (alt: number) =>
    PAD.t + (1 - Math.max(-10, Math.min(90, alt)) / 90) * (H - PAD.t - PAD.b);
  const pts = curve.points;
  const path = pts
    .map(
      (p, i) =>
        `${i ? "L" : "M"}${x(p.t.getTime()).toFixed(1)},${y(p.alt).toFixed(1)}`,
    )
    .join("");
  const area = `${path}L${x(t1)},${y(0)}L${x(t0)},${y(0)}Z`;
  const hours: number[] = [];
  for (let t = Math.ceil(t0 / 3600000) * 3600000; t <= t1; t += (phone ? 4 : 2) * 3600000)
    hours.push(t);
  const hp = hover != null ? pts[hover] : null;
  const nowX =
    now.getTime() >= t0 && now.getTime() <= t1 ? x(now.getTime()) : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full touch-pan-y select-none"
        role="img"
        aria-label={`Altitude tonight, peaking at ${Math.round(curve.peak.alt)} degrees at ${formatTime(curve.peak.t, tz)}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const f = (px - PAD.l) / (W - PAD.l - PAD.r);
          setHover(
            Math.max(
              0,
              Math.min(pts.length - 1, Math.round(f * (pts.length - 1))),
            ),
          );
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="sp-alt-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4f86f7" stopOpacity="0.35" />
            <stop offset="1" stopColor="#4f86f7" stopOpacity="0" />
          </linearGradient>
          <clipPath id="sp-alt-clip">
            <rect
              x={PAD.l}
              y={PAD.t}
              width={W - PAD.l - PAD.r}
              height={y(0) - PAD.t}
            />
          </clipPath>
        </defs>
        {pts.slice(0, -1).map((p, i) => (
          <rect
            key={i}
            x={x(p.t.getTime())}
            y={PAD.t}
            width={x(pts[i + 1].t.getTime()) - x(p.t.getTime()) + 0.5}
            height={H - PAD.t - PAD.b}
            fill={skyShade(p.sunAlt)}
          />
        ))}
        {[0, 30, 60, 90].map((a) => (
          <g key={a}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(a)}
              y2={y(a)}
              stroke="var(--sp-border)"
              strokeWidth={a === 0 ? 1.2 : 0.8}
            />
            <text
              x={PAD.l - 6}
              y={y(a) + 3.5}
              textAnchor="end"
              fontSize="10"
              fill="var(--sp-text-3)"
              className="sp-num"
            >
              {a}°
            </text>
          </g>
        ))}
        <line
          x1={PAD.l}
          x2={W - PAD.r}
          y1={y(minAlt)}
          y2={y(minAlt)}
          stroke="var(--sp-warn)"
          strokeOpacity="0.55"
          strokeDasharray="4 4"
        />
        {curve.windows.map((w, i) => (
          <rect
            key={i}
            x={x(w.from.getTime())}
            y={H - PAD.b + 1}
            width={Math.max(2, x(w.to.getTime()) - x(w.from.getTime()))}
            height={3}
            rx={1.5}
            fill="var(--sp-good)"
          />
        ))}
        <path d={area} fill="url(#sp-alt-fill)" clipPath="url(#sp-alt-clip)" />
        <path
          d={path}
          fill="none"
          stroke="#4f86f7"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {nowX != null && (
          <line
            x1={nowX}
            x2={nowX}
            y1={PAD.t}
            y2={H - PAD.b}
            stroke="var(--sp-text-2)"
            strokeWidth="1"
            strokeDasharray="2 3"
          />
        )}
        {curve.peak.alt > 0 && (
          <circle
            cx={x(curve.peak.t.getTime())}
            cy={y(curve.peak.alt)}
            r="3.5"
            fill="#fff"
          />
        )}
        {hours.map((t) => (
          <text
            key={t}
            x={x(t)}
            y={H - 6}
            textAnchor={x(t) > W - 24 ? "end" : x(t) < PAD.l + 12 ? "start" : "middle"}
            fontSize="10"
            fill="var(--sp-text-3)"
            className="sp-num"
          >
            {formatTime(new Date(t), tz).replace(":00", "")}
          </text>
        ))}
        {hp && (
          <g>
            <line
              x1={x(hp.t.getTime())}
              x2={x(hp.t.getTime())}
              y1={PAD.t}
              y2={H - PAD.b}
              stroke="var(--sp-text)"
              strokeOpacity="0.4"
            />
            <circle
              cx={x(hp.t.getTime())}
              cy={y(hp.alt)}
              r="3"
              fill="#4f86f7"
              stroke="#fff"
              strokeWidth="1"
            />
          </g>
        )}
      </svg>
      {hp && (
        <span className="sp-num pointer-events-none absolute top-1 right-2 rounded bg-[var(--sp-panel-2)] px-1.5 py-0.5 text-[11px] text-[var(--sp-text-2)]">
          {formatTime(hp.t, tz)} · {Math.round(hp.alt)}°
        </span>
      )}
    </div>
  );
}

export function BestMonthsChart({
  months,
  current,
}: {
  months: MonthAltitude[];
  current: number;
}) {
  const max = Math.max(30, ...months.map((m) => m.meanAlt));
  const top = [...months].sort((a, b) => b.meanAlt - a.meanAlt)[0];
  return (
    <div>
      <div
        className="flex h-[96px] items-end gap-1"
        role="img"
        aria-label={`Best month: ${MONTH_NAMES[top.month]}`}
      >
        {months.map((m) => {
          const h = Math.max(3, (m.meanAlt / max) * 100);
          const strong = m.meanAlt >= max * 0.75;
          return (
            <div
              key={m.month}
              className="group relative flex h-full flex-1 flex-col justify-end"
              title={`${MONTH_NAMES[m.month]}: average ${Math.round(m.meanAlt)}° in darkness, ${m.hoursAbove.toFixed(1)} h above 30°`}
            >
              <div
                className="w-full rounded-t-[3px] transition-[filter] duration-150 group-hover:brightness-125"
                style={{
                  height: `${h}%`,
                  background: strong
                    ? "#4f86f7"
                    : "color-mix(in srgb, #4f86f7 38%, var(--sp-panel-2))",
                  outline:
                    m.month === current
                      ? "1px solid var(--sp-text-2)"
                      : undefined,
                  outlineOffset: 1,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1">
        {months.map((m) => (
          <span
            key={m.month}
            className="flex-1 text-center text-[10.5px]"
            style={{
              color:
                m.month === current ? "var(--sp-text)" : "var(--sp-text-3)",
            }}
          >
            {MONTHS[m.month]}
          </span>
        ))}
      </div>
    </div>
  );
}

export { MONTH_NAMES };
