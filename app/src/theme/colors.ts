/**
 * Material 3 color schemes for Namma Metro.
 *
 * The accent and surface roles are generated from the Metro blue seed by
 * material-color-utilities (see `materialScheme`), so light and dark get the
 * real M3 tonal surfaces instead of hand-picked values over pure black. The
 * AMOLED setting still turns dark surfaces black when someone wants that.
 */

import { materialScheme } from './materialScheme';

const METRO_SEED = '#005FAF';

export const lightScheme = materialScheme(METRO_SEED, false);

export const darkScheme = materialScheme(METRO_SEED, true);
