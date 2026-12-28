# Meloosy

Primera base desplegable de Meloosy con Cloudflare Workers y Static Assets.

## Requisitos
- Node.js 20 o superior
- Cuenta de Cloudflare

## Desarrollo local
```bash
npm install
npm run dev
```

## Despliegue
```bash
npx wrangler login
npm run deploy
```

## Estado de esta versión
- Interfaz inicial responsive.
- Worker con endpoint `GET /api/health`.
- Todavía no incluye registro, autenticación, D1 ni coincidencias entre usuarios. Esos módulos se añadirán en los siguientes pasos.
