import React from 'react';

/**
 * ScoreGauge Component
 * Renders an animated SVG circle indicator displaying performance scores.
 * @param {object} props 
 * @param {number} props.score - 0-100 score value
 * @param {string} props.label - Category name (e.g. 'Performance')
 * @param {'small'|'large'} props.size - Size level
 */
export default function ScoreGauge({ score, label, size = 'small' }) {
  const isLarge = size === 'large';
  const radius = isLarge ? 55 : 40;
  const stroke = isLarge ? 8 : 6;
  const normalizedRadius = radius - stroke * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  // Determine dynamic colors according to standard score tiering
  let circleColor = 'stroke-red-500';
  let textColor = 'text-red-400';
  let glowColor = 'rgba(239, 68, 68, 0.12)';

  if (score >= 80) {
    circleColor = 'stroke-emerald-500';
    textColor = 'text-emerald-400';
    glowColor = 'rgba(16, 185, 129, 0.12)';
  } else if (score >= 50) {
    circleColor = 'stroke-amber-500';
    textColor = 'text-amber-400';
    glowColor = 'rgba(245, 158, 11, 0.12)';
  }

  return (
    <div className="flex flex-col items-center justify-center p-2 text-center">
      <div 
        className="relative flex items-center justify-center rounded-full transition-shadow duration-300"
        style={{
          boxShadow: isLarge ? `0 0 40px ${glowColor}` : 'none',
          backgroundColor: isLarge ? 'rgba(18, 24, 41, 0.4)' : 'transparent',
          padding: isLarge ? '8px' : '0'
        }}
      >
        <svg
          height={radius * 2}
          width={radius * 2}
          className="transform -rotate-90 select-none"
        >
          {/* Underlay Track */}
          <circle
            className="stroke-dark-700/80"
            fill="transparent"
            strokeWidth={stroke}
            r={normalizedRadius}
            cx={radius}
            cy={radius}
          />
          {/* Animated Overlay */}
          <circle
            className={`transition-all duration-1000 ease-out ${circleColor}`}
            fill="transparent"
            strokeWidth={stroke}
            strokeDasharray={circumference + ' ' + circumference}
            style={{ strokeDashoffset }}
            strokeLinecap="round"
            r={normalizedRadius}
            cx={radius}
            cy={radius}
          />
        </svg>
        <div className="absolute flex flex-col items-center justify-center">
          <span className={`font-black ${isLarge ? 'text-3xl md:text-4xl' : 'text-xl'} ${textColor}`}>
            {score}
          </span>
        </div>
      </div>
      {label && (
        <span className={`font-bold tracking-wider uppercase mt-3 text-gray-400 ${isLarge ? 'text-sm' : 'text-xs'}`}>
          {label}
        </span>
      )}
    </div>
  );
}
