const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Allow Metro to bundle binary asset types used by the app
config.resolver.assetExts.push('pmtiles', 'mbtiles');

module.exports = config;
