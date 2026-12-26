import type { MD3Theme } from 'react-native-paper';

/** Browsers don't share the wallpaper's colours. */
export const wallpaperAvailable: boolean = false;

export function wallpaperScheme(_isDark: boolean): Partial<MD3Theme['colors']> {
  throw new Error('Wallpaper colours are not available on the web.');
}
