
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
      d="M16 38V18h4.5l6 10v-10h4.5v20h-4.5l-6-10v10h-4.5z M32 38V18h5l4 12 4-12h5v20h-4.5V24l-4.5 14h-1l-4.5-14v14h-4.5z"
      fill="white"
      style={{ transform: 'scale(0.9) translate(3px, 0px)' }}
    />
  </svg>
);
