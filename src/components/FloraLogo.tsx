import React from 'react';

interface FloraLogoProps {
  size?: number;
  withBackdrop?: boolean;
  className?: string;
}

export const FloraLogo: React.FC<FloraLogoProps> = ({
  size = 40,
  withBackdrop = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden shrink-0 select-none ${
        withBackdrop
          ? 'rounded-[26%] border border-[#b5f584]/25 shadow-[0_8px_22px_rgba(0,0,0,0.42)] bg-[#06140b]'
          : 'rounded-full bg-[#06140b]'
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/berat-icon.png"
        alt="BERAT Flora AI simgesi"
        draggable={false}
        className={`w-full h-full object-cover ${withBackdrop ? 'scale-[1.06]' : 'scale-[1.22]'}`}
      />
    </span>
  );
};
