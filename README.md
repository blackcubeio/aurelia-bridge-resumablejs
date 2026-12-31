# @blackcube/aurelia-bridge-resumablejs

Aurelia 2 bridge for [Resumable.js](https://github.com/23/resumable.js): the `blak-upload` attribute that drives
the `Upload` widget of `blackcube/bleet`. Files are sent in chunks to the actions of **`blackcube/resumable`**,
its server side. `AbstractUpload` gives the same behavior to the element of a SPA.

Another upload bridge (tus…) registers the same `blak-upload` attribute with the same markup: the application
registers one bridge, the PHP widget does not change.

Documentation: [docs/](docs/index.md) for developers, [llm-doc/](llm-doc/index.md) for LLMs — both shipped in the
package.

## Installation

```bash
npm install @blackcube/aurelia-bridge-resumablejs resumablejs
composer require blackcube/resumable
```

Peer dependencies: `aurelia` `^2.0.0-rc.2`, `@blackcube/aurelia-kit` (error toasts), `@blackcube/aurelia-api` (the
headers of the requests), `resumablejs` `^1.1.0`. ESM only.

## Configuration

```typescript
import Aurelia from 'aurelia';
import { BlakConfiguration } from '@blackcube/aurelia-kit';
import { ResumableConfiguration } from '@blackcube/aurelia-bridge-resumablejs';

const au = new Aurelia();
au.register(BlakConfiguration, ResumableConfiguration);
au.enhance({ host: document.body, component: {} });
```

The application routes the upload, preview and delete actions of `blackcube/resumable`. See
[docs/installation.md](docs/installation.md) and [docs/protocol.md](docs/protocol.md).

## `blak-upload`

```html
<div blak-upload="endpoint: /upload; preview-endpoint: /upload/preview?name=__name__; delete-endpoint: /upload/delete?name=__name__; multiple.bind: false; accept: jpg,png; type-error: …; upload-error: …; response-error: …; error-title: …">
    <div data-upload="dropzone" data-upload-show="border-primary-600 bg-primary-50" data-upload-hide="">
        … <button type="button" data-upload="browse">…</button>
    </div>
    <div data-upload="list"></div>
    <input type="hidden" data-upload="value" name="files" value="@bltmp/a.png">
    <template data-upload="preview-template">…</template>
</div>
```

A file dropped or picked is sent at once, in chunks, with the headers of `@blackcube/aurelia-api` and the CSRF token of
the form; once sent, `@bltmp/<name>` joins the list and the value, which dispatches a bubbling `change`. Errors are
danger toasts, with the texts given. See [docs/blak-upload.md](docs/blak-upload.md), and
[docs/abstract-upload.md](docs/abstract-upload.md) for a SPA.

## Related packages

| Package | |
|---|---|
| [`blackcube/bleet`](https://packagist.org/packages/blackcube/bleet) ([GitHub](https://github.com/blackcubeio/bleet)) | PHP: renders the `Upload` widget (`Bleet::upload()`), the markup of `blak-upload` |
| [`blackcube/resumable`](https://packagist.org/packages/blackcube/resumable) ([GitHub](https://github.com/blackcubeio/resumable)) | PHP: the upload, preview and delete handlers, the server side |
| [`@blackcube/resumablejs`](https://www.npmjs.com/package/@blackcube/resumablejs) ([GitHub](https://github.com/blackcubeio/nodejs-resumablejs)) | Node: the same answers from `ResumableService` |
| [`@blackcube/nestjs-resumablejs`](https://www.npmjs.com/package/@blackcube/nestjs-resumablejs) ([GitHub](https://github.com/blackcubeio/nestjs-resumablejs)) | NestJS: the module and the routes on `ResumableService` |
| [`blackcube-resumablejs`](https://crates.io/crates/blackcube-resumablejs) ([GitHub](https://github.com/blackcubeio/rust-resumable)) | Rust: the same answers |
| [`axum-resumablejs`](https://crates.io/crates/axum-resumablejs) ([GitHub](https://github.com/blackcubeio/axum-resumablejs)) | Rust: the routes on that service, for axum |

## Tests

`npm test`: Vitest in Chromium (Playwright), the markup of the contract with the real Resumable.js, real files and a
real PHP server running `blackcube/resumable` (`test/server-php`, `composer install` first).

## License

BSD-3-Clause, see [LICENSE.md](LICENSE.md).
