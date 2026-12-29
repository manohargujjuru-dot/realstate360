import {
  siteHeight,
  rearAccess,
  plots,
} from "./viewData";
import { DetailDrawing } from "./Plate";
import aerial from "./aerial.webp";
import { useId } from "react";

// Sample unmarked stretches of pavement from the aerial itself. Unique pattern
// IDs let the overview, property cards and inset render simultaneously.
export function RearAccess({ plan }: { plan: boolean }) {
  const id = "rear" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const points = plan ? rearAccess.plan : rearAccess.aerial;
  const route = points.join(" ");
  const [jx, jy] = rearAccess.junction;
  const markings = [
    ...points.slice(0, -1),
    [jx - 42, jy + (42 * 58) / 213],
  ].join(" ");
  const w = rearAccess.width;
  const bands: [number, string, string?][] = plan
    ? [
        [w + 1, "#272727"],
        [w - 0.4, "#eeeeee"],
        [w - 15, "#a3a3a3"],
        [w - 16, "#efefef"],
      ]
    : [
        [w + 1, "#6c6254"],
        [w, "#d0c5ae"],
        [w - 1.6, "#bcb6ab"],
        [w - 1.9, "#928b80", ".4 4.8"],
        [w - 13, "#f8f4e9"],
        [w - 14.6, "#252626"],
        [w - 16.2, "#f4f0df"],
        [w - 17.6, "url(#" + id + "road)"],
      ];
  return (
    <g pointerEvents="none" strokeLinejoin="round" fill="none">
      <defs>
        {/* Cut the side road at the near carriageway edge, preserving the original main-road paint. */}
        <clipPath id={id + "junction"}>
          <polygon points="0,450 496,450 613,664 688,800 0,800" />
        </clipPath>

        <linearGradient
          id={id + "join"}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="451"
          x2="0"
          y2={plan ? 454 : 520}
        >
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <mask
          id={id + "clip"}
          maskUnits="userSpaceOnUse"
          x="0"
          y="450"
          width="760"
          height={siteHeight - 450}
        >
          <rect
            x="0"
            y="450"
            width="760"
            height={siteHeight - 450}
            fill={"url(#" + id + "join)"}
          />
        </mask>
      </defs>
      {!plan && (
        <defs>
          <pattern
            id={id + "road"}
            patternUnits="userSpaceOnUse"
            width="90"
            height="10"
            viewBox="162 392 90 10"
          >
            <image
              href={aerial}
              width="1344"
              height="756"
              preserveAspectRatio="none"
            />
          </pattern>
          <linearGradient
            id={id + "shade"}
            gradientUnits="userSpaceOnUse"
            x1="110"
            y1="535"
            x2="350"
            y2="700"
          >
            {[
              0, 0.07, 0.14, 0.23, 0.3, 0.46, 0.55, 0.65, 0.71, 0.8, 0.91, 1,
            ].map((t, i) => (
              <stop
                offset={t}
                key={i}
                stopColor="#172111"
                stopOpacity={
                  [
                    0, 0.08, 0.22, 0.05, 0.16, 0.03, 0.12, 0.02, 0.09, 0.02,
                    0.05, 0,
                  ][i]
                }
              />
            ))}
          </linearGradient>
        </defs>
      )}
      {/* Clear the old straight terminal under the outside of the new bend. */}
      {plan ? (
        <rect x="82" y="540" width="50" height="44" fill="white" />
      ) : (
        <svg
          x="80"
          y="540"
          width="52"
          height="41"
          viewBox="80 540 52 41"
          overflow="hidden"
        >
          <image
            href={aerial}
            width="1344"
            height="756"
            preserveAspectRatio="none"
            transform="translate(0 1162) scale(1 -1)"
          />
        </svg>
      )}
      <g clipPath={"url(#" + id + "junction)"} mask={"url(#" + id + "clip)"}>
        {bands.map(([width, color, dash]) => (
          <polyline
            key={width}
            strokeDasharray={dash}
            points={route}
            stroke={color}
            strokeWidth={width}
          />
        ))}

        <polyline
          points={markings}
          stroke={plan ? "#858585" : "#faf9ef"}
          strokeWidth={plan ? 0.8 : 1.05}
          strokeDasharray={plan ? "9 5" : "7.5 7.5"}
        />
        {!plan && (
          <polyline
            points={route}
            stroke={"url(#" + id + "shade)"}
            strokeWidth={w}
          />
        )}
      </g>
      {/* Feather the asphalt across the kerb without obscuring the main centreline. */}
      <defs>
        <linearGradient
          id={id + "merge"}
          gradientUnits="userSpaceOnUse"
          x1="628"
          y1="685"
          x2="644"
          y2="676"
        >
          <stop offset="0" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask
          id={id + "opening"}
          maskUnits="userSpaceOnUse"
          x="590"
          y="640"
          width="84"
          height="90"
        >
          <rect
            x="590"
            y="640"
            width="84"
            height="90"
            fill={"url(#" + id + "merge)"}
          />
        </mask>
      </defs>
      <path
        d={"M601 " + (jy + (50 * 58) / 213) + " L" + jx + " " + jy}
        strokeWidth={plan ? 34.6 : 32.3}
        stroke={plan ? "#efefef" : "url(#" + id + "road)"}
        mask={"url(#" + id + "opening)"}
      />
      {plan && (
        <text
          x="211"
          y="570"
          textAnchor="middle"
          fill="#222"
          fontFamily="Arial,sans-serif"
          fontSize="10"
          stroke="#efefef"
          strokeWidth="4"
          paintOrder="stroke"
        >
          {rearAccess.feet}'-0" ACCESS ROAD
        </text>
      )}
    </g>
  );
}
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
      {plan ? (
        <g>
          <rect
            x="0"
            y="738"
            width="1344"
            height={siteHeight - 738}
            fill="white"
          />
          <path
            d={"M13 737 V" + (siteHeight - 13) + " H1331 V737"}
            stroke="#222"
            strokeWidth="1.5"
            fill="none"
          />
        </g>
      ) : (
        <svg
          x="0"
          y="756"
          width="1344"
          height={siteHeight - 756}
          viewBox={"0 756 1344 " + (siteHeight - 756)}
          overflow="hidden"
        >
          <image
            href={aerial}
            width="1344"
            height="756"
            preserveAspectRatio="none"
            transform="translate(0 1512) scale(1 -1)"
          />
          <svg
            x="607"
            y="756"
            width="203"
            height="44"
            viewBox="607 756 203 44"
            overflow="hidden"
          >
            <image
              href={aerial}
              width="1344"
              height="756"
              preserveAspectRatio="none"
              transform="matrix(1 0 -1.1 -1 831.6 1512)"
            />
          </svg>
        </svg>
      )}
      <RearAccess plan={plan} />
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
