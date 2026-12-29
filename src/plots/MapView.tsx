import { useLayoutEffect, useRef } from "react";
import {
  siteHeight,
  plots,
  blocks,
  areaText,
  frame,
  byBlock,
  type Plot,
  type Point,
  distance,
} from "./viewData";
import { Plate } from "./TourPlate";
import type { Controls } from "./PlotTour";

type View = { x: number; y: number; scale: number };
const limit = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export default function MapView({
  block,
  plot,
  plan,
  hover,
  light,
  pick,
  controls,
  edge,
}: {
  block: string;
  plot?: Plot;
  plan: boolean;
  hover?: Plot;
  light: (p?: Plot) => void;
  pick: (p: Plot) => void;
  controls: React.RefObject<Controls | null>;
  edge: boolean;
}) {
  const map = useRef<SVGSVGElement>(null);
  const camera = useRef<View | null>(null);
  const dragging = useRef(false);
  const items = block ? byBlock(block) : plots;
  const bounds = frame(plot ? [plot] : items);
  // Leave room for the western curve beyond the C block's parcel bounds.
  if (block === "C" && !plot) {
    bounds.x = 390;
    bounds.w = 630;
    bounds.y = 598;
    bounds.h = 365;
  }
  if (plot?.code === "C107" || plot?.code === "C108") {
    bounds.y += 18;
  }
  useLayoutEffect(() => {
    const svg = map.current!;
    let w = 0,
      h = 0,
      fit = 1,
      raf = 0;
    function draw(v: View) {
      camera.current = v;
      svg.style.setProperty("--pin", String(limit(1 / v.scale, 0.65, 1.94)));
      svg.style.setProperty("--lot", String(limit(1 / v.scale, 0.56, 1.11)));
      const vw = w / v.scale,
        vh = h / v.scale;
      svg.setAttribute(
        "viewBox",
        [v.x - vw / 2, v.y - vh / 2, vw, vh].join(" "),
      );
    }
    function move(x: number, y: number, scale: number, animate = true) {
      cancelAnimationFrame(raf);
      const start = camera.current;
      const to = { x, y, scale };
      if (
        !animate ||
        !start ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        draw(to);
        return;
      }
      const t = performance.now();
      const step = (now: number) => {
        const p = limit((now - t) / 590, 0, 1),
          u = p * p * (3 - 2 * p);
        draw({
          x: start.x + (to.x - start.x) * u,
          y: start.y + (to.y - start.y) * u,
          scale: start.scale * (to.scale / start.scale) ** u,
        });
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    function reset(animate = true) {
      w = svg.clientWidth;
      h = svg.clientHeight;
      if (!w || !h) return;
      const overview = !block;
      fit = Math.min(
        w /
          (overview
            ? plan
              ? 1344
              : 1190
            : plot &&
                (!plan ||
                  (plot.block === "C" && plot.front === 3) ||
                  plot.code === "C108")
              ? 312
              : bounds.w * 1.16),
        h /
          (overview
            ? plan
              ? siteHeight
              : 769
            : plot &&
                (!plan ||
                  (plot.block === "C" && plot.front === 3) ||
                  plot.code === "C108")
              ? 224
              : bounds.h * 1.38),
      );
      const x = overview ? 672 : bounds.x,
        y = overview ? (plan ? siteHeight / 2 : 415) : bounds.y;
      move(x, y, fit, animate);
    }
    function zoom(factor: number, animate = true) {
      const { x, y, scale } = camera.current!;
      move(x, y, limit(scale * factor, fit * 0.7, fit * 5), animate);
    }
    controls.current = { zoom, reset };
    reset();
    const observer = new ResizeObserver(() => {
      if (w !== svg.clientWidth || h !== svg.clientHeight) reset(false);
    });
    observer.observe(svg);
    const fingers = new Map<number, Point>();
    function down(e: PointerEvent) {
      if (fingers.size === 0) dragging.current = false;
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
    }
    function drag(e: PointerEvent) {
      const last = fingers.get(e.pointerId);
      if (!last) return;
      const next: Point = [e.clientX, e.clientY],
        before = [...fingers.values()];
      if (!dragging.current && distance(last, next) < 5) return;
      dragging.current = true;
      svg.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, next);
      if (fingers.size === 2) {
        const now = [...fingers.values()];
        zoom(
          distance(now[0], now[1]) /
            Math.max(1, distance(before[0], before[1])),
          false,
        );
      } else {
        const { x, y, scale } = camera.current!;
        move(
          limit(x + (last[0] - next[0]) / scale, 0, 1344),
          limit(y + (last[1] - next[1]) / scale, 0, siteHeight),
          scale,
          false,
        );
      }
    }
    function up(e: PointerEvent) {
      fingers.delete(e.pointerId);
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.0016), false);
    }
    svg.addEventListener("pointerdown", down);
    svg.addEventListener("pointermove", drag);
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
    svg.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.current = null;
      svg.removeEventListener("pointerdown", down);
      svg.removeEventListener("pointermove", drag);
      svg.removeEventListener("pointerup", up);
      svg.removeEventListener("pointercancel", up);
      svg.removeEventListener("wheel", wheel);
    };
  }, [block, plot, plan]);
  const active = hover || plot;
  const highlight = active
    ? block
      ? [active]
      : byBlock(active.block)
    : block
      ? items
      : [];
  return (
    <svg
      ref={map}
      className="landMap"
      role="group"
      aria-label={plan ? "2D master plan" : "Aerial master plan"}
    >
      <Plate plan={plan} labels={block} />

      {highlight.length > 0 && (
        <path
          pointerEvents="none"
          fillRule="evenodd"
          d={
            `M0 0H1344V${siteHeight}H0Z ` +
            highlight.map((p) => "M" + p.shape.join(" ") + "Z").join(" ")
          }
          fill={plan ? "#22374536" : "#06192387"}
        />
      )}
      {(block ? items : blocks.map((b) => byBlock(b)[0])).map((p) => {
        const lit = highlight.includes(p);
        const [x, y] = block
          ? p.center
          : { A: [300, 272], B: [840, 262], C: [322, 486], D: [908, 459] }[
              p.block
            ]!;
        const selected = plot === p;
        return (
          <g
            key={block ? p.code : p.block}
            data-plot={block ? p.code : undefined}
            data-block={!block ? p.block : undefined}
            role="button"
            aria-label={block ? "Plot " + p.code : "Block " + p.block}
            tabIndex={0}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse" && !e.buttons) light(p);
            }}
            onPointerMove={(e) => {
              if (e.pointerType === "mouse" && !e.buttons && hover !== p)
                light(p);
            }}
            onPointerLeave={() => light()}
            onFocus={(e) => {
              if (e.currentTarget.matches(":focus-visible")) light(p);
            }}
            onBlur={() => light()}
            onClick={() => {
              if (!dragging.current) pick(p);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick(p);
              }
            }}
          >
            <path
              d={(block ? [p] : byBlock(p.block))
                .map((q) => "M" + q.shape.join(" ") + "Z")
                .join(" ")}
              stroke={lit ? (plan ? "#9b5c14" : "#ffe2a6") : "transparent"}
              strokeWidth={active ? 2.5 : 1.2}
              vectorEffect="non-scaling-stroke"
              fill={lit && active ? "#ffdc8120" : "transparent"}
            />
            {(!block ? lit : !plan && (!plot || lit || selected)) && (
              <g
                transform={"translate(" + x + " " + y + ")"}
                pointerEvents="none"
                textAnchor="middle"
              >
                {!block ? (
                  <g className="landPin">
                    <rect
                      x="-57"
                      y="-20"
                      width="114"
                      height="40"
                      rx="5"
                      fill="#f4d497"
                      stroke="#ffdfad"
                      strokeWidth="1.4"
                    />
                    <text
                      x="-10"
                      y="6"
                      fontSize="17"
                      fontWeight="650"
                      fill="#102331"
                    >
                      Block {p.block}
                    </text>
                    <path
                      d="M34 -5l5 5 -5 5"
                      fill="none"
                      strokeWidth="2"
                      stroke="#102331"
                    />
                  </g>
                ) : (
                  <g className="lotPin">
                    <rect
                      x="-28"
                      y={selected ? -21 : -13}
                      width="56"
                      height={selected ? 42 : 26}
                      rx="4"
                      fill={lit && active ? "#ffe3ab" : "#0c211ee0"}
                      stroke={lit ? "#f1d39e" : "none"}
                    />
                    <text
                      fontSize="15"
                      fontWeight="750"
                      y={selected ? -2 : 5}
                      fill={lit && active ? "#112532" : "#fff"}
                    >
                      {p.code}
                    </text>
                    {selected && (
                      <text
                        y="11"
                        fontSize="7.6"
                        fontWeight="650"
                        fill={lit ? "#132333" : "white"}
                      >
                        {areaText(p.area)}
                      </text>
                    )}
                  </g>
                )}
              </g>
            )}
          </g>
        );
      })}

      {plot && edge && (
        <line
          x1={plot.shape[plot.front][0]}
          y1={plot.shape[plot.front][1]}
          x2={plot.shape[(plot.front + 1) % plot.shape.length][0]}
          y2={plot.shape[(plot.front + 1) % plot.shape.length][1]}
          stroke="#d78224"
          strokeWidth={4}
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
