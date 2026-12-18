# aurelia-bridge-resumablejs — Integration

## Split

- Package: `AbstractUpload` (the behavior), the `blak-upload` attribute (the markup of the PHP widget). No CSS, no
  text.
- PHP (`blackcube/bleet`): renders the widget (`Bleet::upload()`), its options and texts. `blackcube/resumable`: the
  upload, preview and delete handlers, routed by the application.
- `@blackcube/aurelia-api`: the headers of the requests (`encodeHeaders()`: CSRF meta, codecs). `@blackcube/aurelia-kit`:
  `Channels`, `setState`, the toaster.
- Application: registers `BlakConfiguration` and `ResumableConfiguration`; moves the `@bltmp` files when the form is
  posted.

## Installation

```bash
npm install @blackcube/aurelia-bridge-resumablejs resumablejs
composer require blackcube/resumable
```

Peers: `@blackcube/aurelia-api` `^1.0.0-rc2`, `@blackcube/aurelia-kit` `^1.0.0-rc6`, `aurelia` `^2.0.0-rc.2`,
`resumablejs` `^1.1.0` (`package.json:31-36`).

## Configuration

```typescript
au.register(BlakConfiguration, ResumableConfiguration);
```

| Element | Note |
|---|---|
| `ResumableConfiguration.register()` | registers `BlakUploadCustomAttribute` (`src/index.ts:15-19`) |
| `IApiService`, `IEventAggregator`, `ILogger`, `IPlatform` | resolved by the constructor (`abstract-upload.ts:54-60`): `IApiService` comes from the registration of the kit or of `aurelia-api` |
| another upload bridge | registers the same `blak-upload` with the same markup: one bridge per application |

## Build

| Script (`package.json`) | Does |
|---|---|
| `npm run build` | `rimraf ./dist`, `vite build` (library mode, Aurelia plugin; `aurelia`, `@aurelia/*`, `@blackcube/aurelia-api`, `@blackcube/aurelia-kit`, `resumablejs` external, `vite.config.mts:25-27`), `tsc --emitDeclarationOnly` → `dist/index.es.js`, `dist/types/` |
| `npm test` | Vitest in Chromium (Playwright), with the PHP server of the tests |

## Tests

- `test/upload.spec.ts`, run in a real Chromium (`vitest.config.mts`, `@vitest/browser-playwright`, `playwright`
  pinned to 1.64.0 — the Chromium revision installed): the markup of the contract enhanced with the kit and the bridge
  (`test/bench.ts`), the real Resumable.js, real files (`userEvent.upload`, a `DragEvent` carrying a `DataTransfer`).
  No mock.
- The server is real: `test/global-setup.ts` runs `php -S` on `test/server-php/router.php`, which routes the three
  handlers of `blackcube/resumable` over a store in `test/server-php/store` (emptied before and after), answers the
  preflights, refuses a wrong `X-CSRF-Token` with `422`, and has `/unreadable` for an answer without JSON. It needs
  PHP 8.2 and `composer install` in `test/server-php` (`composer.lock` committed).
- Resumable.js, the kit and `aurelia-api` are optimized before the run (`optimizeDeps`), or Vite would discover them
  during it and reload the page under the tests.
- The chunks are counted from the resource timings of the page (`performance`), the stored files read back through
  the preview handler (`&original=1`).
- The members of the attribute are read through `CustomAttribute.for(…)?.viewModel` cast to `AbstractUpload`: the
  `accept` bindable shadows the `accept(visitor)` hook, which defeats the generic.
- On 2026-12-18: 22 passed.
