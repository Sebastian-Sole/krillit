"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Still } from "./Count";

export type Slide = {
  id: string;
  /** The tier colour this slide glows in, as a CSS colour, e.g. "var(--tier-rare)". */
  glow: string;
  content: ReactNode;
};

const LEAVE_MS = 320;
const INTERACTIVE = "a, button, summary, details, select, input, label";

/**
 * The Krill Roll as a story: one full-screen slide at a time over Krillion's ocean, which drifts
 * slowly and shifts colour with each slide. Click or tap the right of the screen (or swipe, or
 * press →) to go on; the left third (or ←) goes back. Esc closes it.
 */
export default function RollStory({ slides, title }: { slides: Slide[]; title: string }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState<{ index: number; dir: 1 | -1 } | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const stage = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; swallow: boolean }>({ x: 0, y: 0, swallow: false });
  const last = slides.length - 1;

  const go = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(last, to));
      if (next === index) return;
      const d = next > index ? 1 : -1;
      setLeaving({ index, dir: d });
      setDir(d);
      setIndex(next);
    },
    [index, last],
  );

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(null), LEAVE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  // A story owns the screen: no page scrolling behind it.
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    stage.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = before;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onControl = e.target instanceof Element && e.target.closest(INTERACTIVE);
      if (e.key === "ArrowRight" || e.key === "PageDown" || (!onControl && (e.key === " " || e.key === "Enter"))) {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(last);
      else if (e.key === "Escape") router.push("/");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, last, router]);

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (swipe.current.swallow) {
      swipe.current.swallow = false;
      return;
    }
    if ((e.target as Element).closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    go(e.clientX - left < width / 3 ? index - 1 : index + 1);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, swallow: false };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType !== "touch") return;
    const dx = e.clientX - swipe.current.x;
    const dy = e.clientY - swipe.current.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swipe.current.swallow = true;
      go(dx < 0 ? index + 1 : index - 1);
    }
  };

  return (
    <div
      ref={stage}
      className="wr-stage"
      style={{ "--glow": slides[index].glow } as React.CSSProperties}
      role="region"
      aria-roledescription="story"
      aria-label={title}
      tabIndex={-1}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <div className="wr-ocean" aria-hidden>
        <span className="wr-current wr-current-a" />
        <span className="wr-current wr-current-b" />
        <span className="wr-current wr-current-c" />
      </div>

      <div className="wr-top">
        <div className="wr-progress" aria-hidden>
          {slides.map((s, i) => (
            <span key={s.id} className={i < index ? "done" : i === index ? "now" : undefined} />
          ))}
        </div>
        <div className="wr-bar-row">
          {/* The first slide already opens with the title. */}
          <span className="wr-brand">{index > 0 ? title : ""}</span>
          <Link href="/" className="wr-close" aria-label="Close" title="Close (Esc)">
            ✕
          </Link>
        </div>
      </div>

      {leaving && (
        <div key={`out-${leaving.index}`} className="wr-slide wr-leave" data-dir={leaving.dir} aria-hidden>
          <Still.Provider value={true}>{slides[leaving.index].content}</Still.Provider>
        </div>
      )}
      <div
        key={slides[index].id}
        className="wr-slide wr-enter"
        data-dir={dir}
        role="group"
        aria-roledescription="slide"
        aria-label={`${index + 1} of ${slides.length}`}
        aria-live="polite"
      >
        {slides[index].content}
      </div>

      <div className="wr-nav">
        {index === 0 && slides.length > 1 && <span className="wr-hint">Tap or press → to dive in</span>}
        {index === last && slides.length > 1 && (
          <button type="button" className="wr-again" onClick={() => go(0)}>
            ↺ Watch again
          </button>
        )}
        <span className="wr-arrows">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous">
            ←
          </button>
          <span className="wr-count">
            {index + 1} / {slides.length}
          </span>
          <button type="button" onClick={() => go(index + 1)} disabled={index === last} aria-label="Next">
            →
          </button>
        </span>
      </div>
    </div>
  );
}
