import { useLayoutEffect, useRef } from "react";
import { stopPhotos } from "./stopPhotos";
import type { Controls } from "./PlotTour";

// A horizontally pannable crop for devices without a WebGL 2 context.
export function PhotoStrip({
  controls,
  setStop,
  playing,
  setPlaying,
}: {
  controls: React.RefObject<Controls | null>;
  setStop: (i: number) => void;
  playing: boolean;
  setPlaying: (on: boolean) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = node.current!;
    let index = 0,
      x = 0,
      scale = 1,
      drag: number | undefined,
      timer = 0;
    function draw() {
      el.style.backgroundImage = "url(" + stopPhotos[index] + ")";
      el.style.backgroundPosition = "calc(50% + " + x + "px) center";
      el.style.backgroundSize =
        Math.max(el.clientHeight * 2, el.clientWidth * 1.45) * scale +
        "px auto";
    }
    function select(i: number) {
      index = i;
      setStop(i);
      x = 0;
      draw();
    }
    function play(on: boolean) {
      clearInterval(timer);
      setPlaying(on);
      if (on) {
        if (index === 3) select(0);
        timer = window.setInterval(
          () => (index === 3 ? play(false) : select(index + 1)),
          6000,
        );
      }
    }
    function down(e: PointerEvent) {
      play(false);
      el.setPointerCapture(e.pointerId);
      drag = e.clientX;
    }
    function move(e: PointerEvent) {
      if (drag === undefined) return;
      x += e.clientX - drag;
      drag = e.clientX;
      draw();
    }
    function up() {
      drag = undefined;
    }
    function zoom(f: number) {
      scale = Math.min(2.8, Math.max(1, scale * f));
      draw();
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.001));
    }
    controls.current = {
      play,
      zoom,
      go(i) {
        play(false);
        select(i);
      },
      reset() {
        play(false);
        scale = 1;
        select(0);
      },
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", up);
    el.addEventListener("wheel", wheel, { passive: false });
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    draw();
    play(playing);
    return () => {
      clearInterval(timer);
      observer.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("lostpointercapture", up);
      el.removeEventListener("wheel", wheel);
      controls.current = null;
    };
  }, []);
  return (
    <div
      ref={node}
      role="img"
      aria-label="Illustrative site panorama"
      className="landWorld landStrip"
    />
  );
}
