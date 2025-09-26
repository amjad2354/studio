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
      d="M14.5 38V18H19.5L24.5 28L19.5 38H14.5ZM19.5 28L24.5 18H29.5L19.5 38V18ZM29 38V18.8H35.6L39.72 29.72L43.84 18.8H50.44V38H45.64V23.6L40.64 38H38.8L33.8 23.6V38H29Z"
      fill="white"
    />
  </svg>
);
