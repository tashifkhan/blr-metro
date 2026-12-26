import type { ReactNode } from 'react';
import { View } from 'react-native';

/** Browsers need no root for gestures, so the handler stays out of the first load. */
export function GestureRoot({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}
