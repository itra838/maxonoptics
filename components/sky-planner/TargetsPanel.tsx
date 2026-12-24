"use client";
import { useMemo, useRef, useState } from "react";
import { displayId, TYPE_LABEL } from "@/lib/astronomy/catalog";
import { telescopeLimitingMag } from "@/lib/astronomy/optics";
import {
  visibilityNow,
  type Visibility,
  type VisibilityContext,
} from "@/lib/astronomy/insights";
import { bestOf, type ScoredTarget } from "@/lib/astronomy/scoring";
import { formatTime } from "@/lib/astronomy/time";
import type { TargetType } from "@/lib/astronomy/types";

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

/** Brightness limits for "All targets" (12,000+ objects): "gear" = what this setup can show. */
const LIMITS = ["gear", "8", "10", "12", "14", "any"] as const;
type Limit = (typeof LIMITS)[number];
const PAGE = 60;

export function TargetsPanel({
  targets,
  selectedId,
  tz,
  ctx,
  onSelect,
  onOpen,
}: {
  targets: ScoredTarget[];
  selectedId: string | null;
  tz: string;
  ctx: VisibilityContext;
  onSelect: (t: ScoredTarget) => void;
  /** Double-click: open the object pop-up */
  onOpen: (t: ScoredTarget) => void;
}) {
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState<View>("best");
  const [limit, setLimit] = useState<Limit>("gear");
  const [shown, setShown] = useState(PAGE);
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
    () => targets.filter((t) => !f.types || f.types.includes(t.type)),
    [targets, f],
  );
  // "All targets": everything in the catalogue (to the brightness limit), visible-now first,
  // each with why-not and when. Shown a page at a time.
  const all = useMemo(
    () =>
      view === "best"
        ? []
        : typed
            .filter((t) => t.type === "planet" || t.type === "moon" || (t.magKnown === false ? limit === "any" : t.mag <= maxMag))
            .sort(
              (a, b) =>
                Number(vis.get(b.id)!.visible) - Number(vis.get(a.id)!.visible) ||
                b.score - a.score,
            ),
    [view, typed, limit, maxMag, vis],
  );
  const list = view === "best" ? bestOf(typed, 30) : all.slice(0, shown);
  const visibleCount = all.filter((t) => vis.get(t.id)!.visible).length;
  return (
    <section
      aria-labelledby="sp-targets-h"
      className="sp-panel flex min-h-0 flex-col"
      data-tour="targets"
    >
      <div className="flex flex-col gap-2.5 border-b border-[var(--sp-border)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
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
                ["best", "Tonight’s best"],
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
                className="relative pb-1 text-[14px] font-semibold transition-colors duration-150"
                style={{
                  color: view === id ? "var(--sp-text)" : "var(--sp-text-3)",
                }}
              >
                {label}
                <span
                  aria-hidden
                  className="absolute inset-x-0 -bottom-[13px] h-[2px] rounded-full transition-opacity duration-150"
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
            className="sp-seg self-start"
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
                className="!h-6 !px-2 !text-[12px]"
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
                className="h-6 rounded-md border border-[var(--sp-border)] bg-[var(--sp-panel)] px-1.5 text-[12px] text-[var(--sp-text)]"
              >
                {LIMITS.map((l) => (
                  <option key={l} value={l}>
                    {l === "gear"
                      ? `To mag ${gearMag} (your gear)`
                      : l === "any"
                        ? "Any, incl. uncatalogued"
                        : `To mag ${l}`}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <ol
        className="min-h-0 flex-1 touch-manipulation overflow-y-auto p-1.5 select-none"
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
                  <span className="block truncate text-[14px] font-medium">
                    {t.name}
                    {t.name !== displayId(t.id) &&
                      t.type !== "planet" &&
                      t.type !== "moon" && (
                        <span className="ml-1.5 text-[12px] font-normal text-[var(--sp-text-3)]">
                          {displayId(t.id)}
                        </span>
                      )}
                  </span>
                  {view === "all" ? (
                    <>
                      <span
                        className="flex items-center gap-1.5 truncate text-[12px]"
                        style={{
                          color: v.visible
                            ? "var(--sp-good)"
                            : "var(--sp-text-2)",
                        }}
                      >
                        <span
                          aria-hidden
                          className="size-1.5 shrink-0 rounded-full"
                          style={{
                            background: v.visible
                              ? "var(--sp-good)"
                              : "var(--sp-warn)",
                          }}
                        />
                        <span className="truncate">
                          {v.visible
                            ? `Visible now · ${Math.round(t.altNow)}° up`
                            : v.headline}
                        </span>
                      </span>
                      {!v.visible && v.when && (
                        <span className="block truncate pl-3 text-[11.5px] text-[var(--sp-text-3)]">
                          {v.when}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="block truncate text-[12px] text-[var(--sp-text-2)]">
                      {t.label ?? TYPE_LABEL[t.type]}
                      {t.constellation ? ` · ${t.constellation}` : ""} ·{" "}
                      <span className="sp-num">
                        {up ? `${Math.round(t.altNow)}° up` : "below horizon"}
                      </span>
                      {t.maxAlt > 0 && (
                        <span className="sp-num">
                          {" "}
                          · best {formatTime(t.bestTime, tz)}
                        </span>
                      )}
                    </span>
                  )}
                </span>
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
              </button>
            </li>
          );
        })}
        {view === "all" && all.length > shown && (
          <li className="p-1.5">
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE * 2)}
              className="h-8 w-full rounded-lg border border-[var(--sp-border)] text-[12.5px] text-[var(--sp-text-2)] transition-colors duration-150 hover:text-[var(--sp-text)]"
            >
              Show more ({(all.length - shown).toLocaleString("en-US")} left)
            </button>
          </li>
        )}
        {!list.length && (
          <li className="px-3 py-6 text-center text-[13px] text-[var(--sp-text-3)]">
            Nothing in this group is up tonight. Try another filter.
          </li>
        )}
      </ol>
    </section>
  );
}
