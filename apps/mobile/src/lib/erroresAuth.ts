interface ErrorAuth {
  code?: string
  status?: number
  message?: string
}

/** Pasa los errores de Supabase Auth a algo que la persona pueda resolver. */
export function mensajeError(
  error: ErrorAuth,
  porDefecto = 'No se pudo completar. Probá de nuevo.',
) {
  const detalle = error.message ?? ''
  switch (error.code) {
    case 'invalid_credentials':
      return 'Email o contraseña incorrectos.'
    case 'email_not_confirmed':
      return 'Falta confirmar tu email.'
    case 'otp_expired':
      return 'El código no es válido o venció. Revisalo o pedí uno nuevo.'
    case 'weak_password':
      return 'Esa contraseña es fácil de adivinar. Probá con una más larga.'
    case 'same_password':
      return 'La contraseña nueva tiene que ser distinta de la anterior.'
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Revisá el email: no parece válido.'
    case 'user_already_exists':
    case 'email_exists':
      return 'Ya hay una cuenta con ese email. Iniciá sesión o recuperá la contraseña.'
    case 'signup_disabled':
    case 'email_provider_disabled':
      return 'Por ahora no se pueden crear cuentas nuevas.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Hiciste varios intentos seguidos. Esperá unos minutos y probá de nuevo.'
    case 'email_address_not_authorized':
      return 'Todavía no podemos mandar mails a esa dirección.'
  }
  if (detalle.includes('Invalid API key')) {
    return 'La clave de Supabase de la app no es válida: revisá EXPO_PUBLIC_SUPABASE_ANON_KEY.'
  }
  if (/network|failed to fetch/i.test(detalle) || error.status === 0) {
    return 'No hay conexión. Revisá internet y probá de nuevo.'
  }
  return porDefecto
}

export const LARGO_MINIMO_CLAVE = 8

/** Motivo por el que no se puede usar una contraseña nueva, o null si sirve. */
export function problemaClave(clave: string): string | null {
  return clave.length < LARGO_MINIMO_CLAVE
    ? `La contraseña tiene que tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`
    : null
}

export const emailValido = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
