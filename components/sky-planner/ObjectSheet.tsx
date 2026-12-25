"use client";
// Pop-up card for an object tapped in the sky: Wikipedia lead image and summary, how hard it is to
// photograph, how rare a good view is from here, and a flair saying why it is visible right now
// (or why not, and when). Native <dialog>: focus trap, Esc and backdrop close come for free.
import { nightWord } from "@/lib/astronomy/time";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Camera,
  Check,
  Clock,
  Crosshair,
  ExternalLink,
  Frame,
  Gem,
  RotateCw,
  X, ListChecks, ListPlus } from "lucide-react";
import type { ObjectInfo } from "@/app/api/object-info/route";
import { BODY_PHOTO } from "@/lib/astronomy/body-photos";
import { displayId, SOLAR_SYSTEM, TYPE_LABEL } from "@/lib/astronomy/catalog";
import {
  eyeNote,
  imagingDifficulty,
  rarity,
  visibilityNow,
  type Grade,
  type VisibilityContext,
} from "@/lib/astronomy/insights";
import { aboutTarget } from "@/lib/astronomy/about";
import type { ScoredTarget } from "@/lib/astronomy/scoring";
import { CONSTELLATION_FACTS } from "@/lib/astronomy/sky-index";
import { ObjectPicture } from "./ObjectPicture";

type Load =
  | { state: "loading" }
  | { state: "ok"; info: ObjectInfo }
  /** no article about it: common for the fainter catalogue objects */
  | { state: "none" }
  | { state: "error"; message: string };

export function GradeChip({
  icon,
  title,
  grade,
}: {
  icon: React.ReactNode;
  title: string;
  grade: Grade;
}) {
  return (
    <div
      className="flex min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-[color-mix(in_srgb,var(--sp-bg)_78%,transparent)] px-2.5 py-1.5 backdrop-blur-md"
      title={grade.note}
    >
      <span className="text-[var(--sp-text-2)]">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[10px] tracking-[0.08em] text-[var(--sp-text-3)] uppercase">
          {title}
        </span>
        <span className="flex items-center gap-1.5 text-[12.5px] font-medium">
          {grade.label}
          <span className="flex gap-[3px] max-[400px]:sr-only" aria-label={`${grade.level} of 5`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <span
                key={i}
                className="size-[5px] rounded-full"
                style={{
                  background:
                    i <= grade.level
                      ? "var(--sp-accent-hi)"
                      : "var(--sp-border-strong)",
                }}
              />
            ))}
          </span>
        </span>
      </span>
    </div>
  );
}

export function ObjectSheet({
  target,
  ctx,
  onClose,
  onCenter,
  onPlan,
  listed,
  onList,
}: {
  target: ScoredTarget;
  ctx: VisibilityContext;
  onClose: () => void;
  onCenter: () => void;
  onPlan: () => void;
  /** already on the visitor's list */
  listed: boolean;
  /** add it, or open the list when it is there */
  /** missing when the visitor hid the list */
  onList?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    // A stale response (card closed, or retried) is ignored rather than aborted: aborting surfaces a
    // harmless AbortError in the Next.js dev overlay, and the response is small and cached anyway.
    let stale = false;
    fetch(`/api/object-info?id=${encodeURIComponent(target.id)}`)
      .then(async (r) => {
        const j = (await r.json()) as ObjectInfo & { error?: string };
        if (r.status === 404) {
          if (!stale) setLoad({ state: "none" });
          return;
        }
        if (!r.ok || j.error) throw new Error(j.error ?? `HTTP ${r.status}`);
        if (!stale) setLoad({ state: "ok", info: j });
      })
      .catch((e: unknown) => {
        if (!stale)
          setLoad({
            state: "error",
            message: e instanceof Error ? e.message : "Could not load",
          });
      });
    return () => {
      stale = true;
    };
  }, [target.id, attempt]);

  const diff = imagingDifficulty(target, ctx.setup);
  const rare = rarity(target, ctx.latitude);
  const vis = visibilityNow(target, ctx);
  const info = load.state === "ok" ? load.info : null;
  const solar = SOLAR_SYSTEM.find((s) => s.id === target.id);
  const photo = solar ? BODY_PHOTO[solar.body] : null;

  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-obj-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="sp-sheet m-auto w-[min(440px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]"
    >
      {/* Sticks to the top, so a long card can always be closed. */}
      <div className="sticky top-0 z-10 flex h-0 justify-end">
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close"
          className="sp-btn sp-btn-icon mt-3 mr-3 shrink-0 backdrop-blur-md"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--sp-panel-2)]">
        {photo ? (
          // The whole disk, clear of the edges and of the chips above it.
          <div className="absolute inset-0 bg-[#04060c]">
            <div className="absolute inset-x-4 top-[58px] bottom-3 min-[440px]:top-14">
              <Image
                src={photo.card ?? photo.src}
                alt={`${target.name}, photographed by a spacecraft`}
                fill
                unoptimized
                className="object-contain"
                priority
              />
            </div>
          </div>
        ) : (
          <ObjectPicture target={target} wiki={info?.image ?? null} loading={load.state === "loading"} />
        )}
        <div
          className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent"
          aria-hidden
        />
        <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2 pr-10">
          {ctx.imaging && (
            <GradeChip
              icon={<Camera className="size-3.5" aria-hidden />}
              title="To photograph"
              grade={diff}
            />
          )}
          <GradeChip
            icon={<Gem className="size-3.5" aria-hidden />}
            title="Rarity"
            grade={rare}
          />
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div
          className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5"
          style={{
            borderColor: vis.visible
              ? "color-mix(in srgb, var(--sp-good) 40%, transparent)"
              : "color-mix(in srgb, var(--sp-warn) 40%, transparent)",
            background: vis.visible
              ? "color-mix(in srgb, var(--sp-good) 9%, transparent)"
              : "color-mix(in srgb, var(--sp-warn) 8%, transparent)",
          }}
        >
          <span
            className="mt-0.5"
            style={{ color: vis.visible ? "var(--sp-good)" : "var(--sp-warn)" }}
          >
            {vis.visible ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Clock className="size-4" aria-hidden />
            )}
          </span>
          <div className="min-w-0 text-[13px]">
            <p className="font-medium">
              {vis.visible
                ? `Why you can see it ${nightWord(ctx.window.darkStart, ctx.tz, ctx.now) === "tonight" ? "now" : "then"}: ${vis.headline.charAt(0).toLowerCase()}${vis.headline.slice(1)}`
                : vis.headline}
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--sp-text-2)]">
              {vis.details.join(" · ")}
              {vis.when && (
                <>
                  <br />
                  <span className="text-[var(--sp-text)]">When: </span>
                  {vis.when}
                </>
              )}
            </p>
          </div>
        </div>

        <h2
          id="sp-obj-title"
          className="mt-4 text-[19px] font-semibold tracking-[-0.01em]"
        >
          {target.name}
        </h2>
        <p className="text-[12.5px] text-[var(--sp-text-3)]">
          {target.type === "moon"
            ? "Earth’s satellite"
            : (target.label ?? TYPE_LABEL[target.type])}
          {target.constellation ? ` in ${CONSTELLATION_FACTS.get(target.constellation)?.name ?? target.constellation}` : ""}
          {target.name !== displayId(target.id) &&
          target.type !== "planet" &&
          target.type !== "moon"
            ? ` · ${displayId(target.id)}`
            : ""}
        </p>

        <div className="mt-3 min-h-[60px] text-[13.5px] leading-relaxed text-[var(--sp-text-2)]">
          {load.state === "loading" && (
            <div className="space-y-2" aria-busy="true">
              <div className="sp-skeleton h-3 w-full rounded" />
              <div className="sp-skeleton h-3 w-11/12 rounded" />
              <div className="sp-skeleton h-3 w-4/5 rounded" />
            </div>
          )}
          {info && <p className="line-clamp-6">{info.extract}</p>}
          {load.state === "none" && <p>{aboutTarget(target)}</p>}
          {load.state === "error" && (
            <p className="flex items-center gap-2">
              Couldn’t load the Wikipedia summary ({load.message}).
              <button
                type="button"
                className="sp-btn sp-btn-sm"
                onClick={() => (
                  setLoad({ state: "loading" }),
                  setAttempt((a) => a + 1)
                )}
              >
                <RotateCw className="size-3.5" aria-hidden /> Retry
              </button>
            </p>
          )}
        </div>
        <p className="mt-2 text-[11.5px] text-[var(--sp-text-3)]">
          {ctx.imaging ? diff.note : eyeNote(target, ctx.optics)}
        </p>
        {photo && (
          <p className="mt-2 text-[11.5px] text-[var(--sp-text-3)]">
            Photo:{" "}
            <a href={photo.source} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              {photo.credit}
            </a>
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-3 max-sm:flex-row-reverse">
          {info ? (
            <a
              href={info.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[12px] text-[var(--sp-text-3)] underline-offset-2 hover:text-[var(--sp-text-2)] hover:underline"
            >
              From Wikipedia (CC BY-SA){" "}
              <ExternalLink className="size-3" aria-hidden />
            </a>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap gap-1.5 max-sm:w-full max-sm:*:flex-1">
            {onList && <button
              type="button"
              className="sp-btn sp-btn-sm"
              onClick={() => {
                if (listed) ref.current?.close();
                onList();
              }}
            >
              {listed ? <ListChecks className="size-3.5" aria-hidden /> : <ListPlus className="size-3.5" aria-hidden />}
              {listed ? "In my list" : "Add to my list"}
            </button>}
            <button
              type="button"
              className="sp-btn sp-btn-sm sp-btn-primary"
              onClick={() => {
                ref.current?.close();
                onPlan();
              }}
            >
              <Frame className="size-3.5" aria-hidden />
              Plan framing
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-sm"
              disabled={target.altNow < -5}
              onClick={() => {
                onCenter();
                ref.current?.close();
              }}
            >
              <Crosshair className="size-3.5" aria-hidden />
              Center in sky
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
