import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResumeValues } from './controller-types';

function cloneValues(values: ResumeValues): ResumeValues {
  return {
    raw_text: values.raw_text,
    name: values.name,
    education: values.education,
    skills: values.skills,
    experience: [...values.experience],
  };
}

function sameValues(a: ResumeValues, b: ResumeValues): boolean {
  return (
    a.raw_text === b.raw_text &&
    a.name === b.name &&
    a.education === b.education &&
    a.skills === b.skills &&
    a.experience.length === b.experience.length &&
    a.experience.every((item, idx) => item === b.experience[idx])
  );
}

/**
 * Lightweight Undo/Redo history stack for the Resume Document Canvas.
 * Coalesces rapid typing within 600ms into a single undo frame while
 * immediately snapshotting discrete actions (skill toggle, AI apply, reorder).
 */
export function useResumeHistory(
  current: ResumeValues | undefined,
  onRestore: (snapshot: ResumeValues) => void,
) {
  const pastRef = useRef<ResumeValues[]>([]);
  const futureRef = useRef<ResumeValues[]>([]);
  const lastRef = useRef<ResumeValues | null>(null);
  const lastTimeRef = useRef(0);
  const restoringRef = useRef(false);
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });

  useEffect(() => {
    if (!current) return;
    if (restoringRef.current) {
      restoringRef.current = false;
      lastRef.current = cloneValues(current);
      return;
    }
    const prev = lastRef.current;
    if (!prev) {
      lastRef.current = cloneValues(current);
      return;
    }
    if (sameValues(prev, current)) return;

    const now = Date.now();
    const shouldPush =
      now - lastTimeRef.current > 600 ||
      prev.experience.length !== current.experience.length ||
      prev.skills !== current.skills;

    if (shouldPush) {
      pastRef.current = [...pastRef.current.slice(-39), prev];
      futureRef.current = [];
      setCounts({ undo: pastRef.current.length, redo: 0 });
    }
    lastTimeRef.current = now;
    lastRef.current = cloneValues(current);
  }, [current]);

  const snapshotNow = useCallback((values: ResumeValues) => {
    const snap = cloneValues(values);
    const tail = pastRef.current[pastRef.current.length - 1];
    if (!tail || !sameValues(tail, snap)) {
      pastRef.current = [...pastRef.current.slice(-39), snap];
      futureRef.current = [];
      setCounts({ undo: pastRef.current.length, redo: 0 });
    }
    lastTimeRef.current = 0;
  }, []);

  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev || !lastRef.current) return false;
    futureRef.current.push(cloneValues(lastRef.current));
    restoringRef.current = true;
    setCounts({ undo: pastRef.current.length, redo: futureRef.current.length });
    onRestore(cloneValues(prev));
    return true;
  }, [onRestore]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next || !lastRef.current) return false;
    pastRef.current.push(cloneValues(lastRef.current));
    restoringRef.current = true;
    setCounts({ undo: pastRef.current.length, redo: futureRef.current.length });
    onRestore(cloneValues(next));
    return true;
  }, [onRestore]);

  return {
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
    undo,
    redo,
    snapshotNow,
  };
}
