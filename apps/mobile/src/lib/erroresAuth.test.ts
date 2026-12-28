import { describe, expect, it } from 'vitest'
import { emailValido, mensajeError, problemaClave } from './erroresAuth'

describe('mensajeError', () => {
  it('traduce los códigos conocidos', () => {
    expect(mensajeError({ code: 'invalid_credentials' })).toMatch(/incorrectos/)
    expect(mensajeError({ code: 'otp_expired' })).toMatch(/código/)
    expect(mensajeError({ code: 'signup_disabled' })).toMatch(/cuentas nuevas/)
  })
  it('reconoce la falta de conexión', () => {
    expect(mensajeError({ message: 'Network request failed', status: 0 })).toMatch(/conexión/)
  })
  it('no muestra mensajes internos en inglés', () => {
    expect(mensajeError({ message: 'Database error saving new user' }, 'Falló.')).toBe('Falló.')
  })
})

describe('validaciones', () => {
  it('pide 8 caracteres', () => {
    expect(problemaClave('1234567')).toMatch(/8/)
    expect(problemaClave('12345678')).toBeNull()
  })
  it('revisa el email', () => {
    expect(emailValido(' ana@mail.com ')).toBe(true)
    expect(emailValido('ana@mail')).toBe(false)
  })
})
