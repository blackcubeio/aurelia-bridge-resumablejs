# `AbstractUpload` (SPA)

The behavior of `blak-upload` without markup, for a SPA where the application renders its own: the attribute itself
extends it.

## The element of the application

The element extends `AbstractUpload` and gives its template: the drop zone and the browse button as `ref`, the files
rendered from `files`.

```typescript
import { customElement } from 'aurelia';
import { AbstractUpload } from '@blackcube/aurelia-bridge-resumablejs';

@customElement('app-upload')
export class AppUpload extends AbstractUpload {}
```

```html
<template>
    <div ref="dropzone" class="… border-primary-300" data-upload-show="border-primary-600" data-upload-hide="border-primary-300">
        … <button type="button" ref="browseButton">…</button>
    </div>
    <div repeat.for="file of files">
        ${file.originalName} <button type="button" click.trigger="onClickRemove($event, file)">…</button>
    </div>
</template>
```

```html
<app-upload files.two-way="uploaded" endpoint="/api/uploads" delete-endpoint="/api/uploads/__name__" accept="pdf"></app-upload>
```

## Members

| `AbstractUpload` | Meaning |
|---|---|
| the options of `blak-upload` | bindables, the same names and meanings |
| `files` | two-way: `IUploadFile[]`, `{ path, originalName }` — the path `@bltmp/<finalFilename>` once uploaded |
| `dropzone`, `browseButton` | the drop zone and the browse button of the template (`ref`) |
| `onClickRemove(event, file)` | removes a file (its button): out of `files`, and deleted on the server while temporary |

The behavior is the attribute's: the chunks, the headers, the replacement in single mode, `max-files`, the deletions,
the resets, the toasts. The list, the value and the previews are the element's: it renders `files`.
