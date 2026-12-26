import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useStackScreenOptions } from './useStackScreenOptions';

import { SavedScreen } from '../screens/SavedScreen';
import { getJourneyResults, getStationDetail } from '../screens/deferred';
import type { SavedStackParamList } from './types';

const Stack = createNativeStackNavigator<SavedStackParamList>();

export function SavedStack() {
  const screenOptions = useStackScreenOptions();
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Saved" component={SavedScreen} options={{ title: 'Saved' }} />
      <Stack.Screen name="JourneyResults" getComponent={getJourneyResults} options={{ title: '' }} />
      <Stack.Screen
        name="StationDetail"
        getComponent={getStationDetail}
        options={({ route }) => ({ title: route.params.stationName })}
      />
    </Stack.Navigator>
  );
}
