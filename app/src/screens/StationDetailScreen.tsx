import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NavigationProp, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, useTheme } from 'react-native-paper';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useStationDetailQuery } from '../hooks';
import { LoadingState } from '../components/LoadingState';
import { OfflineNote } from '../components/OfflineNote';
import { ErrorState } from '../components/ErrorState';
import { Touchable } from '../components/Touchable';
import { SectionHeader } from '../components/SectionHeader';
import { Reveal } from '../components/Reveal';
import { StationLineChip } from '../components/StationLineChip';
import { LineGlyph, lineGlyph } from '../components/LineGlyph';
import { StationMap } from '../components/map/StationMap';
import { useAppTheme } from '../theme/ThemeContext';
import type { HomeStackParamList, RootTabParamList } from '../navigation/types';
import { spacing, shape, radius, emphasis, tabular, duration, easing } from '../theme';
import { stationName } from '../utils/format';
import { stationCoords } from '../utils/stationCoords';
import { useAdaptedStyles } from '../theme/useAdaptedStyles';

type Route = RouteProp<HomeStackParamList, 'StationDetail'>;
type Nav = NativeStackNavigationProp<HomeStackParamList, 'StationDetail'>;
type IconName = keyof typeof Ionicons.glyphMap;

const OUTER = shape.xl;
const INNER = shape.sm;

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function corners(first: boolean, last: boolean, outer: number, inner: number) {
  return {
    borderTopLeftRadius: first ? outer : inner,
    borderTopRightRadius: first ? outer : inner,
    borderBottomLeftRadius: last ? outer : inner,
    borderBottomRightRadius: last ? outer : inner,
  };
}

interface RowProps {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}

/**
 * Segmented list: separate tiles with 3pt gaps and only the outer corners of
 * the group fully rounded.
 */
function Group({ rows }: { rows: RowProps[] }) {
  const styles = useAdaptedStyles(baseStyles);
  const theme = useTheme();
  const { fills, look } = useAppTheme();
  const outer = look.style === 'material' ? OUTER : look.radius.hero;
  const inner = look.style === 'material' ? INNER : 0;

  return (
    <View style={styles.group}>
      {rows.map((row, index) => {
        const first = index === 0;
        const last = index === rows.length - 1;
        const body = (
          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: fills.containerHigh }]}>
              <Ionicons name={row.icon} size={18} color={theme.colors.primary} />
            </View>
            <View style={styles.rowText}>
              <Text variant="titleSmall" style={[emphasis.strong, { color: theme.colors.onSurface }]}>
                {row.title}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {row.subtitle}
              </Text>
            </View>
            {row.onPress ? (
              <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceVariant} />
            ) : null}
          </View>
        );
        const style = [corners(first, last, outer, inner), { backgroundColor: fills.containerLow }];
        return row.onPress ? (
          <Touchable
            key={`${row.title}-${index}`}
            radius={first || last ? OUTER : INNER}
            onPress={row.onPress}
            accessibilityLabel={row.accessibilityLabel ?? row.title}
            style={style}
          >
            {body}
          </Touchable>
        ) : (
          <View key={`${row.title}-${index}`} style={style}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useAdaptedStyles(baseStyles);
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export function StationDetailScreen() {
  const styles = useAdaptedStyles(baseStyles);
  const route = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const { stationCode } = route.params;
  const theme = useTheme();
  const { fills, animationStyle, look } = useAppTheme();
  const { data: station, isLoading, isError, isOfflineCopy, refetch } = useStationDetailQuery(stationCode);

  // The page opens on the summary card. Everything else waits behind "More
  // details", and the choice lasts only for this visit to this station. The
  // map sheet already shows that summary, so its Details button opens the page
  // expanded rather than asking for a second tap.
  // On the web the flag round-trips through the URL as the string "true".
  const openExpanded = String(route.params.expanded) === 'true';
  const [expanded, setExpanded] = useState(openExpanded);
  const reveal = useRef(new Animated.Value(0)).current;
  const animate = animationStyle !== 'none';
  useEffect(() => {
    setExpanded(openExpanded);
  }, [stationCode, openExpanded]);
  useEffect(() => {
    if (!expanded) {
      reveal.setValue(0);
      return;
    }
    if (!animate) {
      reveal.setValue(1);
      return;
    }
    Animated.timing(reveal, {
      toValue: 1,
      duration: duration.medium2,
      easing: easing.emphasizedDecelerate,
      useNativeDriver: true,
    }).start();
  }, [expanded, animate, reveal]);

  // The station name leads the page in large type, so the app bar stays empty
  // instead of repeating it in capitals.
  useLayoutEffect(() => {
    navigation.setOptions({ title: '' });
  }, [navigation]);

  if (isLoading) return <LoadingState message="Loading station details..." />;
  if (isError && !station) {
    return <ErrorState message="Could not load station details" onRetry={refetch} />;
  }
  if (!station) return <ErrorState message="Station not found" />;

  const name = stationName(station.station_name);
  const isInterchange = Boolean(station.interchange) || station.metro_lines.length > 1;
  const coords = stationCoords(station.station_code, station.latitude, station.longitude);

  const routeFromHere = () =>
    navigation
      .getParent<NavigationProp<RootTabParamList>>()
      ?.navigate('HomeTab', {
        screen: 'Home',
        params: { presetFrom: { code: station.station_code, name: station.station_name } },
      });

  const openOnNetworkMap = () =>
    navigation
      .getParent<NavigationProp<RootTabParamList>>()
      ?.navigate('MapTab', { screen: 'MetroMap', params: { focusCode: station.station_code } });

  const openMaps = () =>
    Linking.openURL(
      `https://www.google.com/maps/search/?api=1&query=${coords!.latitude},${coords!.longitude}`,
    ).catch(() => undefined);

  const openStation = (code: string, stationTitle: string) =>
    navigation.push('StationDetail', { stationCode: code, stationName: stationTitle });

  const aboutRows: RowProps[] = [];
  aboutRows.push({ icon: 'barcode-outline', title: station.station_code, subtitle: 'Station code' });
  if (coords) {
    aboutRows.unshift({
      icon: 'navigate-outline',
      title: 'Directions',
      subtitle: 'Open this station in maps',
      onPress: openMaps,
      accessibilityLabel: 'Directions to this station',
    });
    aboutRows.push({
      icon: 'location-outline',
      title: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
      subtitle: 'Coordinates',
      onPress: openMaps,
      accessibilityLabel: 'Open this station in maps',
    });
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {isOfflineCopy ? (
        <OfflineNote message="Saved station details from your last visit." />
      ) : null}

      {/* Where the station sits on the network, above the summary card,
          like the map tab with a station selected. */}
      <Reveal index={0}>
        <StationMap
          code={station.station_code}
          onOpenMap={openOnNetworkMap}
          onSelectStation={(code, name) => openStation(code, stationName(name))}
        />
      </Reveal>

      {/* Header card, the same layout as the station sheet on the map. */}
      <Reveal index={0}>
        <View style={[styles.header, { backgroundColor: fills.containerLow }]}>
          <View style={styles.headTop}>
            {isInterchange || !station.metro_lines[0] ? (
              <View style={[styles.mark, { backgroundColor: theme.colors.primaryContainer }]}>
                <Ionicons
                  name={isInterchange ? 'swap-horizontal' : 'location-outline'}
                  size={26}
                  color={theme.colors.onPrimaryContainer}
                />
              </View>
            ) : (
              <LineGlyph
                color={station.metro_lines[0].primary_color_code}
                glyph={lineGlyph(station.metro_lines[0])}
                size={52}
              />
            )}
            <View style={styles.headText}>
              <Text variant="labelMedium" style={[styles.overline, { color: theme.colors.primary }]}>
                {isInterchange ? 'Interchange' : 'Station'}
              </Text>
              <Text
                variant="headlineSmall"
                accessibilityRole="header"
                style={[styles.name, { color: theme.colors.onSurface }]}
              >
                {name}
              </Text>
              {station.metro_lines.length > 0 ? (
                <View style={styles.lineChips}>
                  {station.metro_lines.map((line) => (
                    <StationLineChip
                      key={line.id}
                      name={line.line_color || line.name}
                      color={line.primary_color_code}
                    />
                  ))}
                </View>
              ) : null}
            </View>
            <View style={[styles.code, { backgroundColor: fills.containerHigh }]}>
              <Text variant="labelLarge" style={[emphasis.strong, tabular, { color: theme.colors.onSurface }]}>
                {station.station_code}
              </Text>
            </View>
          </View>

          <View style={styles.actions}>
            <View style={styles.actionTonal}>
              <Touchable
                radius={radius.pill}
                haptic="select"
                onPress={() => setExpanded((v) => !v)}
                accessibilityState={{ expanded }}
                accessibilityLabel={expanded ? 'Show fewer details' : 'Show more details'}
                style={{ backgroundColor: theme.colors.secondaryContainer }}
              >
                <View style={styles.actionInner}>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'information-circle-outline'}
                    size={20}
                    color={theme.colors.onSecondaryContainer}
                  />
                  <Text
                    variant="titleSmall"
                    numberOfLines={1}
                    style={[emphasis.strong, { color: theme.colors.onSecondaryContainer }]}
                  >
                    {expanded ? 'Fewer details' : 'More details'}
                  </Text>
                </View>
              </Touchable>
            </View>
            <View style={styles.actionFilled}>
              <Touchable
                radius={radius.pill}
                haptic="press"
                onPress={routeFromHere}
                accessibilityLabel={`Plan a route from ${name}`}
                style={{ backgroundColor: theme.colors.primary }}
              >
                <View style={styles.actionInner}>
                  <Ionicons name="navigate-outline" size={20} color={theme.colors.onPrimary} />
                  <Text variant="titleSmall" numberOfLines={1} style={[emphasis.strong, { color: theme.colors.onPrimary }]}>
                    Route from here
                  </Text>
                </View>
              </Touchable>
            </View>
          </View>
        </View>
      </Reveal>

      {expanded ? (
        <Animated.View
          style={[
            styles.details,
            {
              opacity: reveal,
              transform: [
                { translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
              ],
            },
          ]}
        >
      <Section title="About">
        <Group rows={aboutRows} />
      </Section>
        </Animated.View>
      ) : null}
    </ScrollView>
  );
}

const baseStyles = StyleSheet.create({
  content: {
    padding: spacing.base,
    paddingTop: spacing.xs,
    gap: spacing.lg,
    paddingBottom: spacing['3xl'],
  },
  header: {
    borderRadius: OUTER,
    padding: spacing.base,
    gap: spacing.base,
  },
  headTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  mark: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  overline: {
    textTransform: 'uppercase',
    letterSpacing: 1,
    fontWeight: '600',
  },
  name: {
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  lineChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  code: {
    minWidth: 48,
    height: 48,
    paddingHorizontal: 10,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: {
    gap: spacing.lg,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionTonal: {
    flex: 1,
  },
  actionFilled: {
    flex: 1.15,
  },
  actionInner: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.base,
  },
  section: {
    gap: spacing.xs,
  },
  group: {
    gap: 3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.base,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
