# Goddess Juli (`@JuliBr4tty`) — Sitio Oficial y Sistema de Reservas

Aplicación web construida con **Next.js 15 (App Router, `output: "export"`)**, **Tailwind CSS**, **Cloudflare Pages Functions** y **Cloudflare D1** para el sistema de agenda, verificación criptográfica de webhooks de Throne, acceso post-pago y panel de administración.

## Stack y rutas

- **Frontend estático (`out/`):**
  - `/` — Landing principal (tributo inicial `In1tial — 30,85 €` con conversión orientativa, reglas/límites, servicios, agenda semanal `#reservas`, galería de 2 fotos únicas, canales oficiales).
  - `/mi-acceso/` — Registro post-pago (solo tras reserva confirmada) vía enlace mágico por email o Passkey (WebAuthn), perfil mínimo y borrado inmediato de cuenta y datos.
  - `/admin/` — Panel de Juli protegido por **Cloudflare Access** (editor visual semanal de días/horas/cupos por intervalo, modo viaje/zona horaria fuera de Argentina, tipos de sesión + artículos Throne, excepciones por fecha, gestión de reservas y revisión manual).
  - `/privacidad/`, `/terminos/`, `/salida/` — Páginas legales (con placeholders claramente marcados) y salida neutra del gate `+18`.
- **Backend (`/functions/api/**` + `src/server/**`):**
  - `GET /api/availability` — Disponibilidad semanal en hora Argentina (`America/Argentina/Buenos_Aires`) y UTC, sin exponer datos de terceros.
  - `POST /api/bookings` — Apartado atómico por 15 min (transacción D1 contra sobreventa), Turnstile y rate limiting.
  - `GET /api/bookings/:id` — Estado de reserva protegido por `X-Booking-Token`.
  - `POST /api/webhooks/throne` — Verificación **Ed25519** sobre `timestamp + "." + rawBody`, ventana anti-replay, idempotencia por `event_id`, validación estricta de código + artículo + importe + moneda y derivación a `manual_review` ante cualquier discrepancia.
  - `POST /api/account/register`, `POST /api/account/login`, `GET /api/account/claim`, `POST/GET /api/account/magic-link`, `POST /api/account/passkey`, `GET/PATCH/DELETE /api/account/me`, `POST /api/account/logout`.
  - `GET /api/admin/overview`, `GET/PATCH /api/admin/settings`, `GET/POST /api/admin/clients`, `POST /api/admin/clients/claim-link`, `POST/PATCH /api/admin/session-types`, `POST/PATCH/DELETE /api/admin/templates`, `POST/DELETE /api/admin/exceptions`, `PATCH /api/admin/bookings/:id`, `POST /api/admin/outbox/retry`.
  - `GET /api/currency` — Tipos de cambio orientativos cacheados en Edge con fallback estático.

## Configuración local

1. Copiá `.env.example` a `.env.local` (variables `NEXT_PUBLIC_*`) y `.dev.vars` (variables de Pages Functions). Nunca subas secretos al repositorio.
2. Aplicá las migraciones D1 locales:

```bash
npx wrangler d1 migrations apply goddess-juli-db --local
```

3. Compilá y ejecutá en local:

```bash
npm install
npm run typecheck
npm test
npm run build
npx wrangler pages dev out
```

## Seguridad y operación

- **Patrón Outbox:** Los avisos por Telegram Bot (sin PII innecesaria) y enlaces mágicos por Resend se persisten en `notification_outbox` con reintentos exponenciales; un error de red jamás revierte una reserva confirmada.
- **Hashes únicamente:** Códigos de reserva (`GJ-XXXXXXXX`), enlaces mágicos, sesiones y desafíos WebAuthn se guardan exclusivamente como hashes SHA-256.
- **Guardia de placeholders:** `npm run check:placeholders` (y `npm run build` en rama `main` o con `STRICT_PRODUCTION_BUILD=true`) bloquea el build si queda algún marcador `[COMPLETAR POR JULI` pendiente; mientras tanto, los bloques incompletos permanecen ocultos en la UI pública.
- **Despliegue:** Trabajar en la rama `dev` y validar previews en Cloudflare Pages antes de aprobar un paso a producción.
