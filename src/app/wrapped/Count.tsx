"use client";

import { createContext, useContext, useLayoutEffect, useRef } from "react";

/** True inside a slide that is on its way out: its numbers stay put instead of counting again. */
export const Still = createContext(false);

/**
 * A number that counts up from zero when its slide comes on screen. The server renders the final
 * value, so it reads right without JavaScript; people who ask for reduced motion get it straight.
 */
export default function Count({ value, decimals = 0, delay = 250 }: { value: number; decimals?: number; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useContext(Still);
  const format = (v: number) => v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const duration = Math.min(1400, 500 + Math.abs(value) * 8);
    let frame = 0;
    const start = performance.now() + delay;
    el.textContent = format(0);
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = format(t === 1 ? value : value * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = format(value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals, delay, still]);

  return <span ref={ref}>{format(value)}</span>;
}
