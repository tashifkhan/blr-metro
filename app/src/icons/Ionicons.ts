import createIconSet from '@expo/vector-icons/createIconSet';
import names from './ionicons.json';

/**
 * Ionicons, holding only the icons the app draws. `tsc` rejects any other
 * name; `scripts/subset-ionicons.py` adds new ones.
 */
export default createIconSet(names, 'ionicons', require('../../assets/fonts/ionicons.ttf'));
