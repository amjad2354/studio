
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
      d="M16.9131 38V18.8H23.5131L27.6331 29.72L31.7531 18.8H38.3531V38H33.5531V23.6L28.5531 38H26.7131L21.7131 23.6V38H16.9131Z"
      fill="white"
    />
  </svg>
);
