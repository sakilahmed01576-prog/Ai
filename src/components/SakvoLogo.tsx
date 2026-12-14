import React from 'react';

interface SakvoLogoProps {
  size?: number;
  glow?: boolean;
  className?: string;
}

export const SakvoLogo: React.FC<SakvoLogoProps> = ({
  size = 36,
  glow = true,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="SAKVO AI Logo"
      className={`${glow ? 'drop-shadow-[0_0_12px_rgba(59,130,246,0.45)]' : ''} ${className}`}
    >
      <defs>
        <linearGradient id="sakvoGradMain" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id="sakvoGradInner" x1="16" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#A5B4FC" />
        </linearGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        className="fill-[#0B142B] stroke-blue-500/40"
        strokeWidth="1.5"
      />
      <path
        d="M42.5 18.5C38.8 15.2 33.4 14.3 28.4 15.4C22.4 16.7 18.2 21.1 18.2 26.2C18.2 31.8 23.1 34.4 30.8 36.2C37.2 37.7 40.6 39.2 40.6 42.6C40.6 46.1 36.8 48.6 31.4 48.6C26.5 48.6 22.1 46.8 19.2 43.9"
        stroke="url(#sakvoGradMain)"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M42.5 18.5C38.8 15.2 33.4 14.3 28.4 15.4C22.4 16.7 18.2 21.1 18.2 26.2C18.2 31.8 23.1 34.4 30.8 36.2C37.2 37.7 40.6 39.2 40.6 42.6C40.6 46.1 36.8 48.6 31.4 48.6C26.5 48.6 22.1 46.8 19.2 43.9"
        stroke="url(#sakvoGradInner)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.75"
      />
    </svg>
  );
};
