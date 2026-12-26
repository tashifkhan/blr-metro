import { useCallback, useRef } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useStationSearchQuery } from '../hooks';
import { StationCard } from './StationCard';
import { StationListSkeleton } from './StationListSkeleton';
import { Reveal } from './Reveal';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { spacing, emphasis } from '../theme';
import type { StationSearchResult } from '../types';

/** How many rows stagger before results simply appear. */
const STAGGER_LIMIT = 8;

interface Props {
  query: string;
  onOpen: (station: { code: string; name: string }) => void;
}

/** Namma Metro station matches for a query. */
export function StationSearchResults({ query, onOpen }: Props) {
  const theme = useTheme();
  const { data, isLoading, failed, refetch } = useStationSearchQuery(query);
  const count = data.length;
  const trimmed = query.trim();

  const latestOnOpen = useRef(onOpen);
  latestOnOpen.current = onOpen;
  const handleOpen = useCallback((station: StationSearchResult) => {
    latestOnOpen.current({ code: station.station_code, name: station.station_name });
  }, []);

  if (isLoading) return <StationListSkeleton />;
  if (failed) return <ErrorState message="Could not load stations" onRetry={refetch} />;

  return (
    <FlatList
      data={data}
      keyExtractor={(item) => item.station_code}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        count > 0 ? (
          <Text variant="titleSmall" style={[emphasis.strong, styles.count, { color: theme.colors.onSurfaceVariant }]}>
            {count} {count === 1 ? 'match' : 'matches'}
          </Text>
        ) : null
      }
      renderItem={({ item, index }) => {
        // Only the first screenful staggers, so a long list isn't one animated view per row.
        const card = (
          <StationCard
            station={item}
            first={index === 0}
            last={index === count - 1}
            onPress={handleOpen}
          />
        );
        return index < STAGGER_LIMIT ? (
          <Reveal index={index}>
            {card}
          </Reveal>
        ) : (
          card
        );
      }}
      ListEmptyComponent={
        <EmptyState
          title="No stations found"
          icon="search-outline"
          subtitle={trimmed ? `Nothing matches "${trimmed}"` : 'No stations available right now'}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    paddingBottom: spacing.xl,
  },
  count: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
});
