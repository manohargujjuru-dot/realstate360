/** Engraved elevation used on the mastheads. */
export default function Skyline() {
  return (
    <svg
      className="engraving"
      viewBox="0 0 620 330"
      fill="none"
      stroke="currentColor"
      strokeWidth=".8"
      aria-hidden="true"
    >
      <circle cx="388" cy="173" r="151" strokeWidth=".5" />
      <circle cx="388" cy="173" r="146" strokeDasharray="1 5" />
      {[
        { x: 28, y: 167, w: 118, n: 8 },
        { x: 160, y: 99, w: 139, n: 12 },
        { x: 314, y: 55, w: 161, n: 14 },
        { x: 489, y: 150, w: 105, n: 9 },
      ].map(({ x, y, w, n }) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path
            d={`M0 300V0l${w * 0.68} -19 L${w} -6 V300 M${w * 0.68} -19V300 M12 -4V-14l${w * 0.48} -14 24 9v3`}
          />
          {Array.from({ length: n }, (_, i) => (
            <g key={i} transform={`translate(0 ${i * 19})`}>
              <path
                d={`M-2 0l${w * 0.68 + 2} -19 L${w + 2} -6v3L${w * 0.68} -16 -2 3Z M0 10l${w * 0.68} -19 L${w} 4`}
              />
            </g>
          ))}
          {Array.from({ length: 13 }, (_, i) => {
            const u = (i + 1) / 14;
            return (
              <path
                key={i}
                d={`M${w * u} ${u < 0.68 ? (-19 * u) / 0.68 : -19 + (u - 0.68) * 40}V300`}
                strokeWidth={i === 7 ? 3 : 0.55}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}
