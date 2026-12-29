import { TeamSymbol } from '../game/types';

interface TeamGlyphProps {
  symbol: TeamSymbol;
  color: string;
  size?: number;
}

export function TeamGlyph({ symbol, color, size = 14 }: TeamGlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {symbol === 'diamond' && <path d="M8 1.2L14.5 8L8 14.8L1.5 8Z" fill={color} />}
      {symbol === 'triangle' && <path d="M14.2 8L2.6 1.6V14.4Z" fill={color} />}
      {symbol === 'hex' && (
        <path d="M8 1.2L14 4.6V11.4L8 14.8L2 11.4V4.6Z" fill={color} />
      )}
      {symbol === 'square' && (
        <rect x="2.6" y="2.6" width="10.8" height="10.8" rx="1.6" fill={color} />
      )}
      {symbol === 'cross' && (
        <path
          d="M6 1.6H10V6H14.4V10H10V14.4H6V10H1.6V6H6V1.6Z"
          fill={color}
        />
      )}
      {symbol === 'circle' && <circle cx="8" cy="8" r="6" fill={color} />}
    </svg>
  );
}
