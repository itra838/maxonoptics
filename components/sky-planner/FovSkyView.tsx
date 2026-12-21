"use client";
// Real survey imagery around a target (Aladin Lite) with the user's camera frame or eyepiece circle
// drawn on top. Pan by dragging, zoom with the wheel or the buttons; position angle rotates the frame.
import { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Expand,
  Loader2,
  Minus,
  Plus,
  RotateCw,
} from "lucide-react";
import { frameCorners } from "@/lib/astronomy/visibility";
import {
  loadAladin,
  SURVEYS,
  type AladinApi,
  type AladinCatalog,
  type AladinInstance,
  type AladinOverlay,
  type SurveyKey,
} from "@/lib/sky-planner/aladin";

export interface FovFrame {
  w: number;
  h: number;
  circular: boolean;
}

export function FovSkyView({
  raDeg,
  decDeg,
  name,
  sizeArcmin,
  frame,
  frameLabel,
  pa,
  survey,
}: {
  raDeg: number;
  decDeg: number;
  name: string;
  sizeArcmin: [number, number];
  frame: FovFrame | null;
  frameLabel: string;
  pa: number;
  survey: SurveyKey;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{
    A: AladinApi;
    al: AladinInstance;
    ov: AladinOverlay;
    labels: AladinCatalog;
  } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  const fitFov = () => {
    const f = frame ? Math.hypot(frame.w, frame.h) : 0;
    return Math.min(
      60,
      Math.max(0.25, f * 1.5, (Math.max(...sizeArcmin) / 60) * 2.2),
    );
  };

  // Create the viewer once per target.
  useEffect(() => {
    let dead = false;
    const el = host.current;
    if (!el) return;
    loadAladin()
      .then((A) => {
        if (dead || !host.current) return;
        const al = A.aladin(host.current, {
          survey: SURVEYS[survey].id,
          fov: fitFov(),
          target: `${raDeg} ${decDeg}`,
          cooFrame: "ICRSd",
          showReticle: false,
          showZoomControl: false,
          showFullscreenControl: false,
          showLayersControl: false,
          showGotoControl: false,
          showShareControl: false,
          showSimbadPointerControl: false,
          showCooGridControl: false,
          showSettingsControl: false,
          showProjectionControl: false,
          showFrame: false,
          showFov: false,
          showCooLocation: false,
          showStatusBar: false,
          showContextMenu: false,
        });
        const ov = A.graphicOverlay({ color: "#4f86f7", lineWidth: 2 });
        al.addOverlay(ov);
        const labels = A.catalog({
          name: "labels",
          sourceSize: 1,
          color: "rgba(0,0,0,0)",
          displayLabel: true,
          labelColumn: "name",
          labelColor: "#e6ecff",
          labelFont: "12px system-ui, sans-serif",
        });
        al.addCatalog(labels);
        api.current = { A, al, ov, labels };
        setState("ready");
        // The dialog is still animating open when Aladin measures itself; re-fit once laid out.
        requestAnimationFrame(() =>
          setTimeout(() => api.current?.al.setFoV(fitFov()), 300),
        );
      })
      .catch(() => !dead && setState("error"));
    return () => {
      dead = true;
      api.current = null;
      el.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raDeg, decDeg, attempt]);

  // Redraw overlays when the frame, rotation or object changes.
  useEffect(() => {
    const a = api.current;
    if (!a || state !== "ready") return;
    a.ov.removeAll();
    a.labels.removeAll();
    const objR = Math.max(...sizeArcmin) / 120;
    if (objR > 0.005)
      a.ov.add(
        a.A.circle(raDeg, decDeg, objR, {
          color: "rgba(255,255,255,0.55)",
          lineWidth: 1,
        }),
      );
    if (frame) {
      if (frame.circular)
        a.ov.add(
          a.A.circle(raDeg, decDeg, frame.w / 2, {
            color: "#4f86f7",
            lineWidth: 2,
          }),
        );
      else
        a.ov.add(
          a.A.polygon(frameCorners(raDeg, decDeg, frame.w, frame.h, pa), {
            color: "#4f86f7",
            lineWidth: 2,
          }),
        );
    }
    a.labels.addSources([
      a.A.source(raDeg, decDeg + Math.max(objR, 0.01) * 1.15, { name }),
    ]);
  }, [state, raDeg, decDeg, frame, pa, name, sizeArcmin]);

  useEffect(() => {
    const a = api.current;
    if (a && state === "ready") a.al.setBaseImageLayer(SURVEYS[survey].id);
  }, [survey, state]);

  const recenter = () => {
    const a = api.current;
    if (!a) return;
    a.al.gotoRaDec(raDeg, decDeg);
    a.al.setFoV(fitFov());
  };
  function control(act: "in" | "out" | "center" | "full") {
    if (act === "in") api.current?.al.increaseZoom();
    else if (act === "out") api.current?.al.decreaseZoom();
    else if (act === "center") recenter();
    else fullscreen();
  }
  const fullscreen = () => {
    const el = wrap.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  return (
    <div
      ref={wrap}
      className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--sp-border)] bg-black [&:fullscreen]:aspect-auto [&:fullscreen]:rounded-none"
    >
      <div
        ref={host}
        className="absolute inset-0"
        style={{ position: "absolute", width: "100%", height: "100%" }}
        aria-label={`Sky survey image around ${name}`}
        role="img"
      />
      {state !== "ready" && (
        <div className="absolute inset-0 grid place-items-center text-[12.5px] text-[var(--sp-text-2)]">
          {state === "loading" ? (
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Loading
              sky survey…
            </span>
          ) : (
            <span className="flex flex-col items-center gap-2 text-center">
              Couldn’t load the sky survey image.
              <button
                type="button"
                className="sp-btn sp-btn-sm"
                onClick={() => (setState("loading"), setAttempt((n) => n + 1))}
              >
                <RotateCw className="size-3.5" aria-hidden /> Retry
              </button>
            </span>
          )}
        </div>
      )}
      {state === "ready" && (
        <>
          <div className="absolute top-2 right-2 flex flex-col gap-1">
            {[
              { icon: Plus, label: "Zoom in", act: "in" as const },
              { icon: Minus, label: "Zoom out", act: "out" as const },
              {
                icon: Crosshair,
                label: "Re-centre on target",
                act: "center" as const,
              },
              { icon: Expand, label: "Full screen", act: "full" as const },
            ].map(({ icon: Icon, label, act }) => (
              <button
                key={label}
                type="button"
                onClick={() => control(act)}
                aria-label={label}
                title={label}
                className="sp-btn sp-btn-sm !size-8 !p-0 backdrop-blur-md"
              >
                <Icon className="size-3.5" aria-hidden />
              </button>
            ))}
          </div>
          {frame && (
            <span className="pointer-events-none absolute top-2 left-2 max-w-[70%] truncate rounded-md bg-black/55 px-2 py-1 text-[11px] text-[#cfe0ff] backdrop-blur-sm">
              {frameLabel}
            </span>
          )}
        </>
      )}
    </div>
  );
}
