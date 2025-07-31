import React from 'react';

export const AppLogo = ({ className }: { className?: string }) => (
  <svg
    width="42"
    height="42"
    viewBox="0 0 42 42"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <defs>
      <linearGradient id="logoGradient" x1="0" y1="21" x2="42" y2="21" gradientUnits="userSpaceOnUse">
        <stop stopColor="#4285F4" />
        <stop offset="1" stopColor="#34A853" />
      </linearGradient>
    </defs>
    <path
      d="M21 0C9.40202 0 0 9.40202 0 21C0 32.598 9.40202 42 21 42C32.598 42 42 32.598 42 21C42 9.40202 32.598 0 21 0ZM28.5 29.5L20 21L28.5 12.5L32.5 14.5L24 21L32.5 27.5L28.5 29.5ZM13.5 29.5L9.5 27.5L18 21L9.5 14.5L13.5 12.5L22 21L13.5 29.5Z"
      fill="url(#logoGradient)"
    />
  </svg>
);
