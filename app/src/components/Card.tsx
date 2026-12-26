import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';
import { radius as radii } from '../theme';
import { adaptRadius } from '../theme/look';

interface Props {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  /**
   * Which surface container the card sits on. `low` is a resting card,
   * `default` one step up.
   */
  tone?: 'low' | 'default';
}

/**
 * A tonal container.
 *
 * Material You separates surfaces by tone rather than shadow, so a card is a
 * step up the surface container ladder from the page. Dark mode keeps a faint
 * hairline because AMOLED black against the first container step is too close
 * to see on some panels.
 */
export function Card({ children, style, radius = radii.card, tone = 'low' }: Props) {
  const { fills, look } = useAppTheme();
  const background = tone === 'default' ? fills.container : fills.containerLow;

  return (
    <View
      style={[
        styles.base,
        { borderRadius: adaptRadius(look, radius), borderColor: fills.hairline, backgroundColor: background },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
  },
});
