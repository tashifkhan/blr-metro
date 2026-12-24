/**
 * The Metro palette: Material You colour roles generated from one seed colour.
 *
 * Uses Google's material-color-utilities, the same code Android runs to turn a
 * wallpaper into a scheme. The result never changes, so it is written to
 * `src/theme/metroColors.json` instead of being worked out on every launch.
 *
 * Paper names tonal surfaces `elevation.level1..5`, so those carry the M3
 * surface container roles: level1 is surfaceContainerLow, level2
 * surfaceContainer, level3 surfaceContainerHigh, level5 surfaceContainerHighest.
 *
 * Usage: bun scripts/generate-colors.mjs
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  Hct,
  MaterialDynamicColors as c,
  SchemeTonalSpot,
  argbFromHex,
  hexFromArgb,
} from '@material/material-color-utilities';

const SEED = '#005FAF';

function withAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'surface', 'onSurface', 'surfaceVariant', 'onSurfaceVariant',
  'outline', 'outlineVariant', 'shadow', 'scrim',
  'inverseSurface', 'inverseOnSurface', 'inversePrimary',
];

export function materialScheme(isDark) {
  const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(SEED)), isDark, 0);
  const get = (role) => hexFromArgb(c[role].getArgb(scheme));
  const roles = Object.fromEntries(ROLES.map((role) => [role, get(role)]));

  return {
    ...roles,
    background: roles.surface,
    onBackground: roles.onSurface,
    elevation: {
      level0: 'transparent',
      level1: get('surfaceContainerLow'),
      level2: get('surfaceContainer'),
      level3: get('surfaceContainerHigh'),
      level4: get('surfaceContainerHigh'),
      level5: get('surfaceContainerHighest'),
    },
    surfaceDisabled: withAlpha(roles.onSurface, 0.12),
    onSurfaceDisabled: withAlpha(roles.onSurface, 0.38),
    backdrop: withAlpha(roles.scrim, 0.4),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = new URL('../src/theme/metroColors.json', import.meta.url);
  const schemes = { light: materialScheme(false), dark: materialScheme(true) };
  writeFileSync(out, JSON.stringify(schemes, null, 2) + '\n');
}
