import { plots, areaText, mid, type Plot } from "./data";
import aerial from "./aerial.webp";
export function Plate({
  plan = false,
  labels,
}: {
  plan?: boolean;
  labels?: string;
}) {
  return (
    <g pointerEvents="none">
      <image
        href={plan ? "./plots-plan.webp" : aerial}
        width="1344"
        height="756"
        preserveAspectRatio="none"
      />
      {plan &&
        plots.map((p) => (
          <DetailDrawing
            key={p.code}
            plot={p}
            label={labels === undefined || labels === p.block}
          />
        ))}
    </g>
  );
}
export function PlotImage({
  plot,
  plan = false,
  full = false,
}: {
  plot?: Plot;
  plan?: boolean;
  full?: boolean;
}) {
  const [x, y] = plot?.center ?? [672, 378];
  const w = full || !plot ? 1344 : 350,
    h = full || !plot ? 756 : 195;
  return (
    <svg
      role="img"
      aria-label={
        (plan ? "Master plan" : "Aerial view") +
        (plot ? " · Plot " + plot.code : "")
      }
      viewBox={[
        Math.max(0, Math.min(1344 - w, x - w / 2)),
        Math.max(0, Math.min(756 - h, y - h / 2)),
        w,
        h,
      ].join(" ")}
      preserveAspectRatio={full ? "xMidYMid meet" : "xMidYMid slice"}
      width="100%"
      height="100%"
      style={{ display: "block" }}
    >
      <Plate plan={plan} />
      {plot && (
        <>
          <path
            d={"M0 0H1344V756H0Z M" + plot.shape.join(" ") + "Z"}
            fill={plan ? "#26364127" : "#031a2690"}
            fillRule="evenodd"
          />
          <polygon
            points={plot.shape.join(" ")}
            fill="none"
            stroke={plan ? "#b0681f" : "#ffdf9f"}
            strokeWidth={full ? 4 : 1.8}
          />
        </>
      )}
    </svg>
  );
}

export function DetailDrawing({
  plot: p,
  label,
}: {
  plot: Plot;
  label: boolean;
}) {
  const a = p.shape[p.front],
    b = p.shape[(p.front + 1) % p.shape.length];
  const [x, z] = p.center;
  const [ex, ez] = mid(p.edge, p.center, 0.16);
  const rotation =
    (((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 270) % 180) - 90;
  const fill = { A: "#f8ecc9", B: "#fbe3d5", C: "#deeeea", D: "#f6e6ee" }[
    p.block
  ];
  return (
    <g pointerEvents="none" textAnchor="middle" fill="#192d38">
      <polygon
        points={p.shape.join(" ")}
        fill={fill}
        stroke="#ab7738"
        strokeWidth={0.8}
      />
      <polygon
        points={p.shape.map((v) => mid(v, p.center, 0.09)).join(" ")}
        fill="none"
        stroke="#a28a68"
        strokeWidth={0.38}
        strokeDasharray="2 1.8"
      />
      {label && (
        <>
          <text x={x} y={z - 2} fontSize="9.5" fontWeight="800">
            {p.code}
          </text>
          <text x={x} y={z + 8} fontSize="6.5" fontWeight="600">
            {areaText(p.area)}
          </text>
          <text
            x={ex}
            y={ez}
            transform={"rotate(" + rotation + " " + ex + " " + ez + ")"}
            dominantBaseline="central"
            fontSize="6"
            fontWeight="700"
          >
            {p.width} ft
          </text>
        </>
      )}
    </g>
  );
}
