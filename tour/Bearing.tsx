import React from "react";

// The plan's negative Z axis is north. Rotate the dial with the camera,
// keeping the cardinal letters upright even after a full turn.
export function Bearing({
  dial,
}: {
  dial: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      className="av-bearing"
      role="img"
      aria-label="Plan compass. The gold needle points north"
    >
      <div ref={dial}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r="31"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeDasharray="1 7.116"
          />
          <path d="M50 21 59 55 50 50 41 55Z" fill="#ffda91" />
          <path d="M50 79 59 55 50 50 41 55Z" fill="#f3f3ed" />
        </svg>
        {["N", "E", "S", "W"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
    </div>
  );
}
