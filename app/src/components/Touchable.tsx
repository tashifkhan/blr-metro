import { useCallback, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { TouchableRipple, useTheme } from 'react-native-paper';
import { radius as radii, tint } from '../theme';
import { useHaptics } from '../hooks/useHaptics';
import { useAppTheme } from '../theme/ThemeContext';
import { adaptRadius } from '../theme/look';

interface Props {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  children: ReactNode;
  /** Corner radius; the ripple is clipped to it. Defaults to the card radius. */
  radius?: number;
  style?: StyleProp<ViewStyle>;
  /** Interaction intent; the shared policy silences routine taps. */
  haptic?: 'navigate' | 'select' | 'press' | false;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'link' | 'tab' | 'checkbox' | 'radio';
  accessibilityState?: { selected?: boolean; disabled?: boolean; expanded?: boolean };
}

/**
 * Tappable surface carrying a Material 3 state layer.
 *
 * Wraps Paper's `TouchableRipple` so every interactive element gets the same
 * ripple, corner clipping and accessibility wiring. Prefer this over a bare
 * `Pressable`, which gives no visual response to touch at all.
 */
export function Touchable({
  onPress,
  onLongPress,
  disabled,
  children,
  radius: requestedRadius = radii.card,
  style,
  haptic = 'navigate',
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  accessibilityState,
}: Props) {
  const theme = useTheme();
  const { look } = useAppTheme();
  const radius = adaptRadius(look, requestedRadius);
  const haptics = useHaptics();

  const handlePress = useCallback(() => {
    if (disabled || !onPress) return;
    const unchangedSelection = haptic === 'select' && accessibilityState?.selected;
    if (haptic && !unchangedSelection) haptics[haptic]();
    onPress?.();
  }, [disabled, haptic, haptics, onPress, accessibilityState?.selected]);

  const handleLongPress = useCallback(() => {
    if (disabled || !onLongPress) return;
    // Confirm a recognized long press with light feedback.
    // `haptic={false}` hands feedback to the caller.
    if (haptic) haptics.longPress();
    onLongPress();
  }, [disabled, haptic, haptics, onLongPress]);

  const content = (
    <TouchableRipple
      onPress={handlePress}
      onLongPress={onLongPress ? handleLongPress : undefined}
      disabled={disabled || !onPress}
      borderless
      // Scheme colors are `rgb(...)` strings, so the M3 12% pressed state layer
      // has to be composed rather than appended as a hex alpha suffix.
      rippleColor={tint(theme.colors.onSurface, 0.12)}
      style={[{ borderRadius: radius }, style]}
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: disabled || !onPress, ...accessibilityState }}
    >
      <View>{children}</View>
    </TouchableRipple>
  );

  return <View style={[styles.clip, { borderRadius: radius }]}>{content}</View>;
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
});
