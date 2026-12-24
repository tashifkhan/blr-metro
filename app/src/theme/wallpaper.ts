import { Platform } from 'react-native';
import {
  getMaterial3Theme,
  isDynamicThemeSupported,
  type Material3Theme,
} from '@pchmn/expo-material3-theme';

const FALLBACK_SOURCE_COLOR = '#005FAF';

/** Whether this device can source colors from the wallpaper (Android 12+). */
export const wallpaperAvailable =
  Platform.OS === 'android' && Number(Platform.Version) >= 31 && isDynamicThemeSupported;

let theme: Material3Theme | undefined;

/** The wallpaper's colours, read the first time the Wallpaper palette is used. */
export function wallpaperScheme(isDark: boolean) {
  theme ??= getMaterial3Theme(FALLBACK_SOURCE_COLOR);
  return isDark ? theme.dark : theme.light;
}
