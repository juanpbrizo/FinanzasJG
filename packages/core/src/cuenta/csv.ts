export interface FilaExportada {
  fecha: string
  tipo: 'Gasto' | 'Ingreso'
  descripcion: string
  fondo: string
  categoria: string
  medioPago: string
  monto: number
  montoDolares: number | null
  cuota: string
}

const ENCABEZADO = [
  'Fecha',
  'Tipo',
  'Descripción',
  'Fondo',
  'Categoría',
  'Medio de pago',
  'Monto en pesos',
  'Monto en dólares',
  'Cuota',
]

function texto(valor: string): string {
  // Excel ejecuta como formula lo que empieza asi: el apostrofo lo evita.
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro
}

const numero = (n: number | null) => (n == null ? '' : n.toFixed(2).replace('.', ','))

/**
 * CSV que Excel en español abre bien con doble clic: separado por punto y coma,
 * con coma decimal y BOM para los acentos.
 */
export function armarCsv(filas: FilaExportada[]): string {
  const lineas = [...filas]
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .map((f) =>
      [
        f.fecha,
        f.tipo,
        texto(f.descripcion),
        texto(f.fondo),
        texto(f.categoria),
        f.medioPago,
        numero(f.monto),
        numero(f.montoDolares),
        f.cuota,
      ].join(';'),
    )
  return '\uFEFF' + [ENCABEZADO.join(';'), ...lineas].join('\r\n')
}
