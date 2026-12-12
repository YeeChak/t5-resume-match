import { useEffect, useRef } from 'react';
import { animate } from 'motion/mini';

// Decorative only. The workspace stays usable without animation or a GPU.
export default function Flight() {
  const plane = useRef<SVGGElement>(null);
  useEffect(() => {
    if (!plane.current?.animate || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return;
    const entry = animate(
      plane.current,
      {
        transform: ['translate(-60px,28px) rotate(6deg)', 'translate(0,0) rotate(0deg)'],
      },
      { duration: 0.85, ease: [0.16, 1, 0.3, 1] },
    );
    const stop = () => entry.cancel();
    media.addEventListener('change', stop);
    return () => {
      media.removeEventListener('change', stop);
      stop();
    };
  }, []);
  return (
    <svg className="flight" viewBox="0 0 540 280" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="wing" x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#c1daff" />
          <stop offset=".63" stopColor="#f6fbff" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <linearGradient id="keel" x2=".82" y2=".4">
          <stop stopColor="#4361ca" />
          <stop offset="1" stopColor="#a1c7ff" />
        </linearGradient>
        <pattern id="flight-grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".9" fill="#fff" opacity=".32" />
        </pattern>
      </defs>
      <circle cx="318" cy="146" r="191" fill="url(#flight-grid)" />
      <g stroke="#fff" fill="none" opacity=".22">
        <circle cx="318" cy="146" r="116" />
        <circle cx="318" cy="146" r="161" />
        <path d="M65 146h475M318 -10v310" />
      </g>
      <path
        d="M-14 256C126 283 161 161 100 179S165 287 280 158"
        stroke="#d2e7ff"
        strokeWidth="1.8"
        strokeDasharray="5 7"
        strokeLinecap="round"
        fill="none"
      />
      <g fill="#c4fcec">
        <path d="M158 55q1 12 12 13-11 1-12 13-1-12-12-13 11-1 12-13M444 169q1 15 15 16-14 1-15 16-1-15-15-16 14-1 15-16" />
        <circle cx="202" cy="146" r="3" />
        <circle cx="479" cy="146" r="3" />
        <circle cx="318" cy="30" r="3" />
      </g>
      <g ref={plane} className="paper-plane">
        <path fill="url(#keel)" d="M241 128 264 211 437 46Z" />
        <path fill="#3149aa" d="M264 211 284 152 437 46Z" />
        <path fill="#fff" d="M156 102 437 46 244 139Z" />
        <path fill="url(#wing)" d="M274 151 437 46 358 234Z" />
        <path fill="#f2f9ff" d="M274 151 437 46 299 145Z" opacity=".75" />
      </g>
    </svg>
  );
}
