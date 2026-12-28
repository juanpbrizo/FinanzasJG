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

## 5. Generar la app de nuevo

`expo-sharing` es un módulo nativo nuevo: hace falta otra compilación (`npm run build:android -w
@finanzasjg/mobile`).

## Lo que falta para publicar

Política de privacidad y términos, nombre definitivo, y una página web para pedir el borrado de la
cuenta sin tener la app instalada (la exige Google Play).
