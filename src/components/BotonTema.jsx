import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { aplicarTema, guardarTema, leerTema, TEMAS } from '../lib/preferencias'

const INFO = {
  sistema: { Icono: Monitor, label: 'Tema: igual que el sistema' },
  claro: { Icono: Sun, label: 'Tema: claro' },
  oscuro: { Icono: Moon, label: 'Tema: oscuro' },
}

/** Alterna entre tema del sistema, claro y oscuro. */
export default function BotonTema() {
  const [tema, setTema] = useState(leerTema)

  useEffect(() => {
    aplicarTema(tema)
    if (tema !== 'sistema' || !window.matchMedia) return undefined
    // Si sigue al sistema, acompaña el cambio de modo del telefono o la PC.
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const alCambiar = () => aplicarTema('sistema')
    media.addEventListener('change', alCambiar)
    return () => media.removeEventListener('change', alCambiar)
  }, [tema])

  const siguiente = () => {
    const nuevo = TEMAS[(TEMAS.indexOf(tema) + 1) % TEMAS.length]
    guardarTema(nuevo)
    setTema(nuevo)
  }

  const { Icono, label } = INFO[tema]
  return (
    <button
      type="button"
      onClick={siguiente}
      aria-label={`${label}. Tocá para cambiar.`}
      title={label}
      className="rounded-md p-2 text-slate-600 hover:bg-slate-200"
    >
      <Icono className="h-5 w-5" />
    </button>
  )
}
