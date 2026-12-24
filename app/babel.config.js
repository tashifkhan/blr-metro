module.exports = (api) => {
  const web = api.caller((caller) => caller?.platform === 'web');

  return {
    // On the web the worklets plugin is added below, with its own options.
    presets: [['babel-preset-expo', { web: { reanimated: false, worklets: false } }]],
    plugins: [
      // Import Paper's components one by one rather than through its index,
      // which pulls in every component it has.
      'react-native-paper/babel',
      // Each worklet also carries its source as a string for the native UI
      // runtime. Browsers have no such runtime.
      ...(web ? [['react-native-worklets/plugin', { omitNativeOnlyData: true }]] : []),
    ],
  };
};
