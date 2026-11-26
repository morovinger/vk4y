# CLAUDE.md - Project Context for Claude Code

## Project Overview

**VK4Y** is a free, browser-based photo downloader for VK.com (VKontakte). The application runs 100% client-side with no server processing, ensuring user privacy. Users can authenticate with VK, select albums, and download photos as ZIP files.

**Live Site:** https://vk4y.ru

## Tech Stack

- **Framework:** Nuxt 3 (SSR disabled, client-only SPA)
- **UI:** Vue 3 + Vuetify 3 (Material Design 2)
- **Language:** TypeScript
- **Styling:** LESS
- **i18n:** @nuxtjs/i18n (Russian default, English available)
- **Build:** Vite via Nuxt
- **Deployment:** GitHub Pages (gh-pages)

## Project Structure

```
vk4y/
├── pages/
│   ├── index.vue          # Main download page (URL input, album selection, ZIP creation)
│   └── about.vue          # FAQ/About page
├── components/
│   ├── album/             # Album-related components
│   │   ├── AlbumUrlForm.vue
│   │   ├── AlbumSelector.vue
│   │   ├── DownloadActions.vue
│   │   └── MetadataSettings.vue
│   ├── common/
│   │   ├── error.vue
│   │   └── StatusDisplay.vue
│   └── VkAuth.vue         # VK OAuth component
├── services/
│   └── vkPhotoService.ts  # VK API interaction (albums, photos, metadata)
├── composables/
│   └── useGlobalError.ts  # Global error state
├── plugins/
│   └── globalToken.ts     # VK auth token from cookies
├── types/
│   └── global.d.ts        # TypeScript interfaces (Album, Photo, PhotoMetadata)
├── layouts/
│   └── default.vue        # App shell with nav drawer
├── assets/
│   └── style.less         # Global styles
└── public/                # Static assets (favicon, og-image, robots.txt)
```

## Key Files

- **nuxt.config.ts** - App configuration, modules, SEO settings
- **i18n.config.ts** - All translation strings (Russian/English)
- **services/vkPhotoService.ts** - Core VK API service class
- **pages/index.vue** - Main application logic and ZIP creation

## Common Commands

```bash
npm run dev        # Start development server (localhost:3000)
npm run build      # Production build
npm run generate   # Static site generation
npm run lint       # ESLint check
npm run lint:fix   # Auto-fix lint issues
npm run deploy     # Deploy to GitHub Pages
```

## Environment Variables

Create `.env` file based on `.env.example`:

```bash
NUXT_PUBLIC_VK_APP_ID=6656971
NUXT_PUBLIC_YANDEX_METRIKA_ID=your_metrika_counter_id
```

## VK API Integration

- No VK Open API SDK (`openapi.js`): it detected the session through third-party cookies on `login.vk.ru`, which Firefox and Safari block, so login failed there. `utils/vkApi.ts` replaces it:
  - Login: OAuth implicit flow, redirect to `oauth.vk.ru/authorize` with `redirect_uri` = current page (must be on the app's base domain; `https://vk4y.ru/` is accepted, other domains are rejected), `state` checked against sessionStorage
  - VK returns with `#access_token=...`; an inline `<head>` script in `nuxt.config.ts` moves the hash to sessionStorage before any other JS runs, so Metrika (`trackHash`) never records the token. `VkAuth.vue` then stores it
  - API calls: JSONP to `https://api.vk.ru/method/...` with the token (no CORS for us there). Error 5 (bad/expired token) logs the user out
- API Version: 5.199
- Auth token stored in cookie: `vk_app_{appId}` (`access_token=...&user_id=...&expire=<unix>`; `plugins/globalToken.ts` also reads old openapi cookies, where `sid` is the token)
- Key methods in `vkPhotoService.ts`:
  - `getUserAlbums()` - Fetch album list or specific album
  - `getUserPhotos()` - Recursive pagination for 1000+ photos
  - `extractLargestImages()` - Select best quality image
  - `getPhotoMetadata()` - Fetch likes, comments, tags

## Special Album IDs

- `-6` = Wall photos
- `-7` = Profile photos
- `saved` = Saved photos (not downloadable due to VK permissions)

## Architecture Notes

- **ZIP batching:** Albums with 1500+ photos split into multiple ZIPs
- **Memory management:** Proper blob URL handling with cleanup
- **No server-side:** All processing happens in browser
- **Progress tracking:** Real-time percentage during download
- **Analytics:** Yandex Metrika integration (optional, configurable via env var)

## Coding Conventions

- Vue 3 Composition API with `<script setup>`
- Component imports explicit (not auto-imported)
- i18n keys in `i18n.config.ts` for all UI text
- Vuetify components prefixed with `v-`
- TypeScript strict mode

## Testing

Currently no test suite. When adding tests:
- Use Vitest for unit tests
- Use Playwright/Cypress for e2e
- Mock VK API responses

## Deployment

GitHub Pages deployment via GitHub Actions:
- Custom domain: `vk4y.ru`
- Base URL: `/` (root, not subdirectory)
- Assets directory: `assets` (not `_assets` for GH Pages compatibility)
- Automatic deployment on push to `main` branch
- Yandex Metrika integration for analytics
