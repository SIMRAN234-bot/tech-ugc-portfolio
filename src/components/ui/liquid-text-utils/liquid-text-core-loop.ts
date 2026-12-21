import { useEffect, type RefObject } from "react";

export function useVisibleLoop<T extends HTMLElement>(
  ref: RefObject<T | null>,
  onFrame: (dt: number) => void,
  options: { enabled?: boolean } = {},
) {
  const { enabled = true } = options;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    let visible = true;
    let raf = 0;
    let last = performance.now();

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? true;
        if (visible && !raf) {
          last = performance.now();
          raf = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.01 },
    );
    io.observe(el);

    const tick = (now: number) => {
      if (!visible) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      onFrame(dt);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, onFrame, enabled]);
}
