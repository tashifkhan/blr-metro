import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { onColor } from '../theme';
import { useAppTheme } from '../theme/ThemeContext';
import type { MetroLine } from '../types';

/** Badge letter: the first letter of the line's name. */
export function lineGlyph(line: Pick<MetroLine, 'name'>): string {
  return line.name.charAt(0).toUpperCase();
}

interface Props {
  color: string;
  glyph: string;
  size?: number;
}

/** Rounded-square badge in the line colour carrying its number or letter. */
export function LineGlyph({ color, glyph, size = 40 }: Props) {
  const { look } = useAppTheme();
  const borderRadius = look.style === 'material' ? Math.round(size * 0.32) : look.radius.badge;
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius, backgroundColor: color },
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: onColor(color), fontSize: Math.round(size * (glyph.length > 1 ? 0.36 : 0.44)) },
        ]}
      >
        {glyph}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '700',
  },
});
