import { useEffect, useRef } from 'react';
import { animate } from 'motion/mini';

// Text remains the source of truth when animation or SVG is unavailable.
export default function ProgressDial({ completed }: { completed: readonly boolean[] }) {
  const dial = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!dial.current?.animate || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return;
    const entry = animate(dial.current, { opacity: [0, 1] }, { duration: 0.24 });
    const stop = () => entry.cancel();
    media.addEventListener('change', stop);
    return () => {
      media.removeEventListener('change', stop);
      stop();
    };
  }, []);
  const done = completed.filter(Boolean).length;
  return (
    <div className="progress-dial" aria-hidden="true">
      <svg ref={dial} viewBox="0 0 100 100" focusable="false">
        {completed.map((isDone, i) => (
          <circle
            key={i}
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke={isDone ? 'var(--accent)' : '#dae4f3'}
            strokeWidth="6"
            pathLength="100"
            strokeDasharray="23.5 76.5"
            transform={`rotate(${i * 90 - 87.3} 50 50)`}
          />
        ))}
      </svg>
      <strong>{done * 25}%</strong>
      <span>完成度</span>
    </div>
  );
}
