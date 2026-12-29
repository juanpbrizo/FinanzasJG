# FinanzasJG

Aplicacion web de finanzas personales con presupuesto mensual, fondos/categorias, ingresos, tarjetas de credito y analytics.

## Stack

- React 19 + Vite
- Tailwind CSS (Mobile-First Responsive Design)
- TanStack Query
- Supabase (Auth, PostgREST, PostgreSQL)

## UX/UI Mobile-First

La aplicación está optimizada para dispositivos móviles con:

- **Bottom Navigation Bar** en móviles para acceso rápido con una mano
- Formularios y modales con **full-screen en móviles** y botones táctiles (min-height 44px)
- Inputs y selects con **text-base (16px)** para evitar zoom automático en iOS/Android
- Tablas de proyección con **scroll horizontal suave** en pantallas pequeñas
- Grids adaptables que colapsan de 2-3 columnas a 1 columna en mobile
- Padding y márgenes ajustados para maximizar espacio útil en pantallas pequeñas (360px+)

## Funcionalidades principales

- **Vista de Analítica como pantalla principal** con gráficos de gastos, tendencias y proyecciones
- Cuentas con email y contrasena: alta, recuperacion, exportacion y borrado desde la app nativa
- Gestion de periodos mensuales (`/mes/:periodo`)
- Ingresos del periodo (crear, editar, eliminar)
- **Plantilla de Fondos y Categorías** con rediseño modal + tarjetas en grilla tipo "sobres presupuestarios"
- Sincronizacion de plantilla hacia el mes activo
- Registro de gastos por categoria con **selector en cascada Fondo → Categoria**
- **Edicion y eliminacion de gastos** de cualquier periodo abierto, desde el detalle de cada fondo
- Transferencias entre fondos
- Cierre de mes
- **Tarjetas de credito con marca personal**: 19 bancos/billeteras + 6 redes de pago con logotipos SVG y colores corporativos reales
  - ENTIDADES: Santander, BBVA, Galicia, Macro, Nación, Provincia, HSBC, ICBC, Ciudad, Itaú, Brubank, Reba, Cencosud, Mercado Pago, Uala, Naranja X, Personal Pay, Lemon Cash, Belo, Prex
  - MARCAS: Visa, Mastercard, Amex, Cabal, Naranja, Otra
- Compras en cuotas con liquidación automática
- **Servicios** (alquiler, luz, expensas): monto mensual que se descuenta solo al armar el mes, con historial de montos y cambios programados desde el mes que se elija
- **Suscripciones con tarjeta** (Netflix, Spotify, etc), en la misma lista de Servicios - liquidación automática con frecuencias variables
- Dashboard de analytics anual con exportación CSV
- **Orden alfabético global (A-Z)** en todas las listas: Fondos, Categorías, Tarjetas, Bancos, Billeteras y selectores
- **Visualización compacta de saldos** en formato ecuación: `$ Límite - $ Gastado = $ Disponible` con código de colores (gris - rojo = verde/rojo)

## Requisitos

- Node.js 20+
- npm 10+
- Proyecto Supabase configurado

## Configuracion local

1. Instalar dependencias:

```bash
npm install
```

2. Crear variables de entorno en `.env.local`:

```env
VITE_SUPABASE_URL=tu_url_de_supabase
VITE_SUPABASE_ANON_KEY=tu_anon_key
```

3. Levantar entorno de desarrollo:

```bash
npm run dev
```

## Acceso

El login usa email + contrasena. La app nativa permite crear la cuenta con un codigo de confirmacion
por mail; la web solo inicia sesion y recupera la contrasena. La configuracion de Supabase para
abrirla a otras personas esta en [docs/abrir-a-usuarios.md](docs/abrir-a-usuarios.md).

Cualquier combinacion invalida muestra "Credenciales incorrectas o usuario no autorizado."
sin revelar si el email existe.

## Scripts disponibles

- `npm run dev`: servidor de desarrollo
- `npm run build`: build de produccion
- `npm run preview`: previsualizacion local del build
- `npm run lint`: analisis ESLint
- `npm run lint:fix`: autocorreccion de lint
- `npm run format`: formateo con Prettier
- `npm run format:check`: verificacion de formato
- `npm test`: tests unitarios (Vitest)
- `npm run typecheck`: chequeo de tipos del paquete compartido (TypeScript)
- `npm run test:e2e`: pruebas de punta a punta con Playwright contra un Supabase falso
- `npm run verify`: lint + tipos + tests + build

## Base de datos y migraciones

Las migraciones SQL se encuentran en `supabase/migrations`.

Se aplican con el Supabase CLI contra el proyecto vinculado. **Siempre con `--remote`**:
sin ese flag el CLI apunta a una base local en Docker.

```bash
npx supabase login
npx supabase link --project-ref <ref-del-proyecto>
npx supabase migration list --remote   # ver qué falta aplicar
npx supabase db push --remote          # aplicar lo pendiente
```

Reglas:

- Nunca editar una migración que ya se aplicó en producción: crear una nueva.
- No cargar migraciones a mano desde el SQL Editor: el CLI pierde el registro y después
  intenta reaplicarlas. Si pasó, marcarlas con
  `npx supabase migration repair --status applied <versiones...> --linked`.

### Pruebas de base de datos

`supabase/tests/run.sh` crea una base vacía, aplica **todas** las migraciones desde cero y corre
`supabase/tests/test_*.sql` (cierre de mes, suscripciones, cuotas, permisos, etc.). Necesita un
Postgres accesible por `psql`:

```bash
PGHOST=localhost PGUSER=postgres supabase/tests/run.sh
```

El workflow `.github/workflows/db-tests.yml` lo corre en cada pull request.

## Correcciones y mejoras recientes

- **Servicios fijos** (Diciembre 2026, migración `20261230020000_servicios_fijos.sql`): Suscripciones
  pasa a ser **Servicios**, una sola lista que dice cómo se paga cada uno. Cambiar un monto no toca los
  meses anteriores ni un cobro corregido a mano. Sin fondo elegido, el cobro va a la línea automática
  "Servicios fijos" del mes.

- **Plan de corrección de fallas** (Diciembre 2026), en 4 fases:
  - Fase 1, integridad: la migración `20260807000002` ya no falla en una base nueva; las
    suscripciones no se duplican; el cierre de mes bloquea altas, cambios y bajas y solo se
    revierte con "Reabrir"; no se pueden borrar categorías en uso; aviso de cargos sin categoría.
  - Fase 2, números: redondeo de cuotas, "Recalcular saldo" alcanza cuotas futuras, límite de
    tarjeta según cuotas vencidas, saldo arrastrado del mes anterior, transferencias contra lo
    disponible, dashboard/CSV filtrados por mes.
  - Fase 3, app: fechas locales (`hoyLocal()`), errores visibles, diálogos propios
    (`useConfirm`) en vez de `alert`/`confirm`.
  - Fase 4, proyecto: Vitest en el proyecto, lint + tests antes del deploy, carga por página
    (`lazy`), `dist/` fuera de git, funciones de la base sin permiso para el rol anónimo.

- **Personalización de marca en tarjetas** (Agosto 2026):
  - Agregadas 19 instituciones financieras: 13 bancos locales (Santander, BBVA, Galicia, Macro, Nación, Provincia, HSBC, ICBC, Ciudad, Itaú, Brubank, Reba, Cencosud) + 6 billeteras virtuales (Mercado Pago, Uala, Naranja X, Personal Pay, Lemon Cash, Belo, Prex)
  - Agregadas 6 redes de pago: Visa, Mastercard, Amex, Cabal, Naranja, Otra
  - Diseño de tarjeta con proporción real (1.586:1), 3 logos (banco top-left, chip top-right, marca bottom-right)
  - Colores corporativos únicos por institución con gradientes (bg + dark)
  - Formulario mejorado con selectores duales banco/marca
  - Logos SVG nativos con fallback para marcas desconocidas
- **Orden alfabético global (A-Z)** en todas las listas del sistema:
  - Fondos mensuales ordenados por nombre
  - Fondos plantilla ordenados por nombre
  - Categorías ordenadas alfabéticamente dentro de cada fondo
  - Tarjetas ordenadas por nombre
  - Todos los selectores (banco, marca, categoría, fondo) heredan el orden automáticamente
- **Formato compacto de saldos en tarjetas de fondos**:
  - Reemplazo de 3 líneas verticales por una ecuación horizontal: `$ Límite - $ Gastado = $ Disponible`
  - Código de colores claro: gris (límite) - rojo (gastado) = verde (disponible) / rojo (sobregiro)
  - Interfaz más compacta y móvil-friendly, mejor lectura a simple vista
- Se corrigio el INSERT de gastos para adjuntar `usuario_id` y resolver el 403 en `movimientos`.
- Se ajusto el flujo de compras en cuotas para evitar 400 por payload invalido y 404 en la vista de estado/proyeccion.
- Implementado módulo completo de **Suscripciones Recurrentes** con:
  - Tabla `suscripciones` con RLS por usuario
  - ENUM `frecuencia_suscripcion` con 5 opciones de periodicidad
  - RPC `liquidar_suscripciones_periodo()` para generación automática de movimientos
  - Integración en `inicializar_periodo()` y `sincronizar_fondos_desde_plantilla()`
  - Vista `v_resumen_tarjetas` actualizada con CTE para cálculo de comprometido (cuotas + suscripciones)
  - Migraciones idempotentes para aplicación repetible
- Refactorizado UI: selector en cascada **Fondo → Categoría** en formularios de gastos y compras
- **Optimización Mobile-First completa**:
  - Bottom Navigation Bar en móviles para navegación con una mano
  - Modales full-screen en móviles con scroll interno
  - Inputs y selects con altura mínima de 44px (py-3) y text-base (16px) para evitar zoom
  - Tablas de proyección con scroll horizontal en pantallas pequeñas
  - Grids responsive: grid-cols-1 sm:grid-cols-2 lg:grid-cols-3
  - Padding adaptativo: px-4 py-4 sm:px-6 sm:py-8
  - Botones con min-height para mejor área táctil (min-h-[2.5rem] a min-h-[3rem])
- **Refactorización de navegación y rutas**:
  - Eliminada pestaña "Resumen" por falta de información relevante
  - Vista de Analítica configurada como pantalla principal (ruta index `/` redirije a `/analytics`)
  - Reorganizada navegación con 5 items: Analítica, Mes, Tarjetas, Suscripciones, Configuración
  - Bottom navigation mobile optimizado a grid-cols-5
- **Gastos editables y eliminables** en periodos abiertos, con confirmacion previa al borrado
  y trigger SQL que ahora tambien bloquea DELETE sobre periodos cerrados.
- **Fix de los botones "Editar"** en Tarjetas y Suscripciones: los formularios inicializaban
  su estado solo al montar, asi que al editar no se precargaban los datos. Ahora la edicion
  ocurre en un modal con `key` por entidad, que fuerza el remontaje del formulario.
- Fix en `actualizarSuscripcion`: la lista blanca de campos omitia `tarjeta_id` y
  `categoria_plantilla_id`, por lo que esos cambios se descartaban en silencio.

## Estructura (resumen)

- `packages/core`: logica compartida en TypeScript (cliente de Supabase tipado, llamadas a la base, hooks de TanStack Query, formateadores y calculos). La usa la web y la va a usar la app nativa.
- `packages/core/src/database.types.ts`: tipos de la base. Se regeneran despues de cada migracion con `npx supabase gen types typescript --project-id abxfwjsjfycpuacnjhas > packages/core/src/database.types.ts`.
- `src/`: interfaz web (React + Vite)
- `src/features/presupuesto`: presupuesto mensual, ingresos y fondos
- `src/features/tarjetas`: tarjetas y cuotas
- `src/features/servicios`: servicios fijos y suscripciones con tarjeta
- `src/features/configuracion`: plantilla de fondos y categorias
- `src/components/ui`: componentes base reutilizables
- `supabase/migrations`: versionado de esquema y logica SQL
- `supabase/tests`: pruebas de las migraciones sobre una base limpia
- `e2e/`: pruebas de punta a punta (cargar gasto, compra en cuotas, transferir, cerrar mes, buscar)

## App nativa (Android y iPhone)

Vive en `apps/mobile` (Expo + expo-router) y comparte con la web la lógica de
`packages/core` (consultas a Supabase, hooks, cálculos). Pantallas: ingreso,
mes (resumen, avisos del 80 % y fondos), cargar gasto (recuerda el último fondo
y categoría), movimientos, tarjetas, cuentas, evolución anual (con pesos de hoy),
importar extractos CSV o Excel y ajustes. Toma el modo claro u oscuro del
teléfono.

Para probarla en tu teléfono con la app **Expo Go**:

```bash
cp apps/mobile/.env.example apps/mobile/.env   # completar URL y anon key de Supabase
npm run mobile                                  # muestra un QR para escanear con Expo Go
```

El CI empaqueta la app para Android e iOS en cada PR para detectar errores.

### Instalarla como app (Android, sin Expo Go)

La app se compila en la nube con **EAS Build** (cuenta gratis de Expo). El perfil
`preview` de `apps/mobile/eas.json` arma un `.apk` que se instala directo en el
teléfono. Una sola vez:

```bash
npm install -g eas-cli
cd apps/mobile
eas login                      # cuenta de expo.dev
eas init                       # crea el proyecto en Expo y anota su id en app.json (commitearlo)
eas env:push preview --path .env   # sube URL y anon key de Supabase (y el DSN de Sentry si está)
```

Cada vez que quieras una versión nueva:

```bash
cd apps/mobile
eas build --platform android --profile preview
```

Al terminar muestra un QR y un link: abrilo en el teléfono, bajá el `.apk` e
instalalo (Android pide permitir "instalar apps de origen desconocido" la primera vez).
Las versiones siguientes se instalan encima y conservan la sesión.

### Versión de pruebas (sin tocar los datos reales)

El perfil `pruebas` arma otra app, **Finanzas PRUEBAS**, que se instala al lado de la de siempre y
usa el Supabase cargado en el entorno `development` de EAS (la de siempre usa `preview`):

```bash
cd apps/mobile
eas env:push development --path .env.pruebas   # una vez, con los datos del proyecto de PRUEBAS
eas build --platform android --profile pruebas
```

En la web, `npm run dev -- --mode pruebas` lee `.env.pruebas.local`. Con las migraciones aplicadas y
un usuario creado, `supabase/pruebas/datos_de_ejemplo.sql` carga tres meses inventados; se niega a
correr si el proyecto ya tiene datos.

**iPhone**: la configuración ya está (`bundleIdentifier` `com.juanpbrizo.finanzasjg`).
Hace falta una cuenta de Apple Developer (USD 99/año); con ella,
`eas build --platform ios --profile production` y `eas submit --platform ios`
la mandan a TestFlight. Mientras tanto, en iPhone se usa con Expo Go.

### Datos guardados en el teléfono

La sesión, la copia para usar la app sin conexión, los gastos pendientes de subir y el último
gasto se guardan cifrados con AES-256-GCM (`apps/mobile/src/lib/almacen.ts`). La clave se crea en
cada teléfono y queda en su almacén seguro (Keystore en Android, Keychain en iPhone). Lo que haya
guardado una versión anterior se cifra solo al abrir la app. Las preferencias (avisos y bloqueo)
no se cifran: no tienen datos personales. Si se pierde la clave, hay que ingresar de nuevo y se
pierden los gastos que no se habían subido.

### Errores de la app en Sentry

La app manda los errores al proyecto `finanzasjg-mobile` de Sentry (org `juan-yc`)
si existe `EXPO_PUBLIC_SENTRY_DSN` (`apps/mobile/src/lib/sentry.ts`), con la misma
privacidad que la web: sin PII, sin capturas de pantalla, sin lo que se escribe en
los campos y con las consultas a Supabase recortadas. Para ver el código original
en los errores, agregar el token en EAS:
`eas env:create --environment preview --name SENTRY_AUTH_TOKEN --value <token> --visibility secret`
(sin token el build no falla: solo no sube los source maps).

## Monitoreo de errores (Sentry)

La web manda los errores al proyecto `finanzasjg-web` de Sentry (`src/instrument.js`). Se activa solo si existe `VITE_SENTRY_DSN`; el deploy lo define. No se envian datos personales ni montos: sin PII, Session Replay con todo tapado y las consultas a Supabase recortadas. Para que los errores de produccion muestren el codigo original, el deploy sube los source maps si existe el secreto `SENTRY_AUTH_TOKEN` en GitHub.

## Verificacion recomendada

```bash
npm run verify
```

## Licencia

Uso privado por defecto. Agregar licencia explicita si se desea publicar con terminos abiertos.
