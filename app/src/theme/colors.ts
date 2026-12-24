/**
 * Material 3 color schemes for the Metro palette.
 *
 * `scripts/generate-colors.mjs` works them out from the Metro blue seed, so
 * light and dark get the real M3 tonal surfaces. The AMOLED setting still
 * turns dark surfaces black when someone wants that.
 */

import type { MD3Theme } from 'react-native-paper';
import schemes from './metroColors.json';

export const lightScheme: MD3Theme['colors'] = schemes.light;

export const darkScheme: MD3Theme['colors'] = schemes.dark;
