import { EFFECTS_CONFIG } from "@/config/effects";

export interface ShatterOptions {
  /** Viewport X coordinate of the click/tap origin */
  originX: number;
  /** Viewport Y coordinate of the click/tap origin */
  originY: number;
  /** DOM element representing the currently visible section/hero to shatter */
  sourceEl: HTMLElement | null;
  /** Called right after the crack phase begins (once overlay covers screen) so the next section is already revealed underneath */
  onRevealNext: () => void;
  /** Allow owner settings toggle override */
  enabled?: boolean;
}

interface Pt {
  x: number;
  y: number;
}

interface ShardPoly {
  points: Pt[];
  centroid: Pt;
  ring: number;
}

let isShattering = false;

/**
 * Checks whether the user prefers reduced motion.
 */
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Builds ~34–42 irregular, sharp triangular/quad glass shards radiating organically
 * from (ox, oy) across the entire viewport (W x H). Zero grid look, guaranteed full coverage.
 */
function buildRadialShards(
  W: number,
  H: number,
  ox: number,
  oy: number,
): { shards: ShardPoly[]; crackSegments: Array<[Pt, Pt]> } {
  const maxDist = Math.hypot(
    Math.max(ox, W - ox),
    Math.max(oy, H - oy),
  ) * 1.18;

  // 12–14 irregular radial spokes around the click point
  const spokeCount = 13;
  const angles: number[] = [];
  const baseStep = (Math.PI * 2) / spokeCount;
  for (let i = 0; i < spokeCount; i++) {
    angles.push(i * baseStep + (Math.random() - 0.5) * baseStep * 0.42);
  }
  angles.sort((a, b) => a - b);

  // 3 concentric jittered rings -> ~39 sharp irregular polygons (triangles + quads)
  const ringRatios = [0.22, 0.52, 1.0];
  const rings: Pt[][] = [];

  for (let rIdx = 0; rIdx < ringRatios.length; rIdx++) {
    const ringPts: Pt[] = [];
    for (let i = 0; i < spokeCount; i++) {
      const a = angles[i] + (Math.random() - 0.5) * 0.08 * (rIdx + 1);
      const jitter =
        rIdx === ringRatios.length - 1
          ? 1.08 + Math.random() * 0.14
          : ringRatios[rIdx] * (0.76 + Math.random() * 0.48);
      const dist = maxDist * jitter;
      ringPts.push({
        x: ox + Math.cos(a) * dist,
        y: oy + Math.sin(a) * dist,
      });
    }
    rings.push(ringPts);
  }

  const origin: Pt = { x: ox, y: oy };
  const shards: ShardPoly[] = [];
  const crackSegments: Array<[Pt, Pt]> = [];

  const avgPt = (pts: Pt[]): Pt => ({
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  });

  // Inner ring: sharp triangles meeting at exact impact point
  for (let i = 0; i < spokeCount; i++) {
    const next = (i + 1) % spokeCount;
    const p1 = rings[0][i];
    const p2 = rings[0][next];
    shards.push({
      points: [origin, p1, p2],
      centroid: avgPt([origin, p1, p2]),
      ring: 0,
    });
    crackSegments.push([origin, p1]);
    crackSegments.push([p1, p2]);
  }

  // Outer rings: irregular jagged quads (some split into crisp triangles for sharper look)
  for (let r = 0; r < ringRatios.length - 1; r++) {
    for (let i = 0; i < spokeCount; i++) {
      const next = (i + 1) % spokeCount;
      const a = rings[r][i];
      const b = rings[r][next];
      const c = rings[r + 1][next];
      const d = rings[r + 1][i];

      crackSegments.push([a, d]);
      if (r === 0) crackSegments.push([c, d]);

      // Randomly fracture a few ring quads diagonally for extra natural shard sharpness
      if (Math.random() < 0.28 && shards.length < EFFECTS_CONFIG.MAX_SHARDS - 1) {
        if (Math.random() < 0.5) {
          shards.push({ points: [a, b, c], centroid: avgPt([a, b, c]), ring: r + 1 });
          shards.push({ points: [a, c, d], centroid: avgPt([a, c, d]), ring: r + 1 });
          crackSegments.push([a, c]);
        } else {
          shards.push({ points: [a, b, d], centroid: avgPt([a, b, d]), ring: r + 1 });
          shards.push({ points: [b, c, d], centroid: avgPt([b, c, d]), ring: r + 1 });
          crackSegments.push([b, d]);
        }
      } else {
        shards.push({
          points: [a, b, c, d],
          centroid: avgPt([a, b, c, d]),
          ring: r + 1,
        });
      }
    }
  }

  // Add subtle short secondary hairlines branching off main spokes near impact
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.random() * spokeCount);
    const start = {
      x: ox + (rings[0][idx].x - ox) * (0.4 + Math.random() * 0.45),
      y: oy + (rings[0][idx].y - oy) * (0.4 + Math.random() * 0.45),
    };
    const branchAngle = angles[idx] + (Math.random() < 0.5 ? 0.55 : -0.55);
    const len = 35 + Math.random() * 70;
    crackSegments.push([
      start,
      {
        x: start.x + Math.cos(branchAngle) * len,
        y: start.y + Math.sin(branchAngle) * len,
      },
    ]);
  }

  return { shards, crackSegments };
}

/**
 * Triggers the glass shatter transition from the exact click/tap point.
 * Falls back to an instant calm reveal if reduced motion is enabled or effect is disabled.
 */
export function triggerGlassShatter(options: ShatterOptions): void {
  const {
    originX,
    originY,
    sourceEl,
    onRevealNext,
    enabled = EFFECTS_CONFIG.GLASS_SHATTER_ENABLED,
  } = options;

  if (!enabled || prefersReducedMotion() || isShattering || typeof document === "undefined") {
    onRevealNext();
    return;
  }

  isShattering = true;

  const W = window.innerWidth;
  const H = window.innerHeight;
  const ox = Math.max(0, Math.min(W, originX || W / 2));
  const oy = Math.max(0, Math.min(H, originY || H / 2));

  const crackDuration = EFFECTS_CONFIG.CRACK_DURATION_MS;
  const fallDuration = EFFECTS_CONFIG.SHARD_FALL_DURATION_MS;

  // Build shard geometry
  const { shards, crackSegments } = buildRadialShards(W, H, ox, oy);

  // Snapshot background kinetic grid canvas if present
  const gridCanvas = document.getElementById("kinetic-grid-canvas") as HTMLCanvasElement | null;
  let canvasDataUrl = "";
  try {
    if (gridCanvas && gridCanvas.width > 0 && gridCanvas.height > 0) {
      canvasDataUrl = gridCanvas.toDataURL("image/png");
    }
  } catch {
    canvasDataUrl = "";
  }

  // Clone visible source section at exact viewport position
  const buildSnapshotLayer = () => {
    const frame = document.createElement("div");
    frame.style.position = "fixed";
    frame.style.inset = "0";
    frame.style.width = `${W}px`;
    frame.style.height = `${H}px`;
    frame.style.overflow = "hidden";
    frame.style.background = "#0B0B0D";
    if (canvasDataUrl) {
      frame.style.backgroundImage = `url(${canvasDataUrl})`;
      frame.style.backgroundSize = "cover";
      frame.style.backgroundPosition = "center";
    }

    if (sourceEl) {
      const rect = sourceEl.getBoundingClientRect();
      const clone = sourceEl.cloneNode(true) as HTMLElement;
      // Remove any duplicate IDs so DOM stays valid
      clone.removeAttribute("id");
      clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      clone.style.position = "fixed";
      clone.style.top = `${rect.top}px`;
      clone.style.left = `${rect.left}px`;
      clone.style.width = `${rect.width}px`;
      clone.style.height = `${rect.height}px`;
      clone.style.margin = "0";
      clone.style.pointerEvents = "none";
      clone.style.transform = "none";
      frame.appendChild(clone);
    }

    // Subtle glass sheen tint
    const tint = document.createElement("div");
    tint.style.position = "fixed";
    tint.style.inset = "0";
    tint.style.background =
      "linear-gradient(135deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.0) 45%, rgba(255,244,184,0.05) 100%)";
    frame.appendChild(tint);

    return frame;
  };

  // Overlay container
  const overlay = document.createElement("div");
  overlay.className = "shatter-overlay";
  overlay.setAttribute("aria-hidden", "true");

  // Full intact layer shown while cracks spread (0 -> 300ms)
  const intactLayer = buildSnapshotLayer();
  intactLayer.style.zIndex = "1";
  overlay.appendChild(intactLayer);

  // SVG crack layer
  const svgNS = "http://www.w3.org/2000/svg";
  const crackSvg = document.createElementNS(svgNS, "svg");
  crackSvg.setAttribute("class", "shatter-crack-svg");
  crackSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  crackSegments.forEach(([p1, p2], idx) => {
    const line = document.createElementNS(svgNS, "line");
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    line.setAttribute("x1", p1.x.toFixed(1));
    line.setAttribute("y1", p1.y.toFixed(1));
    line.setAttribute("x2", p2.x.toFixed(1));
    line.setAttribute("y2", p2.y.toFixed(1));
    line.setAttribute("class", "crack-line");
    const strokeW = Math.hypot(p1.x - ox, p1.y - oy) < 120 ? 1.8 : 1.1;
    line.setAttribute("stroke-width", strokeW.toFixed(2));
    line.style.strokeDasharray = `${len}`;
    line.style.strokeDashoffset = `${len}`;

    const distDelay = Math.min(140, (Math.hypot(p1.x - ox, p1.y - oy) / Math.hypot(W, H)) * 220);
    line.animate(
      [
        { strokeDashoffset: `${len}`, opacity: 0.4 },
        { strokeDashoffset: "0", opacity: 1 },
      ],
      {
        duration: Math.max(110, crackDuration - distDelay),
        delay: distDelay + (idx % 3) * 12,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      },
    );

    crackSvg.appendChild(line);
  });

  // Bright tiny flash dot at exact click point
  const flash = document.createElementNS(svgNS, "circle");
  flash.setAttribute("cx", `${ox}`);
  flash.setAttribute("cy", `${oy}`);
  flash.setAttribute("r", "6");
  flash.setAttribute("fill", "rgba(255,255,255,0.95)");
  flash.animate(
    [
      { r: "2", opacity: 1 },
      { r: "48", opacity: 0 },
    ],
    {
      duration: 260,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "forwards",
    },
  );
  crackSvg.appendChild(flash);

  overlay.appendChild(crackSvg);
  document.body.appendChild(overlay);

  // Immediately reveal the next section right behind the intact snapshot
  requestAnimationFrame(() => {
    onRevealNext();
  });

  // After crack phase (~300ms), replace intact view with falling 3D clipped shards
  window.setTimeout(() => {
    const templateSnapshot = buildSnapshotLayer();
    const shardsContainer = document.createElement("div");
    shardsContainer.style.position = "fixed";
    shardsContainer.style.inset = "0";
    shardsContainer.style.perspective = "1100px";
    shardsContainer.style.transformStyle = "preserve-3d";

    const animations: Animation[] = [];

    shards.forEach((shard) => {
      const shardEl = document.createElement("div");
      shardEl.className = "shatter-shard";

      const polyStr = shard.points
        .map((p) => `${((p.x / W) * 100).toFixed(2)}% ${((p.y / H) * 100).toFixed(2)}%`)
        .join(", ");

      shardEl.style.clipPath = `polygon(${polyStr})`;
      shardEl.style.transformOrigin = `${shard.centroid.x.toFixed(1)}px ${shard.centroid.y.toFixed(1)}px`;

      // Clone the prebuilt snapshot inside this clipped shard
      const content = templateSnapshot.cloneNode(true) as HTMLElement;
      shardEl.appendChild(content);

      // Add thin white edge highlight along shard boundary
      const edgeSvg = document.createElementNS(svgNS, "svg");
      edgeSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      edgeSvg.style.position = "fixed";
      edgeSvg.style.inset = "0";
      edgeSvg.style.width = "100%";
      edgeSvg.style.height = "100%";
      edgeSvg.style.pointerEvents = "none";

      const poly = document.createElementNS(svgNS, "polygon");
      poly.setAttribute(
        "points",
        shard.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "),
      );
      poly.setAttribute("fill", "rgba(255,255,255,0.04)");
      poly.setAttribute("stroke", "rgba(255,255,255,0.72)");
      poly.setAttribute("stroke-width", "1.6");
      edgeSvg.appendChild(poly);
      shardEl.appendChild(edgeSvg);

      shardsContainer.appendChild(shardEl);

      // Physics impulse radiating outward + gravity drop + slight 3D spin
      const dx = shard.centroid.x - ox;
      const dy = shard.centroid.y - oy;
      const dist = Math.max(40, Math.hypot(dx, dy));
      const nx = dx / dist;
      const ny = dy / dist;

      const pushSpeed = shard.ring === 0 ? 110 + Math.random() * 140 : 60 + Math.random() * 120;
      const tx = nx * pushSpeed + (Math.random() - 0.5) * 60;
      const dropY = H * (0.78 + Math.random() * 0.45) + ny * 60;
      const rotX = (Math.random() - 0.5) * 62;
      const rotY = (Math.random() - 0.5) * 62;
      const rotZ = (nx >= 0 ? 1 : -1) * (12 + Math.random() * 34);
      const delay = shard.ring * 28 + Math.random() * 45;
      const duration = fallDuration * (0.85 + Math.random() * 0.25);

      const anim = shardEl.animate(
        [
          {
            transform: "translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg) rotateZ(0deg)",
            opacity: 1,
            offset: 0,
          },
          {
            transform: `translate3d(${(tx * 0.35).toFixed(1)}px, ${(ny * 18 - 10).toFixed(1)}px, ${(shard.ring === 0 ? 28 : 10)}px) rotateX(${(rotX * 0.22).toFixed(1)}deg) rotateY(${(rotY * 0.22).toFixed(1)}deg) rotateZ(${(rotZ * 0.22).toFixed(1)}deg)`,
            opacity: 1,
            offset: 0.16,
          },
          {
            transform: `translate3d(${tx.toFixed(1)}px, ${dropY.toFixed(1)}px, -60px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg)`,
            opacity: 0,
            offset: 1,
          },
        ],
        {
          duration,
          delay,
          easing: "cubic-bezier(0.32, 0.0, 0.67, 0.45)",
          fill: "forwards",
        },
      );
      animations.push(anim);
    });

    // Swap intact + cracks out for falling shards cleanly
    overlay.innerHTML = "";
    overlay.appendChild(shardsContainer);

    // Cleanup once all shards have faded out
    const cleanupMs = fallDuration + 320;
    window.setTimeout(() => {
      animations.forEach((a) => {
        try {
          a.cancel();
        } catch {
          // ignore
        }
      });
      overlay.remove();
      isShattering = false;
    }, cleanupMs);
  }, crackDuration);
}
