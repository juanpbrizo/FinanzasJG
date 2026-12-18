/** Windows-1252 en 0x80-0x9F (el resto coincide con Latin-1). */
const CP1252: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
}

/** true si los bytes son UTF-8 valido. */
export function esUtf8(bytes: Uint8Array): boolean {
  let i = 0
  while (i < bytes.length) {
    const b = bytes[i]
    let extra: number
    if (b < 0x80) extra = 0
    else if (b >= 0xc2 && b <= 0xdf) extra = 1
    else if (b >= 0xe0 && b <= 0xef) extra = 2
    else if (b >= 0xf0 && b <= 0xf4) extra = 3
    else return false
    if (i + extra >= bytes.length && extra > 0) return false
    for (let k = 1; k <= extra; k++) {
      if ((bytes[i + k] & 0xc0) !== 0x80) return false
    }
    i += extra + 1
  }
  return true
}

/**
 * Los bancos suelen exportar en Latin-1 (Windows-1252): si no es UTF-8 valido
 * se lee asi. Se hace a mano porque el TextDecoder de Hermes solo sabe UTF-8.
 */
export function decodificarTexto(bytes: Uint8Array): string {
  if (esUtf8(bytes)) return new TextDecoder('utf-8').decode(bytes)
  let texto = ''
  for (const b of bytes) texto += String.fromCharCode(CP1252[b] ?? b)
  return texto
}
