import type { Plot } from "./data";

const photos = import.meta.glob("./plan-views/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export function plotPhoto(plot: Plot) {
  const src = photos[`./plan-views/${plot.legacyCode}.webp`];
  if (!src) throw new Error("Missing panorama for " + plot.code);
  return src;
}

// Each exported panorama is north-centered. Look toward the frontage on entry.
export function panoramaYaw(plot: Plot) {
  return plot.road
    ? Math.atan2(plot.center[0] - plot.edge[0], plot.center[1] - plot.edge[1])
    : 0;
}
