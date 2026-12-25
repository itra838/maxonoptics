"use client";
import { useMemo, useRef, useState } from "react";
import { displayId, TYPE_LABEL } from "@/lib/astronomy/catalog";
import { SlidersHorizontal } from "lucide-react";
import { numberIn } from "@/lib/astronomy/openngc";
import { fieldOfView, telescopeLimitingMag } from "@/lib/astronomy/optics";
import {
  visibilityNow,
  type Visibility,
  type VisibilityContext,
} from "@/lib/astronomy/insights";
import { bestOf, type ScoredTarget } from "@/lib/astronomy/scoring";
import { formatTime, nightWord } from "@/lib/astronomy/time";
import { CONSTELLATION_FACTS } from "@/lib/astronomy/sky-index";
import type { TargetType } from "@/lib/astronomy/types";
import { useFeature } from "@/lib/sky-planner/features";
import type { Observer } from "astronomy-engine";
import { CometRows } from "./CometRows";
import {
  CATALOGUES,
  constellationsOf,
  FITS,
  HOURS,
  isFiltered,
  matches,
  MOON,
  NO_FILTER,
  SIZES,
  SORTS,
  sortTargets,
  SURFACE,
  surfaceBrightness,
  type SortId,
  type TargetFilter,
} from "@/lib/sky-planner/target-filter";

const FILTERS: { id: string; label: string; types: TargetType[] | null }[] = [
  { id: "all", label: "All", types: null },
  {
    id: "neb",
    label: "Nebulae",
    types: ["emission", "planetary", "reflection", "snr", "nebula", "dark-nebula"],
  },
  { id: "gal", label: "Galaxies", types: ["galaxy"] },
  {
    id: "clu",
    label: "Clusters",
    types: ["open-cluster", "globular", "star-cloud", "double-star"],
  },
  { id: "sol", label: "Planets", types: ["planet", "moon"] },
];

type View = "best" | "all";

/** Brightness limits for "All targets" (about 15,000 objects): "gear" = what this setup can show. */
const LIMITS = ["gear", "8", "10", "12", "14", "any"] as const;
type Limit = (typeof LIMITS)[number];
const PAGE = 60;

const PICK =
  "h-7 w-full min-w-0 rounded-md border pointer-coarse:h-9 pointer-coarse:text-[16px] border-[var(--sp-border)] bg-[var(--sp-panel)] px-1.5 text-[12px] text-[var(--sp-text)]";

function Pick({ label, value, onChange, children, on, bare }: { label: string; bare?: boolean; value: string | number; onChange: (v: string) => void; children: React.ReactNode; on?: boolean }) {
  return (
    <label className={`block min-w-0 text-[11.5px] ${bare ? "min-w-[128px] flex-1" : ""} text-[var(--sp-text-3)]`}>
      <span className={bare ? "sr-only" : "mb-0.5 block"}>{label}</span>
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} className={PICK} style={on ? { borderColor: "var(--sp-accent)" } : undefined}>
        {children}
      </select>
    </label>
  );
}

/** What the chosen order goes by, shown in place of the score. */
function sortText(t: ScoredTarget, by: SortId, tz: string): string | null {
  switch (by) {
    case "alt":
      return `${Math.round(t.altNow)}°`;
    case "time":
      return t.maxAlt > 0 ? formatTime(t.bestTime, tz) : "–";
    case "hours":
      return `${t.hoursUp.toFixed(1)} h`;
    case "mag":
      return t.magKnown === false ? "–" : t.mag.toFixed(1);
    case "sb": {
      const sb = surfaceBrightness(t);
      return sb == null ? "–" : sb.toFixed(1);
    }
    case "size":
      return t.sizeKnown === false ? "–" : t.sizeArcmin[0] >= 60 ? `${(t.sizeArcmin[0] / 60).toFixed(1)}°` : t.sizeArcmin[0] >= 1 ? `${t.sizeArcmin[0].toFixed(t.sizeArcmin[0] < 10 ? 1 : 0)}′` : `${Math.round(t.sizeArcmin[0] * 60)}″`;
    case "moon":
      return `${Math.round(t.moonSepDeg)}°`;
    default:
      return null;
  }
}

export function TargetsPanel({
  targets,
  selectedId,
  tz,
  ctx,
  obs,
  reach,
  onVisitor,
  onSelect,
  onOpen,
}: {
  targets: ScoredTarget[];
  selectedId: string | null;
  tz: string;
  ctx: VisibilityContext;
  obs: Observer;
  /** faintest comet or asteroid worth listing */
  reach: number;
  /** open a comet or asteroid by id */
  onVisitor: (id: string) => void;
  /** Click or tap: select it (on phones this also opens the pop-up) */
  onSelect: (t: ScoredTarget) => void;
  /** Double-click: open the object pop-up */
  onOpen: (t: ScoredTarget) => void;
}) {
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState<View>("best");
  // null = not chosen: what this gear can show, or a whole catalogue once one is picked.
  const [picked, setLimit] = useState<Limit | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [narrow, setNarrow] = useState<TargetFilter>(NO_FILTER);
  const [sort, setSort] = useState<SortId>("score");
  const [more, setMore] = useState(false);
  // Hiding the extra filters also lifts them, so nothing narrows the list out of sight.
  const extra = useFeature("target-filters");
  const by: TargetFilter = useMemo(() => (extra ? narrow : { ...NO_FILTER, con: narrow.con }), [extra, narrow]);
  const showComets = useFeature("comets");
  const limit: Limit = picked ?? (by.cat ? "any" : "gear");
  const order = extra ? sort : "score";
  const set = (p: Partial<TargetFilter>) => {
    setNarrow((n) => ({ ...n, ...p }));
    setShown(PAGE);
  };
  const frame = ctx.optics.kind === "naked-eye" ? null : fieldOfView(ctx.optics);
  // Faintest magnitude worth listing for this gear: naked eye about 6, else the aperture's reach
  // less 1.5 (extended objects fade well before stars do). A rule of thumb.
  const gearMag =
    ctx.optics.kind === "naked-eye"
      ? 6
      : ctx.imaging
        ? 14 // stacked exposures reach far fainter than the eye
        : Math.round(telescopeLimitingMag(ctx.apertureMm) - 1.5);
  const maxMag = limit === "gear" ? gearMag : limit === "any" ? Infinity : Number(limit);
  // Selecting can resize the detail card above and shift this list between the two clicks of a
  // double-click, so the row from the first click is the one that opens.
  const pressed = useRef<ScoredTarget | null>(null);
  const f = FILTERS.find((x) => x.id === filter)!;
  const vis = useMemo(
    () =>
      new Map<string, Visibility>(
        targets.map((t) => [t.id, visibilityNow(t, ctx)]),
      ),
    [targets, ctx],
  );
  const typed = useMemo(
    () =>
      targets.filter(
        (t) =>
          (!f.types || f.types.includes(t.type)) && matches(t, by, frame),
      ),
    // The frame is worked out afresh each time; its numbers decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [targets, f, by, frame?.w, frame?.h],
  );
  const cons = useMemo(() => constellationsOf(targets), [targets]);
  const active = isFiltered(by);
  const unlisted = limit === "any";
  // "All targets": everything in the catalogue (to the brightness limit), visible-now first,
  // each with why-not and when. Shown a page at a time.
  const all = useMemo(
    () =>
      view === "best"
        ? []
        : typed
            .filter((t) => t.type === "planet" || t.type === "moon" || (t.magKnown === false ? unlisted : t.mag <= maxMag)),
    [view, typed, unlisted, maxMag],
  );
  const ordered = useMemo(
    () =>
      order !== "score"
        ? sortTargets(all, order)
        : [...all].sort(
            (a, b) =>
              Number(vis.get(b.id)!.visible) - Number(vis.get(a.id)!.visible) ||
              b.score - a.score,
          ),
    [all, order, vis],
  );
  // The showpieces, or the best of whatever a constellation or catalogue leaves.
  const best = useMemo(() => {
    if (view !== "best") return [];
    const pool = by.con || by.cat ? typed.filter((t) => t.magKnown !== false || by.cat).slice(0, 30) : bestOf(typed, 30);
    return order === "score" ? pool : sortTargets(pool, order);
  }, [view, typed, by, order]);
  const list = view === "best" ? best : ordered.slice(0, shown);
  // What a filter or an order leaves out for its brightness, or for want of one.
  const left = active > 0 || order !== "score" ? typed.length - (view === "best" ? list.length : all.length) : 0;
  const visibleCount = all.filter((t) => vis.get(t.id)!.visible).length;
  return (
    <section
      aria-labelledby="sp-targets-h"
      className="sp-panel flex min-h-0 flex-col"
      data-tour="targets"
    >
      <div className="flex flex-col gap-2.5 border-b border-[var(--sp-border)] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h2 id="sp-targets-h" className="sr-only">
            Targets
          </h2>
          <div
            className="flex items-center gap-4"
            role="tablist"
            aria-label="Target lists"
          >
            {(
              [
                ["best", nightWord(ctx.window.darkStart, tz) === "tonight" ? "Tonight’s best" : "Best that night"],
                ["all", "All targets"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                onClick={() => {
                  setView(id);
                  setShown(PAGE);
                }}
                className="relative pb-1 text-[14px] font-semibold whitespace-nowrap pointer-coarse:py-2 transition-colors duration-150"
                style={{
                  color: view === id ? "var(--sp-text)" : "var(--sp-text-3)",
                }}
              >
                {label}
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-[2px] rounded-full transition-opacity duration-150"
                  style={{
                    background: "var(--sp-accent)",
                    opacity: view === id ? 1 : 0,
                  }}
                />
              </button>
            ))}
          </div>
          {view === "all" && (
            <span className="sp-num text-[11.5px] text-[var(--sp-text-3)]">
              {visibleCount.toLocaleString("en-US")}/{all.length.toLocaleString("en-US")} visible now
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="sp-seg sp-seg-sm self-start"
            role="radiogroup"
            aria-label="Filter targets"
          >
            {FILTERS.map((x) => (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={filter === x.id}
                onClick={() => {
                  setFilter(x.id);
                  setShown(PAGE);
                }}
              >
                {x.label}
              </button>
            ))}
          </div>
          {view === "all" && (
            <label className="flex items-center gap-1.5 text-[12px] text-[var(--sp-text-2)]">
              <span>Brightness</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(e.target.value as Limit);
                  setShown(PAGE);
                }}
                className="h-6 rounded-md border pointer-coarse:h-9 pointer-coarse:text-[16px] border-[var(--sp-border)] bg-[var(--sp-panel)] px-1.5 text-[12px] text-[var(--sp-text)]"
              >
                {LIMITS.map((l) => (
                  <option key={l} value={l}>
                    {l === "gear"
                      ? `To mag ${gearMag} (your gear)`
                      : l === "any"
                        ? "Any, incl. unlisted"
                        : `To mag ${l}`}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Pick bare label="Constellation" value={by.con} on={!!by.con} onChange={(con) => set({ con })}>
            <option value="">All constellations</option>
            {cons.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Pick>
          {extra && (
            <>
              <Pick bare label="Sort by" value={sort} on={sort !== "score"} onChange={(v) => setSort(v as SortId)}>
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>Sort: {s.label}</option>
                ))}
              </Pick>
              <button type="button" className="sp-btn sp-btn-sm" aria-expanded={more} aria-controls="sp-more-filters" onClick={() => setMore((m) => !m)}>
                <SlidersHorizontal className="size-3.5" aria-hidden />
                Filters{active - (by.con ? 1 : 0) > 0 ? <span className="sp-num"> {active - (by.con ? 1 : 0)}</span> : null}
              </button>
            </>
          )}
        </div>
        {extra && more && (
          <div id="sp-more-filters" className="sp-fade-in grid grid-cols-2 gap-2">
            <Pick label="Catalog" value={by.cat} on={!!by.cat} onChange={(cat) => {
                setLimit(null);
                set({ cat: cat as TargetFilter["cat"] });
              }}>
              <option value="">All catalogs</option>
              {CATALOGUES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </Pick>
            <Pick label="Size in the sky" value={by.size} on={!!by.size} onChange={(size) => set({ size: size as TargetFilter["size"] })}>
              <option value="">Any size</option>
              {SIZES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </Pick>
            <Pick label="Surface brightness" value={by.sb} on={!!by.sb} onChange={(v) => set({ sb: Number(v) })}>
              <option value={0}>Any</option>
              {SURFACE.map((s) => (
                <option key={s} value={s}>{s === 20 ? "20 or brighter (easy)" : s === 24 ? "24 or brighter (faint)" : `${s} or brighter`}</option>
              ))}
            </Pick>
            <Pick label="Above 30° in the dark" value={by.hours} on={!!by.hours} onChange={(v) => set({ hours: Number(v) })}>
              <option value={0}>Any time</option>
              {HOURS.map((h) => (
                <option key={h} value={h}>{h === 1 ? "1 hour or more" : `${h} hours or more`}</option>
              ))}
            </Pick>
            <Pick label="Away from the Moon" value={by.moon} on={!!by.moon} onChange={(v) => set({ moon: Number(v) })}>
              <option value={0}>Any distance</option>
              {MOON.map((m) => (
                <option key={m} value={m}>{m}° or more</option>
              ))}
            </Pick>
            {frame && (
              <Pick label={ctx.imaging ? "In my camera’s frame" : "In my eyepiece"} value={by.fit} on={!!by.fit} onChange={(fit) => set({ fit: fit as TargetFilter["fit"] })}>
                <option value="">Any</option>
                {FITS.filter((x) => ctx.imaging || x.id !== "mosaic").map((x) => (
                  <option key={x.id} value={x.id}>{x.label.replace("my frame", "it")}</option>
                ))}
              </Pick>
            )}
          </div>
        )}
        {left > 0 && (
          <p className="flex items-baseline justify-between gap-2 text-[12px] text-[var(--sp-text-3)]">
            <span>
              {view === "best" ? (
                <>Only the best <span className="sp-num">{list.length}</span> are shown here.</>
              ) : (
                <><span className="sp-num">{left.toLocaleString("en-US")}</span> more {left === 1 ? "is" : "are"} fainter or {left === 1 ? "has" : "have"} no listed brightness.</>
              )}
            </span>
            <button
              type="button"
              className="shrink-0 underline underline-offset-2 pointer-coarse:py-2"
              onClick={() => {
                setView("all");
                setLimit("any");
                setShown(PAGE);
              }}
            >
              {view === "best" ? "See all" : "Add them"}
            </button>
          </p>
        )}
        {active > 0 && (
          <p className="flex items-baseline justify-between gap-2 text-[12px] text-[var(--sp-text-3)]">
            <span className="sp-num">{(view === "best" && left > 0 ? typed.length : view === "best" ? list.length : all.length).toLocaleString("en-US")} match</span>
            <button type="button" className="underline underline-offset-2 pointer-coarse:py-2" onClick={() => set(NO_FILTER)}>Clear filters</button>
          </p>
        )}
      </div>
      <ol
        className={`touch-manipulation p-1.5 select-none overflow-y-auto ${extra && more ? "max-h-[420px] shrink-0" : "min-h-0 flex-1"}`}
        onDoubleClick={() => pressed.current && onOpen(pressed.current)}
      >
        {list.map((t, i) => {
          const sel = t.id === selectedId;
          const up = t.altNow > 0;
          const v = vis.get(t.id)!;
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={(e) => {
                  if (e.detail > 1) return;
                  pressed.current = t;
                  onSelect(t);
                }}
                title="Double-click for details"
                aria-current={sel ? "true" : undefined}
                className="grid w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150"
                style={{
                  borderColor: sel ? "var(--sp-accent)" : "transparent",
                  background: sel ? "var(--sp-accent-soft)" : undefined,
                }}
              >
                <span className="sp-num text-[12px] text-[var(--sp-text-3)]">
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium">
                    {t.name}
                    {t.type !== "planet" &&
                      t.type !== "moon" &&
                      t.name.replace(/\s/g, "") !== ((by.cat && numberIn(t.id, by.cat)) || displayId(t.id)).replace(/\s/g, "") && (
                        <span className="ml-1.5 inline-block text-[12px] font-normal text-[var(--sp-text-3)]">
                          {(by.cat && numberIn(t.id, by.cat)) || displayId(t.id)}
                        </span>
                      )}
                  </span>
                  {view === "all" ? (
                    <>
                      <span
                        className="flex items-baseline gap-1.5 text-[12px]"
                        style={{
                          color: v.visible
                            ? "var(--sp-good)"
                            : "var(--sp-text-2)",
                        }}
                      >
                        <span
                          aria-hidden
                          className="size-1.5 shrink-0 -translate-y-px rounded-full"
                          style={{
                            background: v.visible
                              ? "var(--sp-good)"
                              : "var(--sp-warn)",
                          }}
                        />
                        <span className="min-w-0">
                          {v.visible
                            ? `Visible now · ${Math.round(t.altNow)}° up`
                            : v.headline}
                        </span>
                      </span>
                      {!v.visible && v.when && (
                        <span className="block pl-3 text-[11.5px] text-[var(--sp-text-3)]">
                          {v.when}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="block text-[12px] text-[var(--sp-text-2)]">
                      {t.label ?? TYPE_LABEL[t.type]}
                      {t.constellation ? ` · ${CONSTELLATION_FACTS.get(t.constellation)?.name ?? t.constellation}` : ""}
                      <span className="sp-num block">
                        {up ? `${Math.round(t.altNow)}° up` : "below horizon"}
                        {t.maxAlt > 0 && ` · best ${formatTime(t.bestTime, tz)}`}
                      </span>
                    </span>
                  )}
                </span>
                {order !== "score" && sortText(t, order, tz) ? (
                  <span className="sp-num text-right text-[13px] whitespace-nowrap text-[var(--sp-text-2)]">{sortText(t, order, tz)}</span>
                ) : (
                <span className="flex flex-col items-end gap-1">
                  <span
                    className="sp-num text-[14px] font-semibold"
                    style={{
                      color:
                        t.score >= 70 ? "var(--sp-text)" : "var(--sp-text-2)",
                    }}
                  >
                    {t.score}
                  </span>
                  <span
                    className="block h-[3px] w-10 overflow-hidden rounded-full bg-[var(--sp-border-strong)]"
                    aria-hidden
                  >
                    <span
                      className="block h-full rounded-full bg-[var(--sp-accent-hi)]"
                      style={{ width: `${t.score}%` }}
                    />
                  </span>
                </span>
                )}
              </button>
            </li>
          );
        })}
        {view === "all" && all.length > shown && (
          <li className="p-1.5">
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE * 2)}
              className="h-8 w-full rounded-lg border pointer-coarse:h-11 border-[var(--sp-border)] text-[12.5px] text-[var(--sp-text-2)] transition-colors duration-150 hover:text-[var(--sp-text)]"
            >
              Show more ({(all.length - shown).toLocaleString("en-US")} left)
            </button>
          </li>
        )}
        {filter === "sol" && showComets && !active && <CometRows time={ctx.viewingTime} obs={obs} reach={reach} onOpen={onVisitor} />}
        {!list.length && (
          <li className="px-3 py-6 text-center text-[13px] text-[var(--sp-text-3)]">
            {active > 0 ? left > 0 ? "Nothing here in the brightness range chosen." : "Nothing matches these filters. Clear one to see more." : "Nothing in this group is up in this night. Try another filter."}
          </li>
        )}
      </ol>
    </section>
  );
}
