import { useEffect, useRef, useState } from 'react';
import { Path } from 'react-native-svg';
import type { ShapeProps } from './MorphingShape';
import { frameAt, morphPath } from './shapes';

/**
 * A requestAnimationFrame loop that only re-renders this path. It shows while
 * the map's code loads, so it can't depend on Reanimated, which is part of it.
 */
export function MorphingShape({ radius, c, fill }: ShapeProps) {
  const [elapsed, setElapsed] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    let frame = 0;
    const tick = (now: number) => {
      if (start.current === null) start.current = now;
      setElapsed(now - start.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const f = frameAt(elapsed);
  return <Path d={morphPath(f.from, f.to, f.progress, f.rotation, radius, c, c)} fill={fill} />;
}
