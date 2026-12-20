# Goddess Juli (`@JuliBr4tty`) — Editorial Landing

Landing page estática de alta conversión construida con **Next.js (App Router, `output: "export"`)**, **TypeScript**, **Tailwind CSS** y **Framer Motion**.

## Desarrollo local

```bash
npm install
npm run dev
```

Validación completa (tipos, invariantes y exportación estática en `out/`):

```bash
npm run typecheck
npm test
npm run build
```

## Cómo actualizar fotos, textos o enlaces

Todo el contenido, enlaces oficiales y rutas de fotografías están centralizados en `src/data/site.ts`:

- **Fotografías:** Reemplaza los archivos dentro de `public/images/` conservando el nombre (`portrait-wine.jpg`, `luxury-heels.jpg`, `obsidian-boots.jpg`, `tribute-wallet.jpg`, `golden-key.jpg`, `leather-boots.jpg`, `presencial-sub.jpg`, `og-cover.jpg`) o ajusta el objeto `MEDIA` en `src/data/site.ts`.
- **Enlaces oficiales:** Configurados en `LINKS` y `CHANNELS` (`Throne`, `Telegram`, `X`).
- **Movimiento accesible:** Respeta `prefers-reduced-motion` automáticamente y ofrece un control manual en el pie de página.

## Despliegue

### Cloudflare Pages (recomendado — rama `dev` para previews)
- **Build command:** `npm run build`
- **Build output directory:** `out`
- **Preview en rama `dev`:** cada despliegue en `dev` publica su URL de preview independiente antes de pasar a `main`.

### Vercel
- Conecta el repositorio en Vercel (framework preset **Next.js**); el proyecto exporta estáticamente sin backend ni secretos requeridos.
