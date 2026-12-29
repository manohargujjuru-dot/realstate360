import single from "./single.webp";
import { levels, slabs } from "./data";

// The roof and lobby stay fixed. Repeat one middle bay to match the
// thirteen selectable levels in the concept schedule.
export default function Elevation({
  id,
  hover,
  light,
  pick,
}: {
  id: string;
  hover: number;
  light: (n: number) => void;
  pick: (n: number) => void;
}) {
  const y = slabs[levels.indexOf(hover)];
  return (
    <svg
      className="av-facade"
      viewBox="463 0 610 1086"
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label={"Tower " + id + " · choose a floor"}
    >
      <defs>
        <g id="av-elevation-image">
          <svg
            width="1536"
            height="414"
            viewBox="0 0 1536 414"
            overflow="hidden"
          >
            <image width="1536" height="1024" href={single} />
          </svg>
          <svg
            y="412"
            width="1536"
            height="674"
            viewBox="0 350 1536 674"
            overflow="hidden"
          >
            <image width="1536" height="1024" href={single} />
          </svg>
          <svg
            x="0"
            y="170"
            width="530"
            height="245"
            viewBox="0 170 530 183"
            preserveAspectRatio="none"
            overflow="hidden"
          >
            <image width="1536" height="1024" href={single} />
          </svg>
          <svg
            x="1007"
            y="170"
            width="529"
            height="245"
            viewBox="1007 170 529 183"
            preserveAspectRatio="none"
            overflow="hidden"
          >
            <image width="1536" height="1024" href={single} />
          </svg>
        </g>
        <clipPath id="av-sky">
          <rect width="420" height="1086" />
          <rect x="1116" width="420" height="1086" />
        </clipPath>
      </defs>
      <g pointerEvents="none">
        <use
          href="#av-elevation-image"
          clipPath="url(#av-sky)"
          transform="scale(-1 1)"
        />
        <use
          href="#av-elevation-image"
          clipPath="url(#av-sky)"
          transform="translate(3072 0) scale(-1 1)"
        />
        <use href="#av-elevation-image" />
      </g>
      {levels.map((n, i) => (
        <rect
          key={n}
          data-level={n}
          className={hover === n ? "av-band lit" : "av-band"}
          x="530"
          y={slabs[i]}
          width="477"
          height={slabs[i + 1] - slabs[i]}
          onMouseEnter={() => light(n)}
          onMouseLeave={() => light(0)}
          onClick={() => pick(n)}
        />
      ))}
      {y !== undefined && (
        <g pointerEvents="none" transform={`translate(684 ${y + 6})`}>
          <rect
            width="168"
            height="50"
            rx="3"
            style={{ fill: "#102928", pointerEvents: "none" }}
          />
          <text
            x="84"
            y="34"
            textAnchor="middle"
            fill="#ffe3b6"
            fontSize="27"
            fontWeight="600"
          >
            Floor {hover}
          </text>
        </g>
      )}
    </svg>
  );
}
