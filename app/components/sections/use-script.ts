import { useCallback, useEffect, useRef, useState } from 'react';

/** One beat of a story: wait that many milliseconds, then change the state. */
export type Beat<S> = readonly [wait: number, change: (state: S) => S];

/**
 * Plays a script in an endless loop while the stage is in view. As rendered (no script, or reduced motion) the stage
 * shows `still`, the end of the story, and stays there. A click or the focus-only key pauses it. A story that has left
 * the window starts over when it comes back; in a hidden tab it waits.
 */
export function useScript<S>(script: readonly Beat<S>[], start: S, still: S) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ state, next }, set] = useState({ state: still, next: 0 });
  const [moving, setMoving] = useState(false);
  const [seen, setSeen] = useState(false);
  const [stopped, setStopped] = useState(false);
  const first = useRef(start);

  useEffect(() => {
    const stage = ref.current;
    if (!stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    set({ state: first.current, next: 0 });
    setMoving(true);
    // In view: half of the stage, or half of the window for a stage taller than that.
    let inView = false;
    const update = () => setSeen(inView && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRect.height >= Math.min(entry.boundingClientRect.height, window.innerHeight) * 0.5;
        if (!entry.isIntersecting) set({ state: first.current, next: 0 });
        update();
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    observer.observe(stage);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!moving || !seen || stopped) return;
    const [wait, change] = script[next];
    const timer = setTimeout(() => set((now) => ({ state: change(now.state), next: (now.next + 1) % script.length })), wait);
    return () => clearTimeout(timer);
  }, [moving, seen, stopped, next, script]);

  const toggle = useCallback(() => setStopped((is) => !is), []);
  // `running`: the stage is being watched and not paused; whatever moves by itself stops with it.
  return { ref, state, stopped, toggle, running: moving && seen && !stopped };
}

/** One beat for each letter of `text`: a hand typing it. */
export function typing<S>(text: string, pace: number, change: (state: S, typed: string) => S): Beat<S>[] {
  return Array.from(text, (_, i): Beat<S> => [pace, (state) => change(state, text.slice(0, i + 1))]);
}
