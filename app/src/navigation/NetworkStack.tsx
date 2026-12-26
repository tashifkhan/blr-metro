import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useStackScreenOptions } from './useStackScreenOptions';

import { NetworkScreen } from '../screens/NetworkScreen';
import { LineStationsScreen } from '../screens/LineStationsScreen';
import { getStationDetail } from '../screens/deferred';
import type { NetworkStackParamList } from './types';

const Stack = createNativeStackNavigator<NetworkStackParamList>();

export function NetworkStack() {
  const screenOptions = useStackScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Network" component={NetworkScreen} options={{ title: 'Network' }} />
      <Stack.Screen
        name="LineStations"
        component={LineStationsScreen}
        options={({ route }) => ({ title: route.params.lineName })}
      />
      <Stack.Screen
        name="StationDetail"
        getComponent={getStationDetail}
        options={({ route }) => ({ title: route.params.stationName })}
      />
    </Stack.Navigator>
  );
}
