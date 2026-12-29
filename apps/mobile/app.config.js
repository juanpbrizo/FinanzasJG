/* global module, process */
// La configuracion esta en app.json. Aca solo cambia la version de pruebas: otro
// nombre e identificador, para que se instale AL LADO de la app de siempre.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANTE !== 'pruebas') return config
  const id = 'com.juanpbrizo.finanzasjg.pruebas'
  return {
    ...config,
    name: 'Finanzas PRUEBAS',
    scheme: 'finanzasjg-pruebas',
    ios: { ...config.ios, bundleIdentifier: id },
    android: { ...config.android, package: id },
  }
}
