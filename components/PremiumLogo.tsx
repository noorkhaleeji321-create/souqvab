import React from 'react';

export const PremiumLogo = ({ className = "w-9 h-9", chipColor = "#2C2A26" }: { className?: string, chipColor?: string }) => (
  <svg 
    viewBox="0 0 100 100" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg" 
    className={`${className} shrink-0`}
    style={{ color: chipColor }}
  >
    {/* Minimalist Architectural Shopping Bag / Marketplace Crest for SOUQVAB */}
    <rect x="12" y="12" width="76" height="76" rx="20" stroke="currentColor" strokeWidth="5" fill="none" />
    {/* Bag handle arch */}
    <path d="M 36 36 V 29 C 36 21 42 16 50 16 C 58 16 64 21 64 29 V 36" stroke="#D97706" strokeWidth="5.5" strokeLinecap="round" fill="none" />
    {/* Bag body outline */}
    <path d="M 27 36 H 73 L 77 75 C 77.5 79 74.5 82 70.5 82 H 29.5 C 25.5 82 22.5 79 23 75 L 27 36 Z" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" fill="none" />
    {/* Monogram S */}
    <text x="50" y="67" fill="currentColor" fontFamily="Georgia, serif" fontWeight="bold" fontSize="26" textAnchor="middle">S</text>
  </svg>
);
