# Meloosy — actualización de autenticación (primer prototipo)

## Archivos
- `src/index.js`: API de registro, verificación de email, inicio/cierre de sesión y consulta de sesión.
- `public/`: interfaz de registro y acceso.
- `migrations/0002_auth.sql`: tablas de autenticación.
- `wrangler.jsonc`: conserva el binding D1 existente.

## Requisitos en Cloudflare
- Binding D1 llamado `DB` apuntando a `meloosy-db`.
- Secret `RESEND_API_KEY` ya configurado.

## Importante: destinatarios de prueba
El remitente `onboarding@resend.dev` solo permite enviar a la dirección autorizada en la cuenta Resend. Para abrir el registro a amigos será necesario verificar un dominio de envío y cambiar el remitente en `sendVerificationEmail`.

## Despliegue
Sube los archivos respetando las carpetas y confirma el commit. Cloudflare Workers Builds debe desplegar el nuevo commit.

## Migración
Antes de probar el registro, ejecuta el contenido de `migrations/0002_auth.sql` una sola vez en la consola D1. No vuelvas a ejecutar `0001_initial_schema.sql`.

## Limitaciones del prototipo
Este es un primer flujo funcional, no un sistema listo para producción. Antes de abrirlo públicamente hay que añadir limitación de intentos por IP/cuenta, protección anti-bots, recuperación de contraseña, reenvío seguro de código, controles de abuso, política de privacidad/consentimiento, y pruebas de seguridad. La fecha de nacimiento se valida para mayoría de edad y solo se conserva el año en `profiles`.
