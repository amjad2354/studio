
import React from 'react';

export const AppLogo = ({ className }: { className?: string }) => (
  <svg
    width="56"
    height="56"
    viewBox="0 0 56 56"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <defs>
      <linearGradient id="logoGradient" x1="0" y1="28" x2="56" y2="28" gradientUnits="userSpaceOnUse">
        <stop stopColor="#4285F4" />
        <stop offset="1" stopColor="#34A853" />
      </linearGradient>
    </defs>
    <circle cx="28" cy="28" r="28" fill="url(#logoGradient)" />
    <text
      x="50%"
      y="50%"
      dy=".3em"
      textAnchor="middle"
      fill="white"
      fontSize="24"
      fontWeight="bold"
      fontFamily="Arial, sans-serif"
    >
      KM
    </text>
  </svg>
);

