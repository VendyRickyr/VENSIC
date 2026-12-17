# VENSIC

Music and podcast player (Expo/React Native).

## Run locally

```bash
npm install
npm start
```

For web:

```bash
npm run web
```

## Build for production

```bash
npm run build
```

Output folder: `dist/`.

## Hosting (static)

Connect the GitHub repository to Cloudflare Pages, Vercel, or Netlify.

- Build command: `npm run build`
- Output directory: `dist`

SPA fallback and cache headers are included via `public/_redirects`, `netlify.toml`, and `vercel.json`.

## Release an update

1. Bump version in `package.json` and `public/version.json`.
2. Update changelog in `public/version.json` and `CHANGELOG.md`.
3. Commit and push to `main`.
4. Hosting deploys automatically.
5. Users see the in-app update popup.