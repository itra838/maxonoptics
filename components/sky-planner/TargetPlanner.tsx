"use client";
// Target planner: frame anything in the sky with the user's own gear (telescope, eyepiece, camera
// lenses or binoculars), on real survey imagery or on our star chart, with a mosaic grid when the
// target is bigger than the frame. The Moon and planets are drawn at their true size and phase for
// the chosen time, and open close up; a Barlow or a camera crop can be tried on them. Below: when tonight, and in which months, it is well placed.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Grid3x3, ListChecks, ListPlus, X } from "lucide-react";
import type { Observer } from "astronomy-engine";
import type { NightWindow } from "@/lib/astronomy/ephemeris";
import {
  BARLOWS,
  CROPS,
  defaultFrame,
  fmtAngle,
  frameOptions,
  boxAlongCamera,
  moonTooBig,
  DEFAULT_OVERLAP,
  MAX_PANELS,
  MAX_PANELS_PER_SIDE,
  mosaicGrid,
  mosaicPanels,
  planetaryFRatio,
  rotationLimitSec,
  SATURN_RING_RATIO,
  sensorFor,
  solarView,
  withBarlow,
  withScope,
  type FrameOption,
  type SolarView,
} from "@/lib/astronomy/framing";
import type { OpticsReadout } from "@/lib/astronomy/optics";
import { BODY_PHOTO } from "@/lib/astronomy/body-photos";
import { SOLAR_SYSTEM } from "@/lib/astronomy/catalog";
import { ellipseBox, type PlanSubject } from "@/lib/astronomy/plan-subject";
import { npfSeconds } from "@/lib/astronomy/sky-index";
import {
  eyepieceFor,
  filterAdvice,
  moonSeparation,
  upcomingNights,
  type NightSummary,
} from "@/lib/astronomy/session-plan";
import { formatTime, inText, startText, tonightNoon, wallTimeIn } from "@/lib/astronomy/time";
import type { Hardware } from "@/lib/astronomy/types";
import {
  altitudeFnFor,
  bestMonths,
  clearFnFor,
  nightCurve,
} from "@/lib/astronomy/visibility";
import {
  ALADIN_VERSION,
  defaultSurvey,
  SURVEYS,
  surveysAt,
  type SurveyKey,
} from "@/lib/sky-planner/aladin";
import { angleText, decText, raText } from "@/lib/sky-planner/export-plan";
import { frameRecord, startAngle } from "@/lib/sky-planner/saved-subject";
import { frameTerms, smallTargetTip } from "@/lib/sky-planner/explain";
import { Terms } from "./Terms";
import { PHOTO_FRAME, photoOption } from "@/lib/sky-planner/photo-frame";
import { newUid, saveTarget, type NightPlanDoc, type SavedTarget, type Shots } from "@/lib/sky-planner/target-list";
import { VIDEO } from "@/lib/sky-planner/session";
import { roomTonight } from "@/lib/sky-planner/plan-list";
import { gearKind } from "@/lib/sky-planner/gear-kind";
import { solarSunLimit, transitNear } from "@/lib/astronomy/night-plan";
import { NightPicker, type NightChoice } from "./NightPicker";
import { cutoutField } from "@/lib/astronomy/object-photo";
import { FramingView, type FramingHandle, type Orientation } from "./FramingView";
import { DISK_SPAN } from "@/lib/astronomy/disk-mosaic";
import { CameraTurn } from "./CameraTurn";
import { DiskMosaicPanel } from "./DiskMosaicPanel";
import { PlanetVideo } from "./PlanetVideo";
import { bestStretch, nightPace } from "@/lib/astronomy/best-time";
import { eqjToHorMatrix, fixedAltAz } from "@/lib/astronomy/ephemeris";
import type { Horizon } from "@/lib/astronomy/horizon";
import { roomForTail, tailHidden } from "@/lib/astronomy/comet-look";
import { SmallBodyPicture } from "./SmallBodyPicture";
import { compassText } from "@/lib/astronomy/star-hop";
import { startProject } from "@/lib/sky-planner/projects";
import { dateKeyIn } from "@/lib/astronomy/time";
import type { SkyInput } from "@/lib/suggest/sky";
import { ExposurePlan } from "./ExposurePlan";
import { useFeature } from "@/lib/sky-planner/features";
import { PathBar, PathFooter, usePath } from "./PlanPath";
import { isPlannerStep, stepAfter, stepBefore, type PlannerStep, type StepId } from "@/lib/sky-planner/plan-path";
import { AltitudeChart, BestMonthsChart, MONTH_NAMES, PaceChart } from "./PlannerCharts";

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
const fmtSec = (s: number) =>
  s >= 120
    ? `${Math.round(s / 60)} min`
    : `${s < 10 ? s.toFixed(1) : Math.round(s)} s`;

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--sp-border)] py-1.5 last:border-0">
      <dt className="text-[12.5px] text-[var(--sp-text-3)]">{label}</dt>
      <dd className="sp-num text-right text-[13px]">{value}</dd>
    </div>
  );
}

export function TargetPlanner({
  subject,
  optics: plainOptics,
  hardware: plainHardware,
  obs,
  window,
  viewingTime,
  tz,
  bortle,
  sqm,
  horizon,
  cloudy,
  list,
  night: choice,
  gear,
  saved,
  fresh,
  dirty,
  step = "frame",
  onDraft,
  onClose,
  onFrame,
}: {
  subject: PlanSubject;
  optics: OpticsReadout;
  hardware: Hardware;
  obs: Observer;
  window: NightWindow;
  viewingTime: Date;
  tz: string;
  bortle: number;
  /** how dark the sky overhead is here, mag per square arcsecond */
  sqm: number;
  /** the visitor's own horizon */
  horizon?: Horizon | null;
  /** the hours the forecast rules out; null when it doesn't reach this night */
  cloudy: ((t: Date) => boolean) | null;
  /** My list, which shares the night with this target */
  list: NightPlanDoc;
  /** to look at another night from here */
  night: NightChoice;
  /** the setup and sky, for suggestions */
  gear: Omit<SkyInput, "target">;
  /** the same target on the visitor's list: open with its framing */
  saved?: SavedTarget | null;
  /** `saved` came with a link and is not on the list yet */
  fresh?: boolean;
  /** `saved` is on the list, with changes made here that aren't saved yet */
  dirty?: boolean;
  /** which planning step to show, while the visitor keeps the planning steps on */
  step?: PlannerStep;
  /** a framing left behind without saving, or null once it is on the list */
  onDraft: (t: SavedTarget | null) => void;
  onClose: () => void;
  /** frame something else, tapped while looking around */
  onFrame: (id: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Moon and planets: where they are and how they look at the chosen time.
  const body = useMemo(
    () => (subject.body ? solarView(subject.body, viewingTime, obs) : null),
    [subject.body, viewingTime, obs],
  );
  const ra = body ? body.ra : subject.ra;
  const dec = body ? body.dec : subject.dec;
  const extent: [number, number] = useMemo(() => {
    if (!body) return subject.extent;
    const d = body.diameterArcsec / 3600;
    if (body.ringTilt == null) return [d, d];
    // Rings lie along Saturn's equator, 90° from its pole.
    const tilt = Math.abs(Math.sin((body.ringTilt * Math.PI) / 180));
    return ellipseBox(d * SATURN_RING_RATIO, Math.max(d, d * SATURN_RING_RATIO * tilt), body.northPa + 90);
  }, [body, subject.extent]);
  const big = Math.max(...extent);

  // Everything below works with the telescope as set up here: with a Barlow or a cropped sensor.
  const [barlow, setBarlow] = useState(saved?.frame?.barlow ?? 1);
  const [crop, setCrop] = useState(saved?.frame?.crop ?? -1);
  const { hardware, optics } = useMemo(
    () => withBarlow(plainHardware, plainOptics, barlow, CROPS[crop] ?? null),
    [plainHardware, plainOptics, barlow, crop],
  );
  /** the photo this framing came from */
  const photo = saved?.frame?.id === PHOTO_FRAME ? saved.frame : null;
  const options = useMemo(
    () => [...(photo ? [photoOption(photo)] : []), ...withScope(frameOptions(plainHardware, plainOptics), hardware, optics)],
    [photo, plainHardware, plainOptics, hardware, optics],
  );
  const viewRef = useRef<FramingHandle>(null);
  const [frameId, setFrameId] = useState(
    () => (saved?.frame && options.some((o) => o.id === saved.frame!.id) ? saved.frame.id : defaultFrame(options, extent).id),
  );
  const frame: FrameOption =
    options.find((o) => o.id === frameId) ?? options[0];
  // Portrait targets start with the camera turned 90° so they use the long side.
  // Start with the long side of the frame along the object: its major axis, or a tall figure.
  const [pa, setPa] = useState(() => (saved ? Math.round(saved.pa) : startAngle({ shape: subject.shape, extent })));
  const [minAlt, setMinAlt] = useState(30);
  const [survey, setSurvey] = useState<SurveyKey>(() =>
    defaultSurvey(dec ?? 0, {
      type: subject.type,
      sizeDeg: big,
      mag: subject.mag,
      frameDeg: Math.max(frame.w, frame.h),
    }),
  );

  // How big the target is against the frame, along the rotated camera axes (1 = edge to edge).
  const box = boxAlongCamera(extent, pa, subject.shape);
  const ratio =
    big <= 0
      ? 0
      : frame.circular
        ? (subject.shape?.maj ?? big) / frame.w
        : Math.max(box[0] / frame.w, box[1] / frame.h);
  const fits = ratio <= 0.95;
  // Mosaic: as many panels as the target needs, until the visitor picks a number.
  const [mosaicOn, setMosaicOn] = useState(!!saved?.mosaic);
  const [grid, setGrid] = useState<readonly [number, number] | null>(saved?.mosaic ? [saved.mosaic.cols, saved.mosaic.rows] : null);
  const [overlap, setOverlap] = useState(saved?.mosaic?.overlap ?? DEFAULT_OVERLAP);
  // The whole Moon needs a little sky around it: mounts drift.
  const goal: [number, number] = subject.body === "Moon" ? [big * DISK_SPAN, big * DISK_SPAN] : box;
  const need = mosaicGrid(goal, frame.w, frame.h, overlap);
  const needed = need[0] * need[1];
  /** the target really is bigger than the frame, and a sensible number of panels covers it */
  const canMosaic = !fits && !frame.circular && needed > 1 && needed <= MAX_PANELS;
  const [cols, rows] = grid ?? (canMosaic ? need : ([2, 1] as const));
  const comet = subject.drawn?.kind === "comet" ? subject.drawn.look : null;
  const tailOut = !!comet && !tailHidden(comet) && comet.tail > roomForTail(comet, frame, pa);
  const showMosaic = mosaicOn && !frame.circular && ra != null && dec != null;
  const panels = useMemo(
    () =>
      showMosaic ? mosaicPanels(ra * 15, dec, [0, 0], frame.w, frame.h, pa, { overlap, grid: [cols, rows] }) : [],
    [showMosaic, ra, dec, frame.w, frame.h, pa, overlap, cols, rows],
  );
  const mosaicSpan: [number, number] = [frame.w * (1 + (cols - 1) * (1 - overlap)), frame.h * (1 + (rows - 1) * (1 - overlap))];
  const covers = mosaicSpan[0] >= goal[0] * 0.999 && mosaicSpan[1] >= goal[1] * 0.999;

  // Survey photos suit fields up to about 20°; wider ones, and planets at the eyepiece, start on the chart.
  const fixed = subject.kind !== "solar" && ra != null && dec != null;
  const photoFirst =
    Math.max(frame.w, frame.h, big) <= 20 &&
    (fixed || plainOptics.kind === "imaging");
  const [viewPref, setViewPref] = useState<"photo" | "chart" | null>(null);
  const [orient, setOrient] = useState<Orientation>("sky");
  const view = viewPref ?? (photoFirst ? "photo" : "chart");
  const eyepieceView = frame.kind === "scope" && optics.kind === "visual";
  // Planets are specks in a whole frame, so they open close up; the Moon opens framed.
  const speck = !!body && subject.body !== "Moon" && Math.min(frame.w, frame.h) > big * 4;
  const others = useMemo(
    () =>
      SOLAR_SYSTEM.map((s) => {
        const v = solarView(s.body, viewingTime, obs);
        return { id: s.id, name: s.name, ra: v.ra * 15, dec: v.dec };
      }),
    [viewingTime, obs],
  );

  const altFn = useMemo(
    () =>
      altitudeFnFor(
        {
          id: subject.id,
          ra: subject.ra ?? undefined,
          dec: subject.dec ?? undefined,
        },
        obs,
      ),
    [subject.id, subject.ra, subject.dec, obs],
  );
  const clear = useMemo(
    () => clearFnFor({ id: subject.id, ra: subject.ra, dec: subject.dec }, obs, horizon),
    [subject.id, subject.ra, subject.dec, obs, horizon],
  );
  /** the Moon and planets show before the night is fully dark */
  const sunLimit = solarSunLimit(subject.id) ?? -18;
  const curve = useMemo(
    () => (altFn ? nightCurve(altFn, window, obs, minAlt, 5, clear, { sun: sunLimit, cloudy }) : null),
    [altFn, window, obs, minAlt, clear, sunLimit, cloudy],
  );
  // How well each part of the night suits it, with the Moon and this sky counted in.
  const showPace = useFeature("best-time");
  const showExposure = useFeature("exposure");
  const showNights = useFeature("nights");
  const showMosaics = useFeature("mosaic");
  const showList = useFeature("my-list");
  // Where it would stand high and dark, had the forecast left any of it.
  const anyway = useMemo(
    () => (altFn && cloudy && curve && !curve.windows.length ? nightCurve(altFn, window, obs, minAlt, 5, clear, { sun: sunLimit }).windows : []),
    [altFn, cloudy, curve, window, obs, minAlt, clear, sunLimit],
  );
  const night = useMemo(() => {
    if (!curve || subject.kind === "solar" || subject.ra == null || subject.dec == null) return null;
    const { ra: r, dec: d } = subject;
    const usable = cloudy ? (t: Date) => !cloudy(t) && (clear?.(t) ?? true) : clear;
    const points = nightPace({ at: (t) => fixedAltAz(r, d, eqjToHorMatrix(t, obs)), clear: usable, from: curve.start, to: curve.end, obs, sqm });
    // The best hours are part of the best window named above, where there is one.
    const high = curve.windows.length ? points.map((p) => (curve.windows.some((w) => p.t >= w.from && p.t < w.to) ? p : { ...p, pace: 0 })) : points;
    // High and dark counts, however strong the Moon: the pace then says how little it gathers.
    const stretch = bestStretch(high, 2, curve.windows.length ? 0 : undefined);
    // Its steps don't fall on the edges of that window, so it is trimmed to them.
    const shared = (w: { from: Date; to: Date }) => (stretch ? Math.min(+w.to, +stretch.to) - Math.max(+w.from, +stretch.from) : 0);
    const inside = curve.windows.filter((w) => shared(w) > 0).sort((a, b) => shared(b) - shared(a))[0];
    const best = anyway.length ? null : stretch && inside ? { ...stretch, from: stretch.from < inside.from ? inside.from : stretch.from, to: stretch.to > inside.to ? inside.to : stretch.to } : stretch;
    // With nothing left, say whether it is the sky or the visitor's own trees and roofs.
    const hidden = !best && !!horizon && !!bestStretch(nightPace({ at: (t) => fixedAltAz(r, d, eqjToHorMatrix(t, obs)), from: curve.start, to: curve.end, obs, sqm }));
    const wet = !best && !!cloudy && (anyway.length > 0 || !!bestStretch(nightPace({ at: (t) => fixedAltAz(r, d, eqjToHorMatrix(t, obs)), clear, from: curve.start, to: curve.end, obs, sqm })));
    return { points, best, hidden, wet };
  }, [curve, subject, obs, clear, horizon, sqm, cloudy, anyway]);
  const year = wallTimeIn(viewingTime, tz).year;
  const months = useMemo(
    () => (altFn && fixed && !subject.placedFor ? bestMonths(altFn, obs, tz, year, minAlt, clear) : null),
    [altFn, fixed, subject.placedFor, obs, tz, year, minAlt, clear],
  );
  const curMonth = wallTimeIn(viewingTime, tz).month - 1;
  const best = months
    ? [...months].sort((a, b) => b.meanAlt - a.meanAlt)
    : null;

  const frameLabel = `${frame.kind === "scope" ? hardware.label : frame.label} · ${
    frame.circular
      ? `${fmtAngle(frame.w)} field`
      : `${fmtAngle(frame.w)} × ${fmtAngle(frame.h)}`
  }${showMosaic ? ` · ${panels.length}-panel mosaic` : ""}`;
  const fill = big > 0 ? ratio * 100 : null;
  const availableSurveys = surveysAt(dec ?? 0);
  const tooBig = subject.body === "Moon" && body ? moonTooBig(body.diameterArcsec, frame, hardware.eyepieceFocalMm) : null;
  const sensor = sensorFor(hardware);
  const pixelUm = sensor.own ? hardware.pixelUm : 5.9;

  const tips = planTips({
    subject,
    body,
    frame,
    hardware,
    optics,
    pixelUm,
    sensorOwn: sensor.own,
    fits,
    canMosaic,
    panelCount: needed,
    big,
    barlow,
  });

  // Highest point in darkness (the overall peak can fall in daylight), and whether the meridian
  // crossing happens in the dark, when a flip matters.
  const darkPeak = useMemo(() => {
    if (!curve) return null;
    const dark = curve.points.filter((p) => p.sunAlt <= sunLimit && !p.hidden);
    if (!dark.length || dark.every((p) => p.alt < 0)) return null;
    const top = dark.reduce((a, b) => (b.alt > a.alt ? b : a));
    return top.t.getTime() === curve.peak.t.getTime() ? null : top;
  }, [curve, sunLimit]);
  // Worked out exactly for what stands still among the stars; the curve only has a point every 5 minutes.
  const transit = useMemo(() => {
    if (!curve?.transit || subject.ra == null || subject.dec == null || subject.body) return curve?.transit ?? null;
    return transitNear(subject.ra, subject.dec, curve.transit, obs);
  }, [curve, subject.ra, subject.dec, subject.body, obs]);
  const transitDark =
    !!curve?.transit &&
    (curve.points.find((p) => p.t.getTime() === curve.transit!.getTime())?.sunAlt ?? 0) <= -12;

  // Session planning: Moon near the target at its best time, meridian crossing, next 30 nights.
  const moonNear = useMemo(
    () =>
      curve && ra != null && dec != null && subject.body !== "Moon"
        ? moonSeparation(ra, dec, (darkPeak ?? curve.peak).t, obs)
        : null,
    [curve, darkPeak, ra, dec, subject.body, obs],
  );
  const firstNoon = tonightNoon(viewingTime, tz).getTime();
  const nights = useMemo(
    () =>
      altFn && subject.body !== "Moon" && !subject.placedFor
        ? upcomingNights(altFn, obs, new Date(firstNoon), 30, minAlt, clear, sunLimit)
        : null,
    [altFn, subject.body, subject.placedFor, obs, firstNoon, minAlt, clear, sunLimit],
  );
  const imaging = frame.kind !== "binoculars" && optics.kind === "imaging";
  const moonBright = !!moonNear && moonNear.illum > 0.4 && moonNear.alt > 0;
  const filterTip = filterAdvice(subject.type, imaging, bortle, moonBright);
  if (fits && ratio > 0.85 && !frame.circular && subject.kind !== "solar")
    tips.unshift("It only just fits, edge to edge. For room to crop, use a focal reducer or a slightly shorter focal length, or shoot two overlapping panels along its length.");
  if (filterTip && optics.kind !== "naked-eye") tips.push(filterTip);
  if (frame.kind === "scope" && optics.kind === "visual" && (subject.kind === "dso" || (subject.kind === "solar" && subject.body !== "Moon"))) {
    const diffuse = ["galaxy", "emission", "reflection", "snr"].includes(subject.type ?? "") || (subject.type == null && subject.kind === "dso" && big > 0);
    const ep = eyepieceFor(subject.shape?.maj ?? big, plainHardware, diffuse);
    if (ep)
      tips.push(
        `Try about ${Math.round(ep.mag)}× (${/^(8|11|18)/.test(ep.eyepieceMm < 10 ? ep.eyepieceMm.toFixed(1) : String(Math.round(ep.eyepieceMm))) ? "an" : "a"} ${ep.eyepieceMm < 10 ? ep.eyepieceMm.toFixed(1) : Math.round(ep.eyepieceMm)} mm eyepiece in your ${Math.round(plainHardware.focalLengthMm)} mm telescope, ${ep.exitPupilMm.toFixed(1)} mm exit pupil), ${ep.seeingCapped ? "and drop lower if the view looks soft" : ep.diffuseCapped ? "no higher: faint glow shows best with an exit pupil of 2 mm or more" : "then go up or down"}. ${ep.seeingCapped ? "The air rarely allows more than about 250×, even though this aperture could take " + ep.maxUseful + "× on a perfect night." : "About " + ep.maxUseful + "× is the most this aperture shows well."}`,
      );
    if ((subject.mag ?? 0) > 8 && subject.type !== "double-star")
      tips.push(
        "Faint objects show better with averted vision: look a little to one side of it. Give your eyes 20 minutes in the dark, with no white light.",
      );
  }
  if (moonNear && moonNear.alt > 0 && moonNear.illum > 0.25 && moonNear.sep < 30)
    tips.push(
      `The Moon is only ${Math.round(moonNear.sep)}° away at its best time and ${Math.round(moonNear.illum * 100)}% lit, so expect a bright sky around it.`,
    );
  // Saved on the visitor's list, with everything set here.
  const [uid, setUid] = useState<string | null>(fresh ? null : (saved?.uid ?? null));
  const record = (id: string): SavedTarget => ({
    uid: id,
    id: subject.id,
    name: saved?.name ?? subject.name,
    type: subject.type,
    ra: subject.placedFor ? null : subject.ra,
    dec: subject.placedFor ? null : subject.dec,
    mag: subject.mag,
    size: body || big <= 0 ? null : [(subject.shape?.maj ?? big) * 60, (subject.shape?.min ?? Math.min(...extent)) * 60],
    pa: frame.circular ? 0 : pa,
    frame: { ...frameRecord(frame), ...(frame.kind === "scope" && barlow !== 1 ? { barlow } : {}), ...(frame.kind === "scope" && crop >= 0 ? { crop } : {}) },
    mosaic: showMosaic ? { cols, rows, overlap } : null,
    shots: saved?.shots ?? [],
    note: saved?.note ?? "",
  });
  const setup = JSON.stringify([frame.id, frame.w, pa, showMosaic, cols, rows, overlap]);
  const [listed, setListed] = useState<string | null>(saved && !fresh && !dirty && !saved.refit ? setup : null);
  const [listFull, setListFull] = useState(false);
  /** the photos or videos worked out in the Photos step */
  const [advice, setAdvice] = useState<Shots[] | null>(null);
  const room = useMemo(
    () => {
      const mine = uid ?? "new";
      const t = { uid: mine, id: subject.id, name: subject.name, type: subject.type, ra: subject.ra, dec: subject.dec, mag: null, size: null, pa: 0, frame: null, mosaic: null, shots: [], note: "" };
      const kind = gearKind(plainHardware);
      return roomTonight(t, list.targets, list.settings, { window, obs, horizon, cloudy, flips: kind.camera && kind.equatorial, sqm });
    },
    [uid, subject, plainHardware, list, window, obs, horizon, cloudy, sqm],
  );
  const put = (extra: Partial<SavedTarget> = {}) => {
    const id = uid ?? newUid();
    if (!saveTarget({ ...record(id), ...extra })) return false;
    setUid(id);
    setListed(setup);
    return true;
  };
  const addToList = () => {
    if (!put()) setListFull(true);
  };
  const [copied, setCopied] = useState(false);
  /** shown to copy by hand where the browser doesn't allow it */
  const [copyText, setCopyText] = useState<string | null>(null);
  const copyCoords = () => {
    if (ra == null || dec == null) return;
    const text = `${subject.name}  RA ${fmtRa(ra)}  Dec ${fmtDec(dec)} (J2000${body ? `, at ${formatTime(viewingTime, tz)}` : subject.placedFor ? `, for ${subject.placedFor}` : ""})${frame.circular ? "" : `  PA ${pa}°`}`;
    const byHand = () => {
      setCopied(false);
      setCopyText(text);
    };
    if (!navigator.clipboard) return byHand();
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopyText(null);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      },
      byHand,
    );
  };

  const middle = new Date((window.darkStart.getTime() + window.darkEnd.getTime()) / 2);
  const darkest = { t: middle, alt: altFn?.(middle) ?? -90 };
  const flips = optics.kind === "imaging" && gearKind(plainHardware).equatorial;
  // The date can be changed right here, so "tonight" is only said of the coming night.
  const thatNight = choice.tonight.getTime() === firstNoon ? "tonight" : "that night";
  const windowCard = curve && (
            <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3 text-[13px]">
              {curve.windows.length ? (
                <p>
                  <span className="text-[var(--sp-good)]">
                    Best window {thatNight}:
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
                  {anyway.length
                    ? `High enough from ${anyway.map((w) => `${formatTime(w.from, tz)} to ${formatTime(w.to, tz)}`).join(", ")}, but the forecast is too bad then.`
                    : window.darkness !== "astronomical" && sunLimit === -18
                      ? `The sky never gets fully dark on this night. It is darkest around ${formatTime(darkest.t, tz)}, with ${inText(subject.name)} ${darkest.alt > 0 ? `${Math.round(darkest.alt)}° up` : "below the horizon"}.`
                      : `Not above ${minAlt}°${horizon ? " and clear of your own horizon" : ""} ${sunLimit === -18 ? "in full darkness" : "with the Sun far enough down"} ${thatNight}.`}
                </p>
              )}
              <p className="mt-0.5 text-[12px] text-[var(--sp-text-3)]">
                {darkPeak
                  ? <>{sunLimit === -18 ? "Highest in darkness" : "Highest with the Sun down"}: {Math.round(darkPeak.alt)}° at {formatTime(darkPeak.t, tz)}</>
                  : <>{curve.peak.alt < 0 ? "Below the horizon all night" : `Peaks ${Math.round(curve.peak.alt)}° at ${formatTime(curve.peak.t, tz)}`}</>}
                {!curve.windows.length && !anyway.length && minAlt > 20 && (darkPeak ?? curve.peak).alt >= 20 && window.darkness === "astronomical" ? `. Choose ≥${(darkPeak ?? curve.peak).alt >= 30 ? 30 : 20}° below the chart to plan it lower down` : ""}
                {best ? ` · best month ${MONTH_NAMES[best[0].month]}` : ""}
              </p>
              {transit && transitDark && (
                <p className="mt-0.5 text-[12px] text-[var(--sp-text-3)]">
                  Crosses the meridian (due {(dec ?? 0) > obs.latitude ? "north" : "south"}, highest) at{" "}
                  {formatTime(transit, tz)}
                  {flips && (!curve.windows.length || curve.windows.some((w) => transit > w.from && transit < w.to))
                    ? ": on an equatorial mount, plan the meridian flip around then."
                    : "."}
                </p>
              )}
              {moonNear && !body && (
                <p className="mt-0.5 text-[12px] text-[var(--sp-text-3)]">
                  When {inText(subject.name)} {/^(Pleiades|Hyades)$/.test(subject.name) ? "are" : "is"} highest, the Moon is {Math.round(moonNear.sep)}° away,{" "}
                  {Math.round(moonNear.illum * 100)}% lit,{" "}
                  {moonNear.alt > 0 ? "above" : "below"} the horizon.
                </p>
              )}
            </div>
          );

  // On the planning path this window shows one step at a time; without it, everything on one page.
  const path = usePath();
  const at = path ? (path.steps.some((x) => x.id === step) ? step : "frame") : null;
  const stepOn = (x: PlannerStep) => !at || at === x;
  // The sky photo measures itself while visible, so it is made on the first visit and then kept.
  const [framed, setFramed] = useState(stepOn("frame"));
  if (!framed && stepOn("frame")) setFramed(true);
  const [firstSetup] = useState(setup);
  /** Keep a framing that isn't on the list, so coming back to this target finds it again. */
  const stash = () => {
    if (listed === setup) onDraft(null);
    else if (fresh || dirty || setup !== firstSetup) onDraft(record(uid ?? newUid()));
  };
  // The photos just worked out go along with the target, unless it has a plan of its own already.
  const takes = at === "photos" && !!advice && !saved?.shots.length;
  const goTo = (id: StepId) => {
    if (!isPlannerStep(id)) stash();
    path?.go(id);
  };
  const next = path && at ? stepAfter(path.steps, at) : null;
  const before = path && at ? stepBefore(path.steps, at) : null;
  const onNext = () => {
    if (!next) return;
    if (next.id === "list" && (listed !== setup || takes)) {
      if (!put(takes ? { shots: advice! } : {})) return setListFull(true);
      onDraft(null);
      return path!.go("list");
    }
    goTo(next.id);
  };
  const title = useRef<HTMLHeadingElement>(null);
  const lastStep = useRef(at);
  useEffect(() => {
    if (lastStep.current === at) return;
    lastStep.current = at;
    ref.current?.scrollTo({ top: 0 });
    title.current?.focus({ preventScroll: true });
  }, [at]);
  const videoIn: PlannerStep = path?.steps.some((x) => x.id === "photos") ? "photos" : "time";
  const canExpose = showExposure && fixed && subject.kind === "dso" && subject.type !== "double-star" && frame.kind === "scope" && optics.kind === "imaging";

  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-plan-title"
      onClose={() => {
        stash();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className={`sp-sheet m-auto ${path ? "sp-sheet-path" : "w-[min(1040px,calc(100vw-24px))]"} rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]`}
    >
      <header className="sticky top-0 z-10 border-b border-[var(--sp-border)] bg-[var(--sp-panel)] px-4 py-3 sm:px-5">
        <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="sp-plan-title"
            ref={title}
            tabIndex={-1}
            className="truncate text-[18px] font-semibold tracking-[-0.01em] outline-none"
          >
            {at === "time" ? "Best time for" : at === "photos" ? "Photos of" : "Frame"} {inText(subject.name)}
          </h2>
          <p className="text-[12.5px] sm:truncate text-[var(--sp-text-3)]">
            {subject.subtitle}
            {ra != null && dec != null
              ? ` · RA ${fmtRa(ra)} · Dec ${fmtDec(dec)}${body ? ` at ${formatTime(viewingTime, tz)}` : ""}`
              : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close"
          className="sp-btn sp-btn-icon shrink-0"
        >
          <X className="size-4" aria-hidden />
        </button>
        </div>
        {at && <PathBar current={at} go={goTo} className="mt-2 -mb-1" />}
      </header>

      {framed && <div className={`${stepOn("frame") ? "grid" : "hidden"} gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]`}>
        <div className="min-w-0">
          {ra != null && dec != null ? (
            <>
              <FramingView
                ref={viewRef}
                raDeg={ra * 15}
                decDeg={dec}
                name={subject.name}
                extent={extent}
                shape={subject.shape}
                type={subject.type}
                mag={subject.mag}
                drawn={subject.drawn}
                lines={subject.lines}
                frame={frame}
                frameLabel={frameLabel}
                pa={pa}
                panels={showMosaic ? panels : undefined}
                body={body}
                others={others}
                background={view}
                survey={survey}
                orient={eyepieceView ? orient : "sky"}
                opening={speck ? "close" : "frame"}
                onPick={onFrame}
              />
              <p className="mt-1.5 text-[11px] text-[var(--sp-text-3)]">
                Drag to look around, scroll or pinch to zoom, tap a name to frame it instead.{" "}
                {body
                  ? `${startText(subject.name)} is at its true size${body.phaseFraction < 0.995 ? ", tilt and phase" : " and tilt"} for ${formatTime(viewingTime, tz)}${body.moons.length ? ", with Jupiter’s four large moons" : ""}. Photo: ${BODY_PHOTO[body.body].credit}. `
                  : ""}
                {view === "photo"
                  ? `Sky photo: ${SURVEYS[survey].credit}, via CDS Aladin Lite v${ALADIN_VERSION}.`
                  : `Star chart: real stars to magnitude 11 (Hipparcos and Tycho-2).${subject.drawn ? '' : ` The object itself is a survey photo (${SURVEYS[defaultSurvey(dec, { type: subject.type, sizeDeg: big, frameDeg: cutoutField(big), mag: subject.mag })].credit}, via CDS), or a symbol while it is small.`}`}
                {comet ? ' The dashed outline is an estimate: its size comes from how bright it should be, checked against published measurements of recent comets, and can be two or three times off. The tail points away from the Sun; a real one can bend, or be missing.' : subject.drawn && view === 'photo' ? ' The photo was taken years ago, when the asteroid was somewhere else.' : ''}
              </p>
              {subject.drawn?.kind === "comet" && subject.drawn.photo && (
                <div className="mt-2">
                  <SmallBodyPicture name={subject.name} earth={subject.drawn.earth} comet={subject.drawn.photo} />
                </div>
              )}
              {subject.drawn?.kind === "asteroid" && subject.drawn.look?.src && (
                <div className="mt-2">
                  <SmallBodyPicture name={subject.name} earth={subject.drawn.earth} asteroid={subject.drawn.look} />
                </div>
              )}
              {tailOut && !showMosaic && (
                <p role="status" className="mt-2 text-[12.5px] text-pretty text-[var(--sp-text-2)]">
                  With the head in the middle, the tail may run out of your frame. Aim a little toward {compassText(comet!.tailPa)}, or turn the camera.
                </p>
              )}
              {tooBig && (
                <p role="status" className="mt-2 rounded-lg border border-[color-mix(in_srgb,var(--sp-warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--sp-warn)_8%,transparent)] px-3 py-2 text-[12.5px] text-[var(--sp-text-2)]">
                  {tooBig}
                </p>
              )}
            </>
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-6 text-center text-[13px] text-[var(--sp-text-2)]">
              No position is available for {inText(subject.name)}.
            </div>
          )}
        </div>

        <div className="min-w-0">
          <label className="block">
            <span className="sp-label">Frame it with</span>
            <select
              className="sp-select mt-1"
              value={frame.id}
              onChange={(e) => {
                setFrameId(e.target.value);
                setMosaicOn(false);
                setGrid(null);
              }}
            >
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label} (
                  {o.circular
                    ? fmtAngle(o.w)
                    : `${fmtAngle(o.w)} × ${fmtAngle(o.h)}`}
                  )
                </option>
              ))}
            </select>
          </label>
          {frame.kind === "lens" && (
            <p className="mt-1 text-[11px] text-[var(--sp-text-3)]">
              {sensor.own
                ? "Camera lens on your camera’s sensor."
                : "On a full-frame camera (36 × 24 mm). Add your camera under Hardware to use its own sensor."}
            </p>
          )}
          {frame.kind === "photo" && (
            <p className="mt-1 text-[11px] text-pretty text-[var(--sp-text-3)]">
              The piece of sky your photo shows, at its own angle. Pick your gear here to compare, or add it to your list to shoot the same view again.
            </p>
          )}
          {frame.kind === "binoculars" && (
            <p className="mt-1 text-[11px] text-[var(--sp-text-3)]">
              A typical 10×50 shows about 6.5°; check the field printed on yours.
            </p>
          )}

          {eyepieceView && (
            <div className="mt-2.5">
              <span className="sp-label block">Show it as seen</span>
              <div className="sp-seg mt-1 flex-wrap" role="radiogroup" aria-label="View orientation">
                {(
                  [
                    ["sky", "By eye"],
                    ["mirror", "With a diagonal"],
                    ["inverted", "Newtonian / Dob"],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={orient === k} onClick={() => setOrient(k)}>
                    {l}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-[var(--sp-text-3)]">
                A star diagonal (refractors, Schmidt-Cassegrains) swaps east and west; a Newtonian turns the view upside down.
              </p>
            </div>
          )}

          {subject.body && frame.kind === "scope" && !gearKind(plainHardware).smart && (
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2.5">
              <div>
                <span className="sp-label block">Barlow lens</span>
                <div className="sp-seg mt-1" role="radiogroup" aria-label="Barlow lens">
                  {[1, ...BARLOWS].map((b) => (
                    <button key={b} type="button" role="radio" aria-checked={barlow === b} onClick={() => setBarlow(b)}>
                      {b === 1 ? "None" : `${b}×`}
                    </button>
                  ))}
                </div>
              </div>
              {optics.kind === "imaging" && plainHardware.sensorWidthPx > CROPS[0][0] && (
                <div>
                  <span className="sp-label block">Record</span>
                  <div className="sp-seg mt-1" role="radiogroup" aria-label="Part of the sensor to record">
                    {[-1, ...CROPS.keys()].map((i) => (
                      <button key={i} type="button" role="radio" aria-checked={crop === i} onClick={() => setCrop(i)}>
                        {i < 0 ? "Full sensor" : `${CROPS[i][0]} × ${CROPS[i][1]}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="w-full text-[11px] text-[var(--sp-text-3)]">
                {optics.kind === "imaging"
                  ? subject.body === "Moon"
                    ? "Without a Barlow more of the Moon fits. With one, single craters fill the picture."
                    : "Planets are tiny, so imagers enlarge them with a Barlow and record only the middle of the sensor."
                  : "A Barlow multiplies the magnification of the eyepiece you have."}
              </p>
            </div>
          )}

          {ra != null && dec != null && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {(
                <div className="sp-seg" role="radiogroup" aria-label="Background">
                  {(["photo", "chart"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={view === v}
                      onClick={() => setViewPref(v)}
                    >
                      {v === "photo" ? "Sky photo" : "Star chart"}
                    </button>
                  ))}
                </div>
              )}
              {!frame.circular && (showMosaics || showMosaic) && (
                <button
                  type="button"
                  className="sp-btn sp-btn-sm"
                  aria-pressed={showMosaic}
                  onClick={() => setMosaicOn((m) => !m)}
                >
                  <Grid3x3 className="size-3.5" aria-hidden />
                  {showMosaic
                    ? "Hide mosaic"
                    : canMosaic ? `Show ${needed}-panel mosaic` : "Plan a mosaic"}
                </button>
              )}
            </div>
          )}
          {showMosaic && (
            <fieldset className="mt-2.5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3">
              <legend className="sr-only">Mosaic</legend>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
                {(
                  [
                    ["Across", cols, (n: number) => setGrid([n, rows])],
                    ["Down", rows, (n: number) => setGrid([cols, n])],
                  ] as const
                ).map(([label, n, set]) => (
                  <div key={label} role="group" aria-label={`Panels ${label.toLowerCase()}`}>
                    <span className="sp-label block">{label}</span>
                    <div className="mt-1 flex items-center gap-1">
                      <button type="button" className="sp-btn sp-btn-icon" aria-label={`Fewer panels ${label.toLowerCase()}`} disabled={n <= 1 || (cols * rows <= 2)} onClick={() => set(n - 1)}>
                        <span aria-hidden>−</span>
                      </button>
                      <output className="sp-num w-6 text-center text-[14px]">{n}</output>
                      <button type="button" className="sp-btn sp-btn-icon" aria-label={`More panels ${label.toLowerCase()}`} disabled={n >= MAX_PANELS_PER_SIDE || (cols * rows) / n * (n + 1) > MAX_PANELS} onClick={() => set(n + 1)}>
                        <span aria-hidden>+</span>
                      </button>
                    </div>
                  </div>
                ))}
                <label className="min-w-[120px] flex-1">
                  <span className="flex items-baseline justify-between">
                    <span className="sp-label">Overlap</span>
                    <span className="sp-num text-[12.5px]">{Math.round(overlap * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    className="sp-range mt-1 w-full"
                    min={5}
                    max={50}
                    step={5}
                    value={Math.round(overlap * 100)}
                    onChange={(e) => setOverlap(Number(e.target.value) / 100)}
                    style={{ "--fill": `${((overlap * 100 - 5) / 45) * 100}%` } as React.CSSProperties}
                    aria-label="Overlap between panels, percent"
                  />
                </label>
              </div>
              <p className="mt-2 text-[12px] text-pretty text-[var(--sp-text-2)]">
                {panels.length} panels cover {fmtAngle(mosaicSpan[0])} × {fmtAngle(mosaicSpan[1])}
                {big > 0 && !fits ? (covers ? ", the whole target" : `. The whole target needs ${need[0]} × ${need[1]}`) : ""}.
                {grid && canMosaic && (grid[0] !== need[0] || grid[1] !== need[1]) && (
                  <> <button type="button" className="underline underline-offset-2" onClick={() => setGrid(null)}>Fit the target</button></>
                )}
              </p>
              {!body && (
                <details className="mt-1.5 text-[12px]">
                  <summary className="cursor-pointer text-[var(--sp-text-2)]">Position and angle of each panel</summary>
                  <div className="mt-1.5 max-h-44 overflow-auto">
                    <table className="sp-num w-full text-left text-[11.5px]">
                      <thead className="text-[var(--sp-text-3)]">
                        <tr><th className="font-normal">No.</th><th className="font-normal">RA</th><th className="font-normal">Dec</th><th className="text-right font-normal">Angle</th></tr>
                      </thead>
                      <tbody>
                        {panels.map((p, i) => (
                          <tr key={i}><td>{i + 1}</td><td>{raText(p.ra / 15)}</td><td>{decText(p.dec)}</td><td className="text-right">{angleText(p.pa, 1)}°</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </fieldset>
          )}

          <dl className="mt-2">
            <Row
              label="Field of view"
              value={
                frame.circular
                  ? fmtAngle(frame.w)
                  : `${fmtAngle(frame.w)} × ${fmtAngle(frame.h)}`
              }
            />
            {frame.kind === "scope" && optics.kind === "imaging" && (
              <>
                <Row
                  label="Pixel scale"
                  value={`${optics.scaleArcsecPerPx.toFixed(2)}″/px`}
                />
                <Row
                  label="Focal length · ratio"
                  value={`${Math.round(hardware.focalLengthMm)} mm · f/${optics.focalRatio.toFixed(1)}`}
                />
              </>
            )}
            {frame.kind === "scope" && optics.kind === "visual" && (
              <Row
                label="Magnification"
                value={`${Math.round(optics.magnification)}×`}
              />
            )}
            {frame.kind === "lens" && dec != null && frame.focalMm && (
              <Row
                label="Untracked limit at f/2.8"
                value={`≈ ${fmtSec(npfSeconds(2.8, pixelUm, frame.focalMm, dec))}`}
              />
            )}
            {body && (
              <>
                <Row
                  label="Apparent size"
                  value={fmtAngle(body.diameterArcsec / 3600)}
                />
                <Row
                  label="Lit"
                  value={`${Math.round(body.phaseFraction * 100)}%`}
                />
                <Row label="Brightness" value={`mag ${body.mag.toFixed(1).replace("-", "−")}`} />
                <Row
                  label="Distance"
                  value={
                    body.distKm < 1e6
                      ? `${Math.round(body.distKm).toLocaleString("en-US")} km`
                      : `${(body.distKm / 149597870.7).toFixed(2)} AU`
                  }
                />
                {body.ringTilt != null && (
                  <Row
                    label="Ring tilt"
                    value={`${Math.abs(body.ringTilt).toFixed(1)}°`}
                  />
                )}
              </>
            )}
            {subject.facts?.map(([k, v]) => (
              <Row key={k} label={k} value={v} />
            ))}
            {fill != null && (
              <Row
                label={fits ? "Target fills" : "Target is"}
                value={
                  fits
                    ? `${fill < 1 ? fill.toFixed(1) : Math.round(fill)}% of the frame`
                    : `${(fill / 100).toFixed(1)}× the frame`
                }
              />
            )}
            {showMosaic && (
              <Row
                label="Mosaic"
                value={`${cols} × ${rows} panels, ${Math.round(overlap * 100)}% overlap`}
              />
            )}
          </dl>
          <Terms className="mt-2" items={frameTerms({ optics, smart: gearKind(plainHardware).smart, scope: frame.kind === "scope", planet: !!subject.body, deepSky: subject.kind === "dso" && subject.type !== "double-star", circular: frame.circular, surface: !!subject.facts?.some(([k]) => k === "Surface brightness") })} />

          {!frame.circular && (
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
          {!frame.circular && optics.kind === "imaging" && <CameraTurn planned={pa} />}

          {view === "photo" && availableSurveys.length > 1 && (
            <div className="mt-3">
              <span className="sp-label block">Survey</span>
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
                    {SURVEYS[k].label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {view === "photo" && (
            <p className="mt-1.5 text-[11px] text-[var(--sp-text-3)]">
              {survey === "dss"
                ? "Best for big galaxies and nebulae. Very bright centers can look burned out."
                : survey === "panstarrs"
                  ? "Sharpest for stars, clusters and small galaxies. Faint, spread-out glow is missing."
                  : "Infrared: sees through dust, but shows little of the glow of nebulae."}
            </p>
          )}

          {tips.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-[12.5px] leading-snug text-[var(--sp-text-2)]">
              {tips.map((t) => (
                <li key={t} className="flex gap-2">
                  <span
                    className="mt-[7px] size-1 shrink-0 rounded-full bg-[var(--sp-accent-hi)]"
                    aria-hidden
                  />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          )}

          {!at && windowCard && <div className="mt-4">{windowCard}</div>}

          <div className="mt-3 flex flex-wrap items-center gap-2">
          {showList && !at && <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={addToList} disabled={listed === setup}>
            {listed === setup ? <ListChecks className="size-3.5" aria-hidden /> : <ListPlus className="size-3.5" aria-hidden />}
            {listed === setup ? "In my list" : uid ? "Save this framing" : "Add to my list"}
          </button>}
          {ra != null && dec != null && (
            <button
              type="button"
              className="sp-btn sp-btn-sm"
              onClick={copyCoords}
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden />
              ) : (
                <Copy className="size-3.5" aria-hidden />
              )}
              {copied ? (
                "Copied"
              ) : (
                <span>
                  Copy coordinates<span className="max-sm:hidden"> for your mount or capture app</span>
                </span>
              )}
            </button>
          )}
          </div>
          {listFull && !at && <p role="status" className="mt-2 text-[12px] text-[var(--sp-text-2)]">Your list is full (30 targets). Remove one to add this.</p>}
          {copyText && (
            <p className="mt-2 text-[12px] text-pretty text-[var(--sp-text-2)]" role="status">
              Your browser didn’t allow copying. Select and copy this: <span className="font-mono select-all">{copyText}</span>
            </p>
          )}
        </div>
      </div>}

      {stepOn("frame") && subject.body === "Moon" && body && optics.kind === "imaging" && !frame.circular && needed > 1 && (
        <div className="border-t border-[var(--sp-border)] p-4 sm:p-5">
          <DiskMosaicPanel name="Moon" diameterDeg={body.diameterArcsec / 3600} frame={frame} overlap={overlap} />
        </div>
      )}

      {stepOn(videoIn) && videoIn === "photos" && body && altFn && frame.kind === "scope" && (
        <PlanetVideo name={subject.name} body={body} alt={altFn} curve={curve} viewingTime={viewingTime} hardware={hardware} optics={optics} tz={tz}
          planned={(saved?.shots ?? []).some((x) => x.filter === VIDEO)} onPlan={showList ? (shots) => put({ shots }) : undefined} onAdvice={setAdvice} />
      )}

      {at === "time" && (
        <div className="space-y-3 p-4 sm:p-5">
          <NightPicker {...choice} viewingTime={viewingTime} tz={tz} showTime={false} className="-ml-1.5" />
          {windowCard || <p className="text-[13px] text-[var(--sp-text-2)]">No position is available for {inText(subject.name)}, so there are no times to show.</p>}
        </div>
      )}
      {at === "photos" && (body ? frame.kind !== "scope" : !canExpose) && (
        <div className="p-4 sm:p-5">
          <p className="max-w-[60ch] text-[13.5px] text-pretty text-[var(--sp-text-2)]">
            This is worked out for your telescope, and you are framing with {frame.kind === "photo" ? "your photo" : (/lens/.test(frame.label) ? "the " : "") + frame.label.charAt(0).toLowerCase() + frame.label.slice(1)}. Switch to your telescope to see it, or go on to the next step.
          </p>
          {options.some((o) => o.id === "scope") && <button type="button" className="sp-btn sp-btn-sm mt-3" onClick={() => { setFrameId("scope"); setMosaicOn(false); setGrid(null); }}>Use my telescope</button>}
        </div>
      )}

      {stepOn("time") && night && showPace && (
        <section aria-labelledby="sp-plan-pace" className="border-t border-[var(--sp-border)] p-4 sm:p-5">
          <h3 id="sp-plan-pace" className="text-[14px] font-semibold">
            Best time {thatNight}
          </h3>
          <p className="mt-0.5 mb-2 max-w-[70ch] text-[13px] text-pretty text-[var(--sp-text-2)]">
            {night.best ? (
              <>
                {night.best.to.getTime() - night.best.from.getTime() > 115 * 60000 ? "Best 2 hours" : "Best time"}: <span className="sp-num font-medium text-[var(--sp-text)]">{formatTime(night.best.from, tz)} to {formatTime(night.best.to, tz)}</span>
                {night.best.pace >= 0.9
                  ? ", about as good as your sky gets."
                  : optics.kind === "imaging"
                    ? `. An hour of photos then is worth about ${Math.round(night.best.pace * 60)} minutes in ideal conditions: straight overhead, with no Moon.`
                    : `, at ${Math.round(night.best.pace * 100)}% of the best your sky can offer.`}
                {night.best.moonUp ? ` The Moon is up during it${night.best.pace < 0.35 ? ", so a Moon-free night does much better" : ""}.` : ""}
              </>
            ) : (
              night.wet
                ? `The forecast is too bad for ${inText(subject.name)} on this night. Another night in the chart below may do.`
                : night.hidden
                ? `Your horizon hides ${inText(subject.name)} for all the time it would be well placed ${thatNight}.`
                : `${startText(subject.name)} never stands high enough in a dark enough sky ${thatNight}.${!body && (subject.type === "globular" || subject.type === "open-cluster" || subject.type === "double-star") && darkest.alt >= minAlt ? ` It is bright enough to try anyway around ${formatTime(darkest.t, tz)}, against a brighter sky.` : ""}`
            )}
          </p>
          <PaceChart points={night.points} best={night.best} now={viewingTime} tz={tz} />
          <p className="mt-1 max-w-[80ch] text-[11px] text-pretty text-[var(--sp-text-3)]">
            100% is a target straight overhead in full darkness without the Moon, under your own light pollution ({sqm.toFixed(1)} magnitudes per square arcsecond). Height, twilight and moonlight bring it down. Worked out for clear air{optics.kind === "imaging" ? " and photos without a filter; narrowband filters lose far less to the Moon" : ""}. {cloudy ? "Hours with clouds, strong gusts or rain in the forecast count as zero." : "The forecast doesn’t reach this night, so clouds are not in it."}
          </p>
        </section>
      )}

      {stepOn("photos") && canExpose && (
        <ExposurePlan
          key={subject.id}
          subject={subject}
          hardware={hardware}
          sky={night?.best?.sky ?? sqm}
          darkSky={sqm}
          moonUp={!!night?.best?.moonUp}
          nights={nights}
          panels={showMosaic ? panels.length : 1}
          planned={saved?.shots ?? []}
          room={night?.best || night?.wet || night?.hidden ? room : { sec: 0, why: room.why ?? "bright" }}
          gapSec={list.settings.gapSec}
          wet={!!night?.wet}
          gear={gear}
          onShots={(shots) => put({ shots })}
          onAdvice={setAdvice}
          onProject={(goal) => !!startProject({ id: subject.id, name: saved?.name ?? subject.name, goals: [goal], today: dateKeyIn(new Date(firstNoon), tz) })}
        />
      )}

      {stepOn("time") && nights && showNights && (
        <section
          aria-labelledby="sp-plan-nights"
          className="border-t border-[var(--sp-border)] p-4 sm:p-5"
        >
          <h3 id="sp-plan-nights" className="text-[14px] font-semibold">
            {choice.tonight.getTime() === firstNoon ? "Next 30 nights" : "The 30 nights from this one"}
          </h3>
          <p className="mb-2 text-[11.5px] text-[var(--sp-text-3)]">
            {body
              ? `Hours between dusk and dawn with ${inText(subject.name)} above ${minAlt}°. Moonlight doesn’t matter to it.`
              : `Hours of full darkness with ${inText(subject.name)} above ${minAlt}°. Bright bars are Moon-free time (Moon down or under 10% lit).`}{" "}
            Tap a bar to plan that night.
          </p>
          <NightsChart nights={nights} tz={tz} moon={!body} onNight={choice.onNight} />
        </section>
      )}

      {stepOn("time") && videoIn === "time" && body && altFn && frame.kind === "scope" && (
        <PlanetVideo name={subject.name} body={body} alt={altFn} curve={curve} viewingTime={viewingTime} hardware={hardware} optics={optics} tz={tz}
          planned={(saved?.shots ?? []).some((x) => x.filter === VIDEO)} onPlan={showList ? (shots) => put({ shots }) : undefined} onAdvice={setAdvice} />
      )}

      {stepOn("time") && curve && (
        <div className="grid gap-4 border-t border-[var(--sp-border)] p-4 sm:p-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <section aria-labelledby="sp-plan-alt">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 id="sp-plan-alt" className="text-[14px] font-semibold">
                Altitude {thatNight}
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
              your minimum altitude{horizon?.length ? " and clear of your horizon. The dotted part of the line is behind your trees or roofs" : ""}.
            </p>
          </section>
          {months && showNights && (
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
      {at && listFull && <p role="status" className="px-4 pb-3 text-[12.5px] text-[var(--sp-text-2)] sm:px-5">Your list is full (30 targets). Remove one to add this.</p>}
      {at && (
        <PathFooter
          back={before && { label: before.id === "target" ? "Target" : before.label, onClick: () => goTo(before.id) }}
          next={next && { label: next.id === "list" && (listed !== setup || takes) ? (uid ? "Save and see the night" : takes ? "Add with these photos" : "Add to my list") : next.next, onClick: onNext }}
        >
          {showList && next?.id !== "list" && (
            <button type="button" className="sp-btn" onClick={addToList} disabled={listed === setup} aria-label={listed === setup ? "In my list" : uid ? "Save this framing" : "Add to my list"}>
              {listed === setup ? <ListChecks className="size-4" aria-hidden /> : <ListPlus className="size-4" aria-hidden />}
              <span className="max-sm:hidden">{listed === setup ? "In my list" : uid ? "Save this framing" : "Add to my list"}</span>
            </button>
          )}
        </PathFooter>
      )}
    </dialog>
  );
}

function NightsChart({ nights: all, tz, moon, onNight }: { nights: NightSummary[]; tz: string; /** moonlight matters to this target */ moon: boolean; onNight: (noon: Date) => void }) {
  const nights = moon ? all : all.map((n) => ({ ...n, moonFreeHours: n.darkHours }));
  const max = Math.max(4, ...nights.map((n) => n.darkHours));
  const bestFree = Math.max(...nights.map((n) => n.moonFreeHours));
  const label = (d: Date) =>
    new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(d);
  // Runs of good nights (at least 80% of the best Moon-free time, and an hour or more).
  const good = (n: NightSummary) => n.moonFreeHours >= Math.max(1, bestFree * 0.8);
  const runs: { from: NightSummary; to: NightSummary; hours: number }[] = [];
  for (const n of nights) {
    const last = runs.at(-1);
    if (!good(n)) continue;
    const prev = nights[nights.indexOf(n) - 1];
    if (last && prev && last.to === prev) {
      last.to = n;
      last.hours = Math.min(last.hours, n.moonFreeHours);
    } else runs.push({ from: n, to: n, hours: n.moonFreeHours });
  }
  const text = (n: NightSummary) =>
    moon
      ? `${label(n.noon)}: ${n.darkHours.toFixed(1)} h dark and high, ${n.moonFreeHours.toFixed(1)} h of it Moon-free · Moon ${Math.round(n.moonIllum * 100)}% lit`
      : `${label(n.noon)}: ${n.darkHours.toFixed(1)} h high enough after dusk`;
  const runText = runs
    .slice(0, 3)
    .map((r) => `${label(r.from.noon)}${r.to !== r.from ? `–${label(r.to.noon)}` : ""} (${r.hours.toFixed(1)} h or more)`)
    .join(", ");
  return (
    <div>
      <div
        className="flex h-[84px] items-end gap-[1px] sm:gap-[3px]"
        role="group"
        aria-label="Pick a night"
      >
        {nights.map((n, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onNight(n.noon)}
            aria-current={i === 0 ? "date" : undefined}
            className="relative flex h-full min-w-0 flex-1 cursor-pointer flex-col justify-end rounded-t-[2px] hover:bg-[var(--sp-panel-2)]"
            aria-label={text(n)}
            title={text(n)}
          >
            <div
              className="w-full rounded-t-[2px]"
              style={{
                height: `${(Math.max(0, n.darkHours - n.moonFreeHours) / max) * 100}%`,
                background: "color-mix(in srgb, #4f86f7 30%, var(--sp-panel-2))",
              }}
            />
            <div
              className="w-full"
              style={{
                height: `${(n.moonFreeHours / max) * 100}%`,
                background: "#4f86f7",
                borderRadius: n.darkHours === n.moonFreeHours ? "2px 2px 0 0" : 0,
              }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-[var(--sp-text-3)]">
        <span>{label(nights[0].noon)}</span>
        <span>{label(nights[Math.floor(nights.length / 2)].noon)}</span>
        <span>{label(nights[nights.length - 1].noon)}</span>
      </div>
      <p className="mt-1.5 text-[12px] text-[var(--sp-text-2)]">
        {runs.length
          ? `Best ${moon ? "Moon-free " : ""}nights: ${runText}.`
          : nights.every((n) => n.darkHours === 0)
            ? `It is never this high in ${moon ? "full darkness" : "the dark"} in these 30 nights.`
            : bestFree > 0
              ? `Under an hour ${moon ? "of Moon-free time " : ""}a night in these 30 nights.`
            : "No Moon-free dark time with it this high in these 30 nights."}
      </p>
    </div>
  );
}

/** Short, specific advice for this target with the chosen frame. Numbers come from the readouts above. */
function planTips({
  subject,
  body,
  frame,
  hardware,
  optics,
  pixelUm,
  sensorOwn,
  fits,
  canMosaic,
  panelCount,
  big,
  barlow: fitted,
}: {
  subject: PlanSubject;
  body: SolarView | null;
  frame: FrameOption;
  hardware: Hardware;
  optics: OpticsReadout;
  pixelUm: number;
  sensorOwn: boolean;
  fits: boolean;
  canMosaic: boolean;
  panelCount: number;
  big: number;
  /** power of the Barlow being tried; the hardware and optics already include it */
  barlow: number;
}): string[] {
  const out: string[] = [];
  const name = subject.name;
  if (body && subject.body !== "Moon") {
    if (frame.kind === "scope" && optics.kind === "imaging") {
      const px = body.diameterArcsec / optics.scaleArcsecPerPx;
      out.push(
        `${fitted > 1 ? `With the ${fitted}× Barlow` : "At your focal length"} the disk is about ${px < 10 ? px.toFixed(1) : Math.round(px)} pixels across.`,
      );
      if (gearKind(hardware).smart) {
        out.push("Planets stay tiny in a smart telescope, and it takes no Barlow to enlarge them. It is at its best on nebulae, galaxies, star clusters and the Moon. For planets, a longer telescope with a small video camera does far better.");
        return out;
      }
      // Advice starts from the bare telescope, then checks the Barlow being tried against it.
      const bare = optics.focalRatio / fitted;
      const { target, barlow } = planetaryFRatio(hardware.pixelUm, bare);
      const pick = barlow > 1.4 ? (BARLOWS.find((b) => b >= barlow * 0.85) ?? 5) : 1;
      if (fitted > 1 && (fitted >= barlow * 0.7 || pick === 1))
        out.push(
          fitted > Math.max(1, barlow) * 1.5
            ? `f/${optics.focalRatio.toFixed(0)} is past what ${hardware.pixelUm} µm pixels need (about f/${Math.round(target)}): the planet gets bigger and dimmer, not sharper.`
            : `f/${optics.focalRatio.toFixed(0)} suits ${hardware.pixelUm} µm pixels well for fine detail (the usual aim is about f/${Math.round(target)}). Record short video, then stack the sharpest frames.`,
        );
      else if (pick > 1)
        out.push(
          `For fine detail, planetary imagers sample at about f/${Math.round(target)} with ${hardware.pixelUm} µm pixels (5 × the pixel size). A ${pick}× Barlow gets you to f/${(bare * pick).toFixed(0)}. Record short video with a small region of interest, then stack the sharpest frames.`,
        );
      const use = fitted > 1 ? fitted : pick;
      const lim = subject.body
        ? rotationLimitSec(
            subject.body,
            body.diameterArcsec,
            (optics.scaleArcsecPerPx * fitted) / use,
          )
        : null;
      if (lim != null && lim < 600)
        out.push(
          `${name} turns quickly: keep each capture under about ${fmtSec(lim)}${use > 1 ? " with that Barlow" : ""}, or derotate longer runs (for example in WinJUPOS).`,
        );
    } else if (frame.kind === "scope" && optics.kind === "visual") {
      const asMoon = (body.diameterArcsec * optics.magnification) / 60 / 31;
      out.push(
        `At ${Math.round(optics.magnification)}× it looks ${asMoon >= 1 ? `${asMoon.toFixed(1)}× as wide as` : `about ${Math.round(asMoon * 100)}% as wide as`} the full Moon does to the naked eye.`,
      );
      out.push(
        "Detail comes and goes with the air: stay at the eyepiece for the steady moments. It is steadier the higher it is.",
      );
    } else
      out.push(
        `${name} is a point of light at this scale; a telescope shows its disk.`,
      );
    if (body.moons.length) {
      const shown = body.moons.filter((m) => !m.hidden).length;
      out.push(
        `${shown === 4 ? "All four large moons are" : shown === 1 ? "One of the four large moons is" : `${shown} of the four large moons are`} beside the disk at this time${optics.kind !== "naked-eye" && body.moons.some((m) => m.transit) ? "; one is crossing in front of it, so look for its shadow too" : ""}. They show in binoculars held steady.`,
      );
    }
    if (body.ringTilt != null && Math.abs(body.ringTilt) < 4)
      out.push(
        "The rings are nearly edge-on around this date, so they look like a thin line or vanish.",
      );
    return out;
  }
  if (subject.body === "Moon" && body) {
    out.push(
      body.phaseFraction > 0.95
        ? "Near full the Moon looks flat; the most relief is along the terminator a few days either side of first or last quarter."
        : "The craters with the most relief sit along the terminator, the line between light and dark.",
    );
    if (optics.kind === "imaging") out.push(
      "It is very bright: use short exposures at low gain, and expose so the brightest areas don’t clip.",
    );
    return out;
  }
  if (!fits && canMosaic)
    out.push(
      `It is bigger than this frame: show the ${panelCount}-panel mosaic, or pick a shorter lens from the list.`,
    );
  else if (!fits && !frame.circular)
    out.push(
      panelCount > MAX_PANELS
        ? "Far bigger than this frame: pick a camera lens from the list."
        : "It fills this frame edge to edge, with no room to crop: pick a shorter lens from the list, or plan a mosaic.",
    );
  else if (!fits)
    out.push("Bigger than this field of view: pick a wider option from the list.");
  if (
    fits &&
    big > 0 &&
    frame.kind === "scope" &&
    big < Math.min(frame.w, frame.h) * 0.12
  )
    out.push(
      optics.kind === "imaging"
        ? smallTargetTip(optics, subject.type)
        : "It is small in this view: a shorter eyepiece (more magnification) shows it larger.",
    );
  if (frame.kind === "lens")
    out.push(
      `On a fixed tripod, keep exposures under the untracked limit above (NPF rule, ${pixelUm} µm pixels${sensorOwn ? "" : " assumed"}); a star tracker lets you go much longer.`,
    );
  if (
    subject.kind === "star" &&
    frame.kind === "scope" &&
    optics.kind === "imaging"
  )
    out.push(
      "A bright star like this is good to focus on: use a Bahtinov mask, then move to your target.",
    );
  return out;
}
