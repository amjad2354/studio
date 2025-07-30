import React from 'react';

export const AppLogo = ({ className }: { className?: string }) => (
  <svg
    width="50"
    height="28"
    viewBox="0 0 132 74"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <defs>
      <linearGradient id="logoGradient" x1="0" y1="37" x2="132" y2="37" gradientUnits="userSpaceOnUse">
        <stop stopColor="#87E0C0" />
        <stop offset="0.3" stopColor="#6B88E8" />
        <stop offset="0.7" stopColor="#A1389D" />
        <stop offset="1" stopColor="#E6007A" />
      </linearGradient>
    </defs>
    <path
      d="M0 0 L22 0 L40 37 L22 74 L0 74 L18 37 Z M26 0 L48 0 L66 37 L48 74 L26 74 L44 37 Z M68 0 L90 0 L111 42 L132 0 L132 74 L110 74 L89 32 L68 74 Z"
      fill="url(#logoGradient)"
    />
  </svg>
);
