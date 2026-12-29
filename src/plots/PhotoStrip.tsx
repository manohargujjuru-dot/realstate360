import { useLayoutEffect, useRef } from "react";
import { panoramaYaw, plotPhoto } from "./stopPhotos";
import type { Controls } from "./PlotTour";
import type { Plot } from "./data";

// A horizontally pannable crop for devices without a WebGL 2 context.
export function PhotoStrip({
  controls,
  playing,
  setPlaying,
  plot,
}: {
  controls: React.RefObject<Controls | null>;
  playing: boolean;
  setPlaying: (on: boolean) => void;
  plot: Plot;
}) {
  const node = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = node.current!;
    const photo = plotPhoto(plot);
    let x = 0,
      scale = 1,
      drag: number | undefined,
      timer = 0;
    function draw() {
      el.style.backgroundImage = "url(" + photo + ")";
      const width =
        Math.max(el.clientHeight * 2, el.clientWidth * 1.45) * scale;
      el.style.backgroundPosition =
        "calc(50% + " +
        (x + (width * panoramaYaw(plot)) / (2 * Math.PI)) +
        "px) center";
      el.style.backgroundSize =
        Math.max(el.clientHeight * 2, el.clientWidth * 1.45) * scale +
        "px auto";
    }
    function play(on: boolean) {
      clearInterval(timer);
      setPlaying(on);
      if (on)
        timer = window.setInterval(() => {
          x += 1;
          draw();
        }, 32);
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
      reset() {
        play(false);
        scale = 1;
        x = 0;
        draw();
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
  }, [plot]);
  return (
    <div
      ref={node}
      role="img"
      aria-label={plot.code + " site panorama"}
      className="landWorld landStrip"
    />
  );
}
