import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { getPlan, type RoomSpec } from "./floorPlans";
import type { Flat } from "./data";

// Last known pointer position, so a tip can appear at the cursor straight away.
let last = { x: 0, y: 0 };
if (typeof window !== "undefined")
  addEventListener(
    "pointermove",
    (e) => {
      last = { x: e.clientX, y: e.clientY };
    },
    { passive: true },
  );

// A details card that follows the cursor while `show` is true.
export function HoverTip({
  show,
  children,
}: {
  show: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    const place = () => {
      const el = box.current;
      if (!el) return;
      const w = el.offsetWidth,
        h = el.offsetHeight,
        gap = 18;
      let x = last.x + gap,
        y = last.y + gap;
      if (x + w > innerWidth - 8) x = last.x - w - gap;
      if (y + h > innerHeight - 8) y = last.y - h - gap;
      el.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
    };
    place();
    addEventListener("pointermove", place, { passive: true });
    return () => removeEventListener("pointermove", place);
  }, [show, children]);
  if (!show) return null;
  return (
    <div ref={box} className="av-hovertip" role="tooltip">
      {children}
    </div>
  );
}

const size = (r: RoomSpec) =>
  r.areas
    ? `${r.bounds.area_sqm.toFixed(1)} m² total`
    : `${r.bounds.width_m.toFixed(2)} × ${r.bounds.depth_m.toFixed(2)} m`;

export function FlatDetails({ flat }: { flat: Flat }) {
  const plan = getPlan(flat.beds === 3);
  const rooms = plan.rooms.filter((r) => r.zone !== "Service Shaft");
  const baths = rooms.filter((r) => /bath/i.test(r.name)).length;
  return (
    <>
      <strong>
        {flat.code} · {flat.beds} BHK
      </strong>
      <p>
        {flat.area} sq. ft. · {flat.facing} facing
      </p>
      <p>
        {flat.beds} bed · {baths} bath
      </p>
    </>
  );
}

export function RoomDetails({ flat, roomId }: { flat: Flat; roomId: string }) {
  const plan = getPlan(flat.beds === 3);
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  return (
    <>
      <strong>{room.name}</strong>
      <p>{size(room)}</p>
    </>
  );
}
