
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
      d="M17.12,38.48V17.52h4.24v8.48l5.84-8.48h4.48l-6.52,9.44l6.8,11.52h-4.64l-6.04-10.24v10.24H17.12z M33.28,38.48V17.52h3.84l5.6,12.08l5.6-12.08h3.84v20.96h-3.84V25.2l-5.6,12.08h-1.28l-5.6-12.08v13.28H33.28z"
      fill="white"
    />
  </svg>
);
