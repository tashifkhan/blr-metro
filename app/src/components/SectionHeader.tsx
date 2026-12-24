import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { Touchable } from './Touchable';
import { spacing, radius, emphasis } from '../theme';

interface Props {
  title: string;
  /** Trailing tally, e.g. the number of items in the section. */
  count?: number;
  action?: string;
  onAction?: () => void;
}

/**
 * Section heading.
 *
 * A sentence-case title in the M3 title size with a plain text action on the
 * right. No glyph: one on every heading competed with the content below.
 */
export function SectionHeader({ title, count, action, onAction }: Props) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <Text
        variant="titleMedium"
        accessibilityRole="header"
        style={[emphasis.strong, styles.title, { color: theme.colors.onSurface }]}
      >
        {title}
      </Text>
      {count !== undefined && (
        <Text
          variant="labelMedium"
          style={[emphasis.heavy, { color: theme.colors.onSurfaceVariant }]}
        >
          {count}
        </Text>
      )}
      {action && onAction ? (
        <Touchable
          radius={radius.pill}
          onPress={onAction}
          accessibilityLabel={`${action}, ${title}`}
        >
          <View style={styles.action}>
            <Text variant="labelLarge" style={[emphasis.strong, { color: theme.colors.primary }]}>
              {action}
            </Text>
          </View>
        </Touchable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  title: {
    flex: 1,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
});
