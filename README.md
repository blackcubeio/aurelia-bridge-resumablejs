# @blackcube/aurelia-bridge-resumablejs

Aurelia 2 bridge for [Resumable.js](https://github.com/23/resumable.js): the `bleet-upload` attribute that drives
the `Upload` widget of `blackcube/bleet`. Files are sent in chunks to the actions of **`blackcube/resumable`**,
its server side.

Another upload bridge (tus…) registers the same `bleet-upload` attribute with the same markup: the application
registers one bridge, the PHP widget does not change.

## Installation

```bash
npm install @blackcube/aurelia-bridge-resumablejs resumablejs
composer require blackcube/resumable
```

Peer dependencies: `aurelia` `^2.0.0-rc.2`, `@blackcube/aurelia-kit` `^1.0.0-rc1` (error toasts),
`@blackcube/aurelia-api` `^1.0.0-rc2` (the headers of the requests, `encodeHeaders()`), `resumablejs` `^1.1.0`.

## Configuration

```typescript
import Aurelia from 'aurelia';
import { BleetConfiguration } from '@blackcube/aurelia-kit';
import { ResumableConfiguration } from '@blackcube/aurelia-bridge-resumablejs';

const au = new Aurelia();
au.register(BleetConfiguration, ResumableConfiguration);
au.enhance({ host: document.body, component: {} });
```

## Server side: `blackcube/resumable`

The three actions the attribute calls, routed by the application:

| Action | Request | Answer |
|---|---|---|
| `ResumableUploadHandler` (upload endpoint) | `GET` with `resumableIdentifier`, `resumableFilename`, `resumableChunkNumber`: is this chunk already there? | `200` present, `204` absent, `400` missing parameter |
| | `POST` multipart: the `resumable*` fields of Resumable.js and the chunk as `file` | JSON `{"complete": bool, "finalFilename": string\|null}`; `finalFilename` is set once the last chunk is in |
| `ResumablePreviewHandler` (preview endpoint) | `GET ?name=@bltmp/<file>` (`&original=1` for the full image) | the thumbnail (or the image), the SVG itself, or a file type icon; `404` unknown file, `400` without `name` |
| `ResumableDeleteHandler` (delete endpoint) | `DELETE ?name=@bltmp/<file>` | `204`; `403` for anything outside `@bltmp`; `400` without `name` |

An uploaded file is named `@bltmp/<finalFilename>` (the temporary store of `blackcube/fileprovider`): that is the
value the form posts; the application moves it to its final place.

## `bleet-upload`

Markup rendered by `Bleet::upload()` (`blackcube/bleet`):

```html
<div bleet-upload="endpoint: /upload; preview-endpoint: /upload/preview?name=__name__; delete-endpoint: /upload/delete?name=__name__; multiple.bind: false; accept: jpg,png; type-error: …; upload-error: …; response-error: …; error-title: …">
    <div data-upload="dropzone" data-upload-show="border-primary-600 bg-primary-50" data-upload-hide="">
        … <button type="button" data-upload="browse">…</button>
    </div>
    <div data-upload="list"></div>
    <input type="hidden" data-upload="value" name="files" value="@bltmp/a.png, @bltmp/b.png">
    <template data-upload="preview-template">
        <div>
            <a data-upload="preview-link" href="#" target="_blank">
                <img data-upload="preview-image" hidden>
                <svg data-upload="preview-icon">…</svg>
            </a>
            <div data-upload="preview-name"></div>
            <button type="button" data-upload="preview-remove">…</button>
        </div>
    </template>
</div>
```

| Option | Meaning |
|---|---|
| `endpoint` | upload endpoint (default property); without it, the attribute does nothing |
| `preview-endpoint`, `delete-endpoint` | URLs with `__name__`, replaced by the URL-encoded file name |
| `accept` | accepted extensions, comma separated |
| `multiple` | `true` appends files, `false` replaces the current one |
| `max-files`, `chunk-size` | Resumable.js limits (chunk size in bytes, default 512 KB) |
| `type-error` | toast text for a refused type; `{name}` and `{types}` are replaced |
| `upload-error` | toast text for a failed upload; `{name}` is replaced |
| `response-error` | toast text for an unreadable server answer |
| `error-title` | title of the error toasts |

The kit and the bridge write no text: without a text, the error is only logged.

| Markup | Role |
|---|---|
| `[data-upload=dropzone]` | drop target; `data-upload-show` classes while a file is dragged over it |
| `[data-upload=browse]` | opens the file picker |
| `[data-upload=value]` | hidden input holding the file names, comma separated; a `change` event is fired on each update |
| `[data-upload=list]` | receives one clone of the preview template per file |
| `template[data-upload=preview-template]` | one file: link to the preview, image (shown once loaded) or icon, name, remove button |

Behavior:

- A dropped or picked file is uploaded at once. Each request (chunk, delete) carries the headers of
  `@blackcube/aurelia-api` — `IApiService.encodeHeaders()`: its CSRF meta and the codecs of the application, such as
  an `Authorization` — and the CSRF token of the enclosing form (`_csrf`), read at each request and sent as
  `X-CSRF-Token`. A PHP page without codec sends the same headers as before.
- Once uploaded, the file leaves Resumable: the same file dropped again is uploaded again.
- A file refused for its type gives the `type-error` toast with its name.
- Single mode: a new file replaces the current one, and the previous temporary file is deleted on the server.
- Remove: the file leaves the list and the value; a temporary file (`@bltmp/…`) is deleted on the server.
- An element with `data-disabled` is left inert. Detaching removes the drop listeners of Resumable too.
- Reset: `UploadAction.Reset` on `Channels.Upload` (`@blackcube/aurelia-kit`) for the `id` of the field (option `id`,
  written by the PHP widget from the field id), or without id for every upload, and the `reset` of the enclosing form
  empty the list and the value (`change` dispatched); the temporary files stay on the server.

```typescript
resolve(IEventAggregator).publish(Channels.Upload, <IUpload>{ action: UploadAction.Reset, id: 'document-file' });
```

## License

BSD-3-Clause, see [LICENSE.md](LICENSE.md).
