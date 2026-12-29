# Abrir la app a otras personas

La app nativa permite crear la cuenta, recuperar la contraseña, exportar los datos y borrar la
cuenta. Para que funcione con gente de afuera hay que configurar Supabase una vez.

## 1. Aplicar la migración

```bash
npx supabase db push --remote
```

`20261228000000_cuentas_para_todos.sql` agrega el primer uso (`configurar_inicio`), el borrado de
cuenta (`eliminar_mi_cuenta`) y cierra una falla: una suscripción podía apuntar a la tarjeta o la
categoría de otro usuario.

## 2. Permitir altas

En Supabase, **Authentication > Sign In / Providers**: "Allow new users to sign up" activado.

## 3. Mandar los mails

El servicio de mail incluido en Supabase solo manda a los miembros del equipo del proyecto y 2 mails
por hora ([documentación](https://supabase.com/docs/guides/auth/auth-smtp)). Hay dos caminos:

- **Para probar con conocidos, sin mails:** desactivar "Confirm email" en el proveedor Email. La
  cuenta se crea y entra directo. Nadie verifica que el email sea de quien lo escribe y recuperar la
  contraseña no funciona, así que no sirve para publicar.
- **Para publicar:** cargar un proveedor propio en **Authentication > Emails > SMTP Settings** (por
  ejemplo Brevo o Resend, con un dominio verificado) y dejar "Confirm email" activado.

## 4. Copiar los textos de los mails

La app pide un código de 6 dígitos, y los mails de Supabase traen un link. En **Authentication >
Emails > Templates** reemplazar:

| Plantilla      | Asunto                               | Contenido                              |
| -------------- | ------------------------------------ | -------------------------------------- |
| Confirm signup | Tu código para confirmar la cuenta   | `supabase/templates/confirmacion.html` |
| Reset password | Tu código para cambiar la contraseña | `supabase/templates/recuperacion.html` |

En proyectos gratuitos creados desde el 3 de junio de 2026 las plantillas se pueden editar recién
después de configurar el SMTP propio.

## 5. Activar el ingreso con Google

La app muestra "Continuar con Google" recién cuando el proveedor está activado en Supabase.

1. En [Google Auth Platform](https://console.cloud.google.com/auth/overview) crear un proyecto y
   completar **Branding** (nombre de la app y email de contacto) y **Audience**: tipo External.
2. En **Data Access** agregar los permisos `openid`, `userinfo.email` y `userinfo.profile`.
3. En **Clients**, crear uno de tipo **Web application** (también para la app del teléfono). En
   **Authorized redirect URIs** pegar `https://<id-del-proyecto>.supabase.co/auth/v1/callback`.
   Google muestra el Client ID y el Client Secret.
4. En Supabase, **Authentication > Sign In / Providers > Google**: activar y pegar los dos datos.
   El secreto va solo ahí, nunca en la app ni en el repositorio.
5. En Supabase, **Authentication > URL Configuration > Redirect URLs** agregar `finanzasjg://**`.
   Para probar con Expo Go agregar también `exp://**`, y sacarla antes de publicar.

Mientras **Audience** diga "Testing" solo entran los emails cargados como test users. Para abrirla a
todos hay que pasarla a producción con "Publish app".

Quien ya tenía cuenta con el mismo email confirmado entra a esa misma cuenta. Esto solo es seguro
con "Confirm email" activado (sección 3): sin eso, alguien podría crear antes una cuenta con
el email de otra persona.

Para publicar en el App Store con ingreso de Google, Apple pide ofrecer además otra forma de ingreso
que respete la privacidad, como "Iniciar sesión con Apple" (regla 4.8). Falta hacerlo.

## 6. Generar la app de nuevo

`expo-sharing`, `expo-crypto` y `expo-web-browser` son módulos nativos nuevos: hace falta otra compilación (`npm run build:android -w
@finanzasjg/mobile`).

## Lo que falta para publicar

Política de privacidad y términos, nombre definitivo, y una página web para pedir el borrado de la
cuenta sin tener la app instalada (la exige Google Play).
