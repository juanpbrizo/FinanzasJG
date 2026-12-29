import { usePreferenciasCuenta, useGuardarUsaFondos } from '@finanzasjg/core/preferencias/hooks'

const MODOS = [
  {
    usaFondos: true,
    titulo: 'Con fondos',
    detalle:
      'Repartís la plata del mes en fondos, cada uno con su tope y un aviso cuando se está por terminar.',
  },
  {
    usaFondos: false,
    titulo: 'Sin fondos',
    detalle:
      'Ves un solo total de plata disponible. De ahí salen tus gastos, con un tag cada uno, y lo que guardás.',
  },
]

/** Elige como se usa la app. Vale para toda la cuenta: web y telefono. */
export default function ModoDePlata({ onAviso }) {
  const { data: preferencias, error } = usePreferenciasCuenta()
  const guardar = useGuardarUsaFondos()

  const elegir = (usaFondos) => {
    if (usaFondos === preferencias?.usaFondos) return
    guardar.mutate(usaFondos, {
      onSuccess: () =>
        onAviso({
          variant: 'success',
          message: usaFondos ? 'Ahora usás la app con fondos' : 'Ahora usás la app sin fondos',
        }),
      onError: (err) =>
        onAviso({ variant: 'error', message: err?.message ?? 'No se pudo cambiar el modo' }),
    })
  }

  return (
    <section aria-labelledby="modo-plata" className="space-y-3">
      <div>
        <h2 id="modo-plata" className="text-xl font-bold text-slate-900">
          Cómo querés manejar tu plata
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Vale para la web y el teléfono. Podés cambiarlo cuando quieras: tus gastos y tus fondos no
          se borran.
        </p>
      </div>
      {error && <p className="text-sm text-red-700">{error.message}</p>}
      <div role="radiogroup" aria-labelledby="modo-plata" className="grid gap-3 sm:grid-cols-2">
        {MODOS.map((m) => {
          const elegido = preferencias?.usaFondos === m.usaFondos
          return (
            <button
              key={m.titulo}
              type="button"
              role="radio"
              aria-checked={elegido}
              aria-label={m.titulo}
              onClick={() => elegir(m.usaFondos)}
              disabled={!preferencias || guardar.isPending}
              className={`rounded-lg bg-white p-4 text-left shadow-sm disabled:opacity-60 ${
                elegido ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                {m.titulo}
                {elegido && <span className="text-xs font-medium text-slate-600">En uso</span>}
              </span>
              <span className="mt-1 block text-sm text-slate-600">{m.detalle}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
