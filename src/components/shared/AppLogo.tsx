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
      d="M21 0C9.402 0 0 9.402 0 21C0 32.598 9.402 42 21 42C32.598 42 42 32.598 42 21C42 9.402 32.598 0 21 0Z"
      fill="url(#logoGradient)"
    />
    <path
      d="M12 12V30H15V22L19 30H22L17 21L22 12H19L15 19L15 12H12ZM24 12V30H27V19L30 25L33 19V30H36V12H33L30 18L27 12H24Z"
      fill="white"
    />
  </svg>
);
