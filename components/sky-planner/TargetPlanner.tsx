"use client";
// Target planner: frame the object on real survey imagery with your own gear, then see when tonight
// (and which months) it is well placed. Native <dialog> like the object card.
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Observer } from "astronomy-engine";
import { TYPE_LABEL } from "@/lib/astronomy/catalog";
import type { NightWindow } from "@/lib/astronomy/ephemeris";
import { fieldOfView, type OpticsReadout } from "@/lib/astronomy/optics";
import type { ScoredTarget } from "@/lib/astronomy/scoring";
import { formatTime, wallTimeIn } from "@/lib/astronomy/time";
import type { Hardware } from "@/lib/astronomy/types";
import {
  altitudeFnFor,
  bestMonths,
  nightCurve,
} from "@/lib/astronomy/visibility";
import {
  ALADIN_VERSION,
  defaultSurvey,
  SURVEYS,
  type SurveyKey,
} from "@/lib/sky-planner/aladin";
import { FovSkyView } from "./FovSkyView";
import { AltitudeChart, BestMonthsChart, MONTH_NAMES } from "./PlannerCharts";

const fmtAngle = (deg: number) =>
  deg >= 1 ? `${deg.toFixed(2)}°` : `${(deg * 60).toFixed(1)}′`;
/** Split a value into whole units, minutes and seconds, rounding the seconds first so 59.6″ carries over. */
function sexagesimal(v: number): [number, number, number] {
  const total = Math.round(Math.abs(v) * 3600);
  return [
    Math.floor(total / 3600),
    Math.floor((total % 3600) / 60),
    total % 60,
  ];
}
const pad = (n: number) => String(n).padStart(2, "0");
const fmtRa = (h: number) => {
  const [hh, m, s] = sexagesimal(h);
  return `${pad(hh % 24)}h ${pad(m)}m ${pad(s)}s`;
};
const fmtDec = (d: number) => {
  const [dd, m, s] = sexagesimal(d);
  return `${d < 0 ? "−" : "+"}${pad(dd)}° ${pad(m)}′ ${pad(s)}″`;
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--sp-border)] py-1.5 last:border-0">
      <dt className="text-[12.5px] text-[var(--sp-text-3)]">{label}</dt>
      <dd className="sp-num text-right text-[13px]">{value}</dd>
    </div>
  );
}

export function TargetPlanner({
  target,
  optics,
  hardware,
  obs,
  window,
  viewingTime,
  tz,
  onClose,
}: {
  target: ScoredTarget;
  optics: OpticsReadout;
  hardware: Hardware;
  obs: Observer;
  window: NightWindow;
  viewingTime: Date;
  tz: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const solar = target.type === "planet" || target.type === "moon";
  const fixed = !solar && target.ra != null && target.dec != null;
  const [pa, setPa] = useState(0);
  const [minAlt, setMinAlt] = useState(30);
  const [survey, setSurvey] = useState<SurveyKey>(() =>
    defaultSurvey(target.dec ?? 0),
  );

  const fov = optics.kind === "naked-eye" ? null : fieldOfView(optics);
  const altFn = useMemo(() => altitudeFnFor(target, obs), [target, obs]);
  const curve = useMemo(
    () => (altFn ? nightCurve(altFn, window, obs, minAlt) : null),
    [altFn, window, obs, minAlt],
  );
  const year = wallTimeIn(viewingTime, tz).year;
  const months = useMemo(
    () => (altFn && fixed ? bestMonths(altFn, obs, tz, year, minAlt) : null),
    [altFn, fixed, obs, tz, year, minAlt],
  );
  const curMonth = wallTimeIn(viewingTime, tz).month - 1;
  const best = months
    ? [...months].sort((a, b) => b.meanAlt - a.meanAlt)
    : null;

  const frameLabel =
    optics.kind === "imaging"
      ? `${hardware.label} · ${fmtAngle(optics.fovWidthDeg)} × ${fmtAngle(optics.fovHeightDeg)}`
      : optics.kind === "visual"
        ? `${hardware.label} · ${fmtAngle(optics.trueFovDeg)} field`
        : "";
  const fill = fov
    ? (Math.max(...target.sizeArcmin) / 60 / Math.min(fov.w, fov.h)) * 100
    : null;
  const availableSurveys = (Object.keys(SURVEYS) as SurveyKey[]).filter(
    (k) => (target.dec ?? 0) >= SURVEYS[k].minDec,
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-plan-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="sp-sheet m-auto w-[min(1000px,calc(100vw-24px))] rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]"
    >
      <header className="flex items-start justify-between gap-3 border-b border-[var(--sp-border)] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2
            id="sp-plan-title"
            className="truncate text-[18px] font-semibold tracking-[-0.01em]"
          >
            Plan {target.name}
          </h2>
          <p className="truncate text-[12.5px] text-[var(--sp-text-3)]">
            {target.type === "moon"
              ? "Earth’s satellite"
              : TYPE_LABEL[target.type]}
            {target.constellation ? ` in ${target.constellation}` : ""}
            {fixed
              ? ` · RA ${fmtRa(target.ra!)} · Dec ${fmtDec(target.dec!)}`
              : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close"
          className="sp-btn sp-btn-sm !size-8 shrink-0 !p-0"
        >
          <X className="size-4" aria-hidden />
        </button>
      </header>

      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {fixed ? (
            <>
              <FovSkyView
                raDeg={target.ra! * 15}
                decDeg={target.dec!}
                name={target.name}
                sizeArcmin={target.sizeArcmin}
                frame={fov}
                frameLabel={frameLabel}
                pa={pa}
                survey={survey}
              />
              <p className="mt-1.5 text-[11px] text-[var(--sp-text-3)]">
                Drag to pan, scroll to zoom. Imagery: {SURVEYS[survey].credit},
                via CDS Aladin Lite v{ALADIN_VERSION}.
              </p>
            </>
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-6 text-center text-[13px] text-[var(--sp-text-2)]">
              {target.name} moves against the stars, so survey images don’t show
              it. Use the sky view’s frame to compose it, and the charts below
              to pick your time.
            </div>
          )}
        </div>

        <div className="min-w-0">
          <h3 className="sp-label mb-1">
            {optics.kind === "imaging"
              ? "Camera framing"
              : optics.kind === "visual"
                ? "Eyepiece view"
                : "Your setup"}
          </h3>
          <dl>
            {optics.kind === "imaging" && (
              <>
                <Row
                  label="Field of view"
                  value={`${fmtAngle(optics.fovWidthDeg)} × ${fmtAngle(optics.fovHeightDeg)}`}
                />
                <Row
                  label="Pixel scale"
                  value={`${optics.scaleArcsecPerPx.toFixed(2)}″/px`}
                />
                <Row
                  label="Focal length"
                  value={`${Math.round(hardware.focalLengthMm)} mm`}
                />
                <Row
                  label="Focal ratio"
                  value={`f/${optics.focalRatio.toFixed(1)}`}
                />
              </>
            )}
            {optics.kind === "visual" && (
              <>
                <Row label="True field" value={fmtAngle(optics.trueFovDeg)} />
                <Row
                  label="Magnification"
                  value={`${Math.round(optics.magnification)}×`}
                />
                <Row
                  label="Focal length"
                  value={`${Math.round(hardware.focalLengthMm)} mm`}
                />
                <Row
                  label="Focal ratio"
                  value={`f/${(hardware.focalLengthMm / Math.max(1, hardware.apertureMm)).toFixed(1)}`}
                />
              </>
            )}
            {optics.kind === "naked-eye" && (
              <Row label="Gear" value="Naked eye" />
            )}
            {fill != null && !solar && (
              <Row
                label="Object fills"
                value={`${fill < 1 ? fill.toFixed(1) : Math.round(fill)}% of the frame`}
              />
            )}
          </dl>

          {fixed && optics.kind === "imaging" && (
            <label className="mt-3 block">
              <span className="flex items-baseline justify-between">
                <span className="sp-label">Rotation (position angle)</span>
                <span className="sp-num text-[12.5px]">{pa}°</span>
              </span>
              <input
                type="range"
                min={0}
                max={179}
                step={1}
                value={pa}
                onChange={(e) => setPa(Number(e.target.value))}
                className="sp-range mt-1 w-full"
                style={
                  { "--fill": `${(pa / 179) * 100}%` } as React.CSSProperties
                }
                aria-label="Camera rotation in degrees"
              />
            </label>
          )}

          {fixed && (
            <div className="mt-3">
              <span className="sp-label">Survey</span>
              <div
                className="sp-seg mt-1 flex-wrap"
                role="radiogroup"
                aria-label="Sky survey"
              >
                {availableSurveys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={survey === k}
                    onClick={() => setSurvey(k)}
                  >
                    {SURVEYS[k].label.split(" ")[0]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {curve && (
            <div className="mt-4 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3 text-[13px]">
              {curve.windows.length ? (
                <p>
                  <span className="text-[var(--sp-good)]">
                    Best window tonight:
                  </span>{" "}
                  <span className="sp-num">
                    {curve.windows
                      .map(
                        (w) =>
                          `${formatTime(w.from, tz)}–${formatTime(w.to, tz)}`,
                      )
                      .join(", ")}
                  </span>
                </p>
              ) : (
                <p className="text-[var(--sp-text-2)]">
                  Not above {minAlt}° in full darkness tonight.
                </p>
              )}
              <p className="mt-0.5 text-[12px] text-[var(--sp-text-3)]">
                Peaks {Math.round(curve.peak.alt)}° at{" "}
                {formatTime(curve.peak.t, tz)}
                {best ? ` · best month ${MONTH_NAMES[best[0].month]}` : ""}
              </p>
            </div>
          )}
        </div>
      </div>

      {curve && (
        <div className="grid gap-4 border-t border-[var(--sp-border)] p-4 sm:p-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section aria-labelledby="sp-plan-alt">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 id="sp-plan-alt" className="text-[14px] font-semibold">
                Altitude tonight
              </h3>
              <div
                className="sp-seg"
                role="radiogroup"
                aria-label="Minimum altitude"
              >
                {[20, 30, 40].map((a) => (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={minAlt === a}
                    onClick={() => setMinAlt(a)}
                  >
                    ≥{a}°
                  </button>
                ))}
              </div>
            </div>
            <AltitudeChart
              curve={curve}
              minAlt={minAlt}
              now={viewingTime}
              tz={tz}
            />
            <p className="mt-1 text-[11px] text-[var(--sp-text-3)]">
              Shading shows daylight and twilight; green marks dark time above
              your minimum altitude.
            </p>
          </section>
          {months && (
            <section aria-labelledby="sp-plan-months">
              <h3
                id="sp-plan-months"
                className="mb-2 text-[14px] font-semibold"
              >
                Best months
              </h3>
              <BestMonthsChart months={months} current={curMonth} />
              <p className="mt-2 text-[11px] text-[var(--sp-text-3)]">
                Average altitude during full darkness, mid-month, from your
                location.
              </p>
            </section>
          )}
        </div>
      )}
    </dialog>
  );
}
