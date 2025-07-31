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
      d="M21 42C32.598 42 42 32.598 42 21C42 9.402 32.598 0 21 0C9.402 0 0 9.402 0 21C0 32.598 9.402 42 21 42Z"
      fill="white"
    />
    <g fill="url(#logoGradient)">
      <path d="M21 21C28.1797 21 34 18.866 34 16C34 13.134 28.1797 11 21 11C13.8203 11 8 13.134 8 16C8 18.866 13.8203 21 21 21Z" />
      <path d="M8 22C8 24.866 13.8203 27 21 27C28.1797 27 34 24.866 34 22V25C34 27.866 28.1797 30 21 30C13.8203 30 8 27.866 8 25V22Z" />
       <path d="M8 28C8 30.866 13.8203 33 21 33C28.1797 33 34 30.866 34 28V31C34 33.866 28.1797 36 21 36C13.8203 36 8 33.866 8 31V28Z" opacity="0.6"/>
    </g>
  </svg>
);
