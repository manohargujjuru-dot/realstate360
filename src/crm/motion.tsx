// Shared motion layer (Framer Motion). One LazyMotion feature set keeps the cost
// small, and MotionConfig honours the visitor's "reduce motion" setting for every
// animation that uses it. Colours are never set here: only transforms and opacity.
import { useEffect, useRef } from "react";
import { AnimatePresence, LazyMotion, MotionConfig, animate, domAnimation, m } from "framer-motion";

export { AnimatePresence, m };
export const EASE = [0.22, 1, 0.36, 1] as const;
export const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;

export function MotionRoot({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

const reduce = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts a number up when it first appears; non-numeric values are shown as they are. */
export function CountUp({ value, duration = 0.9 }: { value: React.ReactNode; duration?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const n = typeof value === "number" && Number.isFinite(value) ? value : null;
  useEffect(() => {
    if (n === null || !el.current || reduce()) return;
    const node = el.current;
    const c = animate(0, n, {
      duration,
      ease: EASE,
      onUpdate: (v) => (node.textContent = Math.round(v).toLocaleString("en-IN")),
    });
    return () => c.stop();
  }, [n, duration]);
  return <span ref={el}>{n === null ? value : n.toLocaleString("en-IN")}</span>;
}

/** Thin progress line along the top of the screen on every page change. */
export function RouteBar({ routeKey }: { routeKey: string }) {
  return (
    <m.div
      key={routeKey}
      className="crmRouteBar"
      aria-hidden="true"
      initial={{ scaleX: 0, opacity: 1 }}
      animate={{ scaleX: [0, 0.7, 1], opacity: [1, 1, 0] }}
      transition={{ duration: 0.7, ease: "easeOut", times: [0, 0.5, 1] }}
    />
  );
}
