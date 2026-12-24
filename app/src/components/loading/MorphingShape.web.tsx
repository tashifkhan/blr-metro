import { useEffect, useRef } from 'react';
import type { ShapeProps } from './MorphingShape';
import { frameAt, morphPath } from './shapes';

function pathAt(elapsed: number, radius: number, c: number): string {
  const f = frameAt(elapsed);
  return morphPath(f.from, f.to, f.progress, f.rotation, radius, c, c);
}

/**
 * Writes the path straight to the element each frame, so a loading screen
 * costs no React renders. It shows while the map's code loads, so it can't
 * depend on Reanimated, which is part of that download.
 */
export function MorphingShape({ radius, c, fill }: ShapeProps) {
  const path = useRef<SVGPathElement>(null);
  useEffect(() => {
    let start = 0;
    let frame = requestAnimationFrame(function tick(now) {
      start ||= now;
      path.current?.setAttribute('d', pathAt(now - start, radius, c));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [radius, c]);
  return <path ref={path} d={pathAt(0, radius, c)} fill={fill} />;
}
