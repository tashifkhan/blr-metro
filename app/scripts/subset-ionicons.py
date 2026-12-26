#!/usr/bin/env python3
"""Cut Ionicons down to the icons the app draws.

Collects every quoted Ionicons name in App.tsx and src/, then writes the font
(assets/fonts/ionicons.ttf) and its name map (src/icons/ionicons.json). Icon
names are typed from that map, so `tsc` fails on an icon that isn't in the
font. Run this again after adding one.

Usage: python3 scripts/subset-ionicons.py   (needs `pip install fonttools`)
"""

import json
import re
import subprocess
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
VENDOR = APP / 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
FONT = APP / 'assets/fonts/ionicons.ttf'
NAMES = APP / 'src/icons/ionicons.json'


def main():
    every = json.loads((VENDOR / 'glyphmaps/Ionicons.json').read_text())
    sources = [APP / 'App.tsx', *(APP / 'src').rglob('*.ts'), *(APP / 'src').rglob('*.tsx')]
    quoted = set()
    for path in sources:
        quoted.update(re.findall(r"""['"]([a-z][a-z0-9-]*)['"]""", path.read_text()))
    used = {name: every[name] for name in sorted(quoted & every.keys())}

    FONT.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            'pyftsubset',
            str(VENDOR / 'Fonts/Ionicons.ttf'),
            '--unicodes=' + ','.join(f'{code:X}' for code in used.values()),
            f'--output-file={FONT}',
        ],
        check=True,
    )
    NAMES.write_text(json.dumps(used, indent=2) + '\n')
    print(f'{len(used)} icons, {FONT.stat().st_size} bytes')


if __name__ == '__main__':
    main()
