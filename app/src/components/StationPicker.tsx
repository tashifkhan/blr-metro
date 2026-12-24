import { useHaptics } from '../hooks/useHaptics';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '../icons/Ionicons';
import { Text, useTheme } from 'react-native-paper';
import { StationCard } from './StationCard';
import { StationListSkeleton } from './StationListSkeleton';
import { StationSearchBar } from './StationSearchBar';
import { Touchable } from './Touchable';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { useStationSearchQuery } from '../hooks';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { spacing, radius, emphasis } from '../theme';
import { useAppTheme } from '../theme/ThemeContext';
import { useAdaptedStyles } from '../theme/useAdaptedStyles';
import type { StationSearchResult } from '../types';

interface Props {
  visible: boolean;
  onSelect: (station: { code: string; name: string }) => void;
  onClose: () => void;
  title?: string;
  selectedCode?: string;
}

/**
 * Full-height sheet for picking a station: title and close button, the same
 * search bar as the Network tab, then the station results.
 *
 * The contents mount when the sheet opens, so a closed picker costs nothing
 * and every opening starts with an empty search.
 */
export function StationPicker({ visible, ...props }: Props) {
  const { animationStyle } = useAppTheme();
  const isDesktop = useIsDesktop();

  return (
    <Modal
      visible={visible}
      animationType={animationStyle}
      presentationStyle="pageSheet"
      onRequestClose={props.onClose}
      transparent={isDesktop}
    >
      <PickerSheet {...props} />
    </Modal>
  );
}

function PickerSheet({
  onSelect,
  onClose,
  title = 'Choose a station',
  selectedCode,
}: Omit<Props, 'visible'>) {
  const styles = useAdaptedStyles(baseStyles);
  const theme = useTheme();
  const haptics = useHaptics();
  const insets = useSafeAreaInsets();
  const isDesktop = useIsDesktop();
  const [searchText, setSearchText] = useState('');
  // Filtering runs against the catalog already in memory, so waiting out a
  // debounce only makes the list lag behind the keys.
  const { data, isLoading, failed, refetch } = useStationSearchQuery(searchText);

  const latestOnSelect = useRef(onSelect);
  latestOnSelect.current = onSelect;
  const handleSelect = useCallback((station: StationSearchResult) => {
    latestOnSelect.current({ code: station.station_code, name: station.station_name });
  }, []);

  // A pageSheet already sits below the status bar on iOS, so applying the top
  // inset there would leave a second, empty gap above the title.
  const topPadding = Platform.OS === 'ios' ? spacing.sm : insets.top;

  return (
    <View style={[styles.backdrop, isDesktop && styles.backdropDesktop]}>
      <View
        style={[
          styles.container,
          { paddingTop: topPadding, backgroundColor: theme.colors.background },
          isDesktop && styles.containerDesktop,
        ]}
      >
        <View style={styles.header}>
          <Text
            variant="headlineSmall"
            style={[emphasis.medium, styles.title, { color: theme.colors.onSurface }]}
          >
            {title}
          </Text>
          <Touchable
            radius={radius.pill}
            onPress={() => {
              haptics.navigate();
              onClose();
            }}
            accessibilityLabel="Close station picker"
          >
            <View style={styles.close}>
              <Ionicons name="close" size={24} color={theme.colors.onSurface} />
            </View>
          </Touchable>
        </View>

        <View style={styles.barWrap}>
          <StationSearchBar
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search stations"
            autoFocus
          />
        </View>

        {isLoading ? (
          <StationListSkeleton />
        ) : failed ? (
          <ErrorState message="Could not load stations" onRetry={refetch} />
        ) : (
          <FlatList
            data={data}
            keyExtractor={(item) => item.station_code}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <StationCard
                station={item}
                selected={item.station_code === selectedCode}
                onPress={handleSelect}
                showChevron={false}
                first={index === 0}
                last={index === data.length - 1}
              />
            )}
            ListEmptyComponent={
              <EmptyState
                title="No stations found"
                subtitle={
                  searchText.trim()
                    ? `Nothing matches "${searchText.trim()}"`
                    : 'Try a different station name or code'
                }
                icon="search-outline"
              />
            }
          />
        )}
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  // On desktop the sheet becomes a centred dialog over the content instead of
  // a full-screen page.
  backdropDesktop: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  container: {
    flex: 1,
  },
  containerDesktop: {
    flex: undefined,
    width: '100%',
    maxWidth: 600,
    maxHeight: '85%',
    borderRadius: 28,
    overflow: 'hidden',
    paddingBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  title: {
    flex: 1,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barWrap: {
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.md,
  },
  list: {
    paddingBottom: spacing.lg,
    flexGrow: 1,
  },
});
