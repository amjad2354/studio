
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
      d="M14.5 38V18h5.2l4.8 10.5L29.3 18h5.2v20h-4V24.5l-5.1 13.5h-2.1L18.5 24.5V38h-4zM36.5 38V18h11v4h-7v6h6v4h-6v6h7v4h-11z"
      fill="white"
    />
  </svg>
);
