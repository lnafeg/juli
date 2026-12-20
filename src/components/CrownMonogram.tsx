import React from "react";

interface CrownMonogramProps {
  className?: string;
}

export function CrownMonogram({ className = "h-8 w-8" }: CrownMonogramProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="1.5"
        y="1.5"
        width="45"
        height="45"
        rx="10"
        stroke="currentColor"
        strokeOpacity="0.32"
        strokeWidth="1.2"
      />
      <path
        d="M13 17L18 11L24 15.5L30 11L35 17H13Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M27.5 21V32.5C27.5 36.2 25 38.5 21.5 38.5C19 38.5 17 37.4 16 35.7"
        stroke="#F5EFEA"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="27.5" cy="18.6" r="1.4" fill="#FF2D78" />
    </svg>
  );
}
