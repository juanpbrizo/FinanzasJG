export const FRECUENCIAS = [
  { valor: 'MENSUAL', etiqueta: 'Mensual' },
  { valor: 'BIMESTRAL', etiqueta: 'Bimestral' },
  { valor: 'TRIMESTRAL', etiqueta: 'Trimestral' },
  { valor: 'SEMESTRAL', etiqueta: 'Semestral' },
  { valor: 'ANUAL', etiqueta: 'Anual' },
]

export const MESES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
].map((etiqueta, i) => ({ valor: String(i + 1), etiqueta }))
