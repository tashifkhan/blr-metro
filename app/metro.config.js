const { getDefaultConfig } = require('expo/metro-config');
const { createHash } = require('crypto');
const fs = require('fs');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Metro doesn't look at these when it reuses cached output. An old Babel config
// leaves its code in the build, and an old app.json its version on About.
const cacheHash = createHash('sha1');
for (const file of ['babel.config.js', 'app.json']) {
  cacheHash.update(fs.readFileSync(path.join(__dirname, file)));
}
config.cacheVersion = cacheHash.digest('hex');

// Paper loads MaterialCommunityIcons with a runtime require, so Metro follows
// it even though nothing in the app names that font. The component below
// draws the same names with Ionicons, which is the only font the app uses.
const paperIcon = path.resolve(__dirname, 'src/icons/paperIcon');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromPaper = context.originModulePath.includes(`${path.sep}react-native-paper${path.sep}`);
  if (
    fromPaper &&
    (moduleName === './MaterialCommunityIcon' ||
      moduleName === '../MaterialCommunityIcon' ||
      moduleName.endsWith('/MaterialCommunityIcons') ||
      moduleName.endsWith('/material-design-icons'))
  ) {
    return context.resolveRequest(context, paperIcon, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
