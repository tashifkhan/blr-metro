import { useEffect, useRef, type ReactNode } from 'react';
import { Animated } from 'react-native';
import { duration as md3Duration, easing } from '../theme/motion';
import { useAppTheme } from '../theme/ThemeContext';

interface Props {
  children: ReactNode;
  /** Stagger index; each step delays the reveal by `STEP_MS`. */
  index?: number;
}

const STEP_MS = 65;
const RISE = 24;

/**
 * Fades content in with an upward drift.
 *
 * Staggering sections gives a screen a reading order — the eye follows the
 * arrival instead of meeting everything at once.
 */
export function Reveal({ children, index = 0 }: Props) {
  const progress = useRef(new Animated.Value(0)).current;
  const { animationStyle } = useAppTheme();

  useEffect(() => {
    if (animationStyle === 'none') {
      progress.setValue(1);
      return;
    }

    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: md3Duration.medium4,
      delay: index * STEP_MS,
      // Decelerate: content arrives and settles rather than easing out again.
      easing: easing.emphasizedDecelerate,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, index, animationStyle]);

  return (
    <Animated.View
      style={{
        opacity: animationStyle === 'none' ? 1 : progress,
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [animationStyle === 'slide' ? RISE : 0, 0],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}
