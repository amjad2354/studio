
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
    <path
      d="M16 38V18h4.5v10l6-10h4.5l-6.5 10 6.5 10h-4.5l-6-10v10H16z M32 38V18h4.5l5 10 5-10h4.5v20h-4.5V26l-5 12h-1l-5-12v12H32z"
      fill="white"
      style={{ transform: 'scale(0.8) translate(7px, 3px)' }}
    />
  </svg>
);
