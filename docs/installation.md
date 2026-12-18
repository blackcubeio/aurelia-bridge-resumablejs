# Installation

## npm

```bash
npm install @blackcube/aurelia-bridge-resumablejs resumablejs
composer require blackcube/resumable
```

Peer dependencies: `aurelia` `^2.0.0-rc.2`, `@blackcube/aurelia-kit` (the error toasts), `@blackcube/aurelia-api` (the
headers of the requests, `encodeHeaders()`), `resumablejs` `^1.1.0`.

The package is ESM only (`dist/index.es.js`).

## Register the configuration

Once, at the start of the application. `ResumableConfiguration` registers the `blak-upload` attribute.

```typescript
import Aurelia from 'aurelia';
import { BlakConfiguration } from '@blackcube/aurelia-kit';
import { ResumableConfiguration } from '@blackcube/aurelia-bridge-resumablejs';

const au = new Aurelia();
au.register(BlakConfiguration, ResumableConfiguration);
au.enhance({ host: document.body, component: {} });
```

`BlakConfiguration` registers `@blackcube/aurelia-api` too: its headers (the CSRF meta, the codecs of the application)
go with every chunk and every deletion.

Another upload bridge registers the same `blak-upload` attribute with the same markup: the application registers one
bridge, the PHP widget does not change.

## Server side

The application routes the three actions of `blackcube/resumable` — upload, preview, delete — and gives their URLs to
`Bleet::upload()`. See [protocol.md](protocol.md). On NestJS, `@blackcube/nestjs-resumablejs` gives the same answers.
