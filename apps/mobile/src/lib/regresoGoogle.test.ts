import { describe, expect, it } from 'vitest'
import { codigoDeRegreso, tieneClave } from './regresoGoogle'

describe('codigoDeRegreso', () => {
  it('lee el código en la app instalada y en Expo Go', () => {
    expect(codigoDeRegreso('finanzasjg://ingreso-google?code=abc-1')).toBe('abc-1')
    expect(codigoDeRegreso('exp://x.exp.direct/--/ingreso-google?code=abc-1#')).toBe('abc-1')
  })
  it('cancelar en Google no es un error', () => {
    expect(codigoDeRegreso('finanzasjg://ingreso-google?error=access_denied')).toBeNull()
  })
  it('explica el rechazo de Supabase, venga en la consulta o en el fragmento', () => {
    const rechazo = 'error=access_denied&error_code=signup_disabled'
    expect(() => codigoDeRegreso(`finanzasjg://ingreso-google?${rechazo}`)).toThrow(
      /cuentas nuevas/,
    )
    expect(() => codigoDeRegreso(`finanzasjg://ingreso-google#${rechazo}`)).toThrow(
      /cuentas nuevas/,
    )
  })
  it('avisa si vuelve sin código', () => {
    expect(() => codigoDeRegreso('finanzasjg://ingreso-google')).toThrow(/Google/)
  })
})

describe('tieneClave', () => {
  it('distingue a quien entra solo con Google', () => {
    expect(tieneClave({ app_metadata: { providers: ['google'] } })).toBe(false)
    expect(tieneClave({ app_metadata: { providers: ['email', 'google'] } })).toBe(true)
  })
  it('ante la duda pide la contraseña', () => {
    expect(tieneClave({})).toBe(true)
  })
})
