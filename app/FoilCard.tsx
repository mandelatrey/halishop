"use client";

import { useEffect, useRef, type ReactNode } from "react";

const RANGE_DEG = 22; // tilt (degrees) that sweeps the shine edge to edge

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * A card with a silver-foil shine that follows how the phone is held.
 *
 * Inputs, in order of preference (none of them ask for permission):
 *  - a finger on the card: the shine follows it, including while scrolling,
 *    and eases back when it lifts,
 *  - device orientation where the browser gives it freely (Android; iOS
 *    gates it behind a prompt, so it is never requested),
 *  - the mouse position on desktop,
 *  - the card's scroll position, so the foil still drifts with no input.
 *
 * The position is written as `--mx` / `--my` (-1..1) on the card and the CSS
 * does the rest. Reduced motion leaves a still, centred sheen.
 */
export default function FoilCard({
  as: Tag = "article",
  className = "",
  children,
}: {
  as?: "article" | "div";
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    let source: "scroll" | "pointer" | "tilt" = "scroll";
    let touching = false;
    let visible = false;
    let raf = 0;

    // Neutral pose: wherever the phone is held settles back to the centre, so
    // only tilting moves the shine.
    let base: { x: number; y: number } | null = null;

    const tick = () => {
      cur.x += (target.x - cur.x) * 0.12;
      cur.y += (target.y - cur.y) * 0.12;
      el.style.setProperty("--mx", cur.x.toFixed(4));
      el.style.setProperty("--my", cur.y.toFixed(4));
      const settled = Math.abs(target.x - cur.x) < 0.001 && Math.abs(target.y - cur.y) < 0.001;
      raf = visible && !settled ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => {
      if (visible && !raf) raf = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      if (touching || source !== "scroll" || !visible) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      // -1 when the card enters at the bottom, +1 as it leaves at the top
      const p = clamp(1 - (2 * (r.top + r.height / 2)) / vh);
      target.x = p * 0.6;
      target.y = -p;
      kick();
    };

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      const angle =
        screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0;
      let x = e.gamma;
      let y = e.beta;
      if (angle === 90) [x, y] = [e.beta, -e.gamma];
      else if (angle === -90 || angle === 270) [x, y] = [-e.beta, e.gamma];
      else if (angle === 180) [x, y] = [-e.gamma, -e.beta];

      if (!base) base = { x, y };
      base.x += (x - base.x) * 0.01;
      base.y += (y - base.y) * 0.01;

      source = "tilt";
      if (touching) return;
      target.x = clamp((x - base.x) / RANGE_DEG);
      target.y = clamp((y - base.y) / RANGE_DEG);
      kick();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || source === "tilt") return;
      source = "pointer";
      const r = el.getBoundingClientRect();
      target.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1);
      target.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1);
      kick();
    };
    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || source !== "pointer") return;
      target.x = 0;
      target.y = 0;
      kick();
    };

    // Touch listeners (passive) rather than pointer events: pointer events
    // are cancelled once the page starts scrolling, touch events keep coming.
    const fromTouch = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      const r = el.getBoundingClientRect();
      touching = true;
      // Exaggerate a little so a short drag sweeps the whole card
      target.x = clamp((((t.clientX - r.left) / r.width) * 2 - 1) * 1.3);
      target.y = clamp((((t.clientY - r.top) / r.height) * 2 - 1) * 1.3);
      kick();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length) return;
      touching = false;
      target.x = 0;
      target.y = 0;
      if (source === "scroll") onScroll();
      kick();
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        onScroll();
        kick();
      }
    });
    io.observe(el);

    window.addEventListener("deviceorientation", onOrientation);
    window.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerleave", onPointerLeave);
    el.addEventListener("touchstart", fromTouch, { passive: true });
    el.addEventListener("touchmove", fromTouch, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("deviceorientation", onOrientation);
      window.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerleave", onPointerLeave);
      el.removeEventListener("touchstart", fromTouch);
      el.removeEventListener("touchmove", fromTouch);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  return (
    <Tag ref={ref} className={`${className} lp-foil`}>
      {children}
      <span className="lp-foil-sheen" aria-hidden />
      <span className="lp-foil-glint" aria-hidden />
      <span className="lp-foil-rim" aria-hidden />
    </Tag>
  );
}
