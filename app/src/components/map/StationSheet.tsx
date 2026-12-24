import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useStationDetailQuery } from '../../hooks';
import { Touchable } from '../Touchable';
import { useAppTheme } from '../../theme/ThemeContext';
import { emphasis, onColor, radius, spacing } from '../../theme';
import { stationName } from '../../utils/format';
import { LINE_BY_CODE, shortLineName, type MapStation } from './networkData';
import { useAdaptedStyles } from '../../theme/useAdaptedStyles';

interface Props {
  station: MapStation;
  onClose: () => void;
  onDetails: () => void;
  onRouteFromHere: () => void;
}

/** Bottom sheet for the station picked on the map: its lines and the two next steps. */
export function StationSheet({ station, onClose, onDetails, onRouteFromHere }: Props) {
  const styles = useAdaptedStyles(baseStyles);
  const theme = useTheme();
  const { fills } = useAppTheme();
  const { data: detail } = useStationDetailQuery(station.code);

  const lines = station.lines
    .map((code) => LINE_BY_CODE.get(code))
    .filter((line, index, all): line is NonNullable<typeof line> =>
      Boolean(line) && all.findIndex((l) => l?.name === line?.name) === index,
    );

  const name = stationName(station.name);
  const kannada = detail?.station_name_kn;

  return (
    <View style={[styles.sheet, { backgroundColor: fills.containerLow }]}>
      <View style={[styles.handle, { backgroundColor: theme.colors.onSurfaceVariant }]} />

      <View style={styles.head}>
        <View
          style={[
            styles.mark,
            { backgroundColor: station.interchange ? theme.colors.primary : lines[0]?.color ?? theme.colors.primary },
          ]}
        >
          <Ionicons
            name={station.interchange ? 'swap-horizontal' : 'train'}
            size={24}
            color={station.interchange ? theme.colors.onPrimary : onColor(lines[0]?.color ?? theme.colors.primary)}
          />
        </View>
        <View style={styles.headText}>
          <Text variant="labelMedium" style={[styles.overline, { color: theme.colors.primary }]}>
            {station.interchange ? 'Interchange' : 'Station'}
          </Text>
          <Text variant="headlineSmall" numberOfLines={2} style={[emphasis.strong, { color: theme.colors.onSurface }]}>
            {name}
          </Text>
          {kannada ? (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {kannada}
            </Text>
          ) : null}
          <View style={styles.badges}>
            {lines.map((line) => (
              <View key={line.code} style={[styles.badge, { backgroundColor: line.color }]}>
                <Text variant="labelMedium" style={[emphasis.strong, { color: onColor(line.color) }]}>
                  {shortLineName(line)}
                </Text>
              </View>
            ))}
          </View>
        </View>
        <Touchable
          radius={radius.pill}
          onPress={onClose}
          accessibilityLabel="Close station"
          style={{ backgroundColor: fills.containerHigh }}
        >
          <View style={styles.close}>
            <Ionicons name="close" size={22} color={theme.colors.onSurface} />
          </View>
        </Touchable>
      </View>

      {station.approx ? (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          This station's position on the map is approximate.
        </Text>
      ) : null}

      <View style={styles.actions}>
        {/* Touchable wraps itself in a clipping view, so flex goes on a parent. */}
        <View style={styles.action}>
        <Touchable
          radius={radius.pill}
          onPress={onDetails}
          accessibilityLabel={`Details for ${name}`}
          style={{ backgroundColor: theme.colors.secondaryContainer }}
        >
          <View style={styles.actionInner}>
            <Ionicons name="information-circle-outline" size={20} color={theme.colors.onSecondaryContainer} />
            <Text variant="titleSmall" style={[emphasis.strong, { color: theme.colors.onSecondaryContainer }]}>
              Details
            </Text>
          </View>
        </Touchable>
        </View>
        <View style={[styles.action, styles.actionWide]}>
        <Touchable
          radius={radius.pill}
          haptic="press"
          onPress={onRouteFromHere}
          accessibilityLabel={`Plan a route from ${name}`}
          style={{ backgroundColor: theme.colors.primary }}
        >
          <View style={styles.actionInner}>
            <Ionicons name="navigate-outline" size={20} color={theme.colors.onPrimary} />
            <Text variant="titleSmall" style={[emphasis.strong, { color: theme.colors.onPrimary }]}>
              Route from here
            </Text>
          </View>
        </Touchable>
        </View>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.base,
    paddingTop: 10,
    paddingBottom: spacing.lg,
    gap: spacing.base,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  handle: {
    width: 32,
    height: 4,
    borderRadius: 2,
    opacity: 0.4,
    alignSelf: 'center',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  mark: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  overline: {
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontWeight: '600',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  badge: {
    height: 24,
    paddingHorizontal: spacing.sm,
    borderRadius: 6,
    justifyContent: 'center',
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
  actionWide: {
    flex: 1.4,
  },
  actionInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
  },
});
