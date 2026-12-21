"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAnimationFrame, useInView, useReducedMotion } from "framer-motion";
import { Image as ImageIcon, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

/* A sphere of images that turns. You can grab it and spin it, and it carries
   on by itself afterwards.

   Places on the sphere come from a Fibonacci spiral so panels are evenly spaced
   from pole to equator. Every panel stands tangential, back to the center:
   rotateY(lon) rotateX(-lat) translateZ(radius). Depth-based opacity runs
   directly on DOM refs each frame (no React re-renders per frame).

   If fewer than 56 images are supplied, uploaded images repeat evenly across
   the sphere slots so it always reads as a cohesive body; when empty, subtle
   dark-glass placeholder tiles show ready for the owner to upload images. */

const TOTAL_SLOTS = 56;
const RADIUS = 250;
const TILE_WIDTH = 62;
const TILE_HEIGHT = 82;
const TEMPO = 7; // deg / sec
const TILT_START = -14;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const RAD = Math.PI / 180;

const SPHERE_COORDS = Array.from({ length: TOTAL_SLOTS }, (_, i) => {
  const y = 1 - (i / (TOTAL_SLOTS - 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const angle = GOLDEN * i;
  const x = Math.cos(angle) * r;
  const z = Math.sin(angle) * r;
  return {
    x,
    y,
    z,
    lon: (Math.atan2(x, z) * 180) / Math.PI,
    lat: (Math.asin(y) * 180) / Math.PI,
  };
});

export interface GlobeImageSphereProps {
  /** Resolved image URLs uploaded by the owner (can be 0..N; repeats smoothly to fill sphere). */
  images?: string[];
  /** Owner edit button support (hidden from normal visitors). */
  isOwner?: boolean;
  onManageImages?: () => void;
  className?: string;
}

export function GlobeImageSphere({
  images = [],
  isOwner = false,
  onManageImages,
  className,
}: GlobeImageSphereProps) {
  const reduced = !!useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const sphereRef = useRef<HTMLDivElement>(null);
  const sheetsRef = useRef<(HTMLDivElement | null)[]>([]);
  const turn = useRef(-25);
  const tilt = useRef(TILT_START);
  const swing = useRef(0);
  const dragging = useRef(false);
  const [grabbing, setGrabbing] = useState(false);
  const [scale, setScale] = useState(0.88);

  const validImages = useMemo(() => images.filter(Boolean), [images]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      setScale(Math.min(0.95, w / 620, h / 600));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const inView = useInView(stageRef, { amount: 0.05 });

  useAnimationFrame((_, delta) => {
    if (!inView) return;
    const dt = Math.min(delta, 50) / 1000;
    if (!reduced) {
      if (dragging.current) {
        // Pointer updates rotation directly while dragging.
      } else if (Math.abs(swing.current) > TEMPO) {
        turn.current += swing.current * dt;
        swing.current += (TEMPO - swing.current) * Math.min(1, dt * 1.6);
      } else {
        turn.current += TEMPO * dt;
        swing.current = TEMPO;
      }
    }

    const s = sphereRef.current;
    if (s) {
      s.style.transform = `rotateX(${tilt.current}deg) rotateY(${turn.current}deg)`;
    }

    const sy = Math.sin(turn.current * RAD);
    const cy = Math.cos(turn.current * RAD);
    const sx = Math.sin(tilt.current * RAD);
    const cx = Math.cos(tilt.current * RAD);
    for (let i = 0; i < SPHERE_COORDS.length; i++) {
      const p = SPHERE_COORDS[i];
      const zy = -p.x * sy + p.z * cy;
      const depth = p.y * sx + zy * cx;
      const el = sheetsRef.current[i];
      if (!el) continue;
      const n = (depth + 1) / 2;
      el.style.opacity = String(0.1 + 0.9 * n * Math.sqrt(n));
    }
  });

  const marker = useRef({ x: 0, y: 0, time: 0 });

  const onPointerDown = (e: React.PointerEvent) => {
    if (reduced) return;
    dragging.current = true;
    setGrabbing(true);
    marker.current = { x: e.clientX, y: e.clientY, time: performance.now() };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const dx = e.clientX - marker.current.x;
    const dy = e.clientY - marker.current.y;
    const dt = Math.max(8, performance.now() - marker.current.time);
    turn.current += dx * 0.32;
    tilt.current = Math.max(-52, Math.min(52, tilt.current - dy * 0.22));
    swing.current = (dx * 0.32 * 1000) / dt;
    marker.current = { x: e.clientX, y: e.clientY, time: performance.now() };
  };

  const onPointerUp = () => {
    dragging.current = false;
    setGrabbing(false);
    swing.current = Math.max(-900, Math.min(900, swing.current));
  };

  return (
    <div className={cn("relative w-full select-none", className)}>
      <div
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative flex h-[clamp(340px,46vw,520px)] w-full touch-none items-center justify-center overflow-hidden"
        style={{
          perspective: "1400px",
          cursor: reduced ? "default" : grabbing ? "grabbing" : "grab",
        }}
      >
        <div
          style={{
            transform: `scale(${scale})`,
            transformStyle: "preserve-3d",
          }}
        >
          <div
            ref={sphereRef}
            style={{
              transformStyle: "preserve-3d",
              transform: `rotateX(${TILT_START}deg) rotateY(-25deg)`,
              width: 1,
              height: 1,
            }}
          >
            {SPHERE_COORDS.map((p, i) => {
              const imgSrc =
                validImages.length > 0
                  ? validImages[i % validImages.length]
                  : "";
              const isCherryTint = i % 5 === 0;
              return (
                <div
                  key={i}
                  ref={(el) => {
                    sheetsRef.current[i] = el;
                  }}
                  className={cn(
                    "absolute overflow-hidden rounded-[8px] border shadow-sm",
                    imgSrc
                      ? "border-white/25 bg-[#121216]"
                      : isCherryTint
                        ? "border-cherry/55 bg-[linear-gradient(155deg,rgba(210,4,45,0.42),rgba(11,11,13,0.92))]"
                        : "border-butter/30 bg-[linear-gradient(155deg,rgba(255,244,184,0.16),rgba(18,18,22,0.94))]",
                  )}
                  style={{
                    width: TILE_WIDTH,
                    height: TILE_HEIGHT,
                    left: -TILE_WIDTH / 2,
                    top: -TILE_HEIGHT / 2,
                    transform: `rotateY(${p.lon}deg) rotateX(${-p.lat}deg) translateZ(${RADIUS}px)`,
                  }}
                >
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt=""
                      aria-hidden
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full select-none object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-butter/45">
                      <ImageIcon className="h-4 w-4" />
                      <span className="text-[8px] font-bold tracking-wider uppercase text-white/40">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtle hint below sphere */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-center">
        <span className="rounded-full border border-white/20 bg-black px-3 py-1 text-[11px] font-semibold text-white/70">
          {validImages.length > 0
            ? `Drag to spin · ${validImages.length} image${validImages.length === 1 ? "" : "s"} in sphere`
            : "Drag to spin · Upload your images in Owner Mode"}
        </span>

        {isOwner && onManageImages && (
          <button
            type="button"
            onClick={onManageImages}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-butter px-3.5 py-1 text-xs font-extrabold text-ink shadow-md transition hover:bg-white"
          >
            <Upload className="h-3.5 w-3.5 text-cherry" />
            Upload Sphere Images
          </button>
        )}
      </div>
    </div>
  );
}

export default GlobeImageSphere;
