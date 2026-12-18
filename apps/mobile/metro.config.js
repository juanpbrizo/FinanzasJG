/* global require, module, __dirname */
// Metro con Sentry: agrega los datos que necesita para leer los errores
// (source maps con ids de depuracion). El resto es la config por defecto de Expo,
// que ya entiende el monorepo de npm workspaces.
const { getSentryExpoConfig } = require('@sentry/react-native/metro')

module.exports = getSentryExpoConfig(__dirname)
