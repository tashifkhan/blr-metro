import { Path } from 'react-native-svg';
import Animated, { useAnimatedProps, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { frameAt, morphPath } from './shapes';

export interface ShapeProps {
  radius: number;
  c: number;
  fill: string;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The path is computed on the UI thread, so a loading screen costs no React renders. */
export function MorphingShape({ radius, c, fill }: ShapeProps) {
  const elapsed = useSharedValue(0);
  useFrameCallback((frame) => {
    elapsed.value += frame.timeSincePreviousFrame ?? 0;
  });
  const animatedProps = useAnimatedProps(() => {
    const f = frameAt(elapsed.value);
    return { d: morphPath(f.from, f.to, f.progress, f.rotation, radius, c, c) };
  });
  return <AnimatedPath animatedProps={animatedProps} fill={fill} />;
}
