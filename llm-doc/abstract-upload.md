# aurelia-bridge-resumablejs — `AbstractUpload`

File: `src/abstracts/components/abstract-upload.ts`.

## Members

| Member | Visibility | Role | Ref |
|---|---|---|---|
| bindables | public | the options of `blak-upload` (see `blak-upload.md`) | `:31-43` |
| `files` | public, two-way | `IUploadFile[]`, the truth of the field | `:44` |
| `dropzone`, `browseButton` | protected | set by the subclass before `attached` (`ref` in a template, `attaching` in the attribute) | `:46-47` |
| `element`, `p` | protected | the host (`INode`), `IPlatform` | `:56`, `:58` |
| constructor | public | `ILogger` scoped `upload`, `INode`, `IEventAggregator`, `IPlatform`, `IApiService`, all by `resolve()` | `:54-60` |
| `attached()` | public | form, Resumable, `Channels.Upload`, form `reset` | `:62-71` |
| `detaching()` | public | the reverse, drop unassigned | `:73-83` |
| `onClickRemove(event, file)` | public | stops the event, removes, deletes on the server | `:88-97` |
| the rest | private | headers, Resumable, deletion, limit, toasts, handlers | `:104-300` |

## The element of a SPA

```typescript
@customElement('app-upload')
export class AppUpload extends AbstractUpload {}
```

```html
<template>
    <div ref="dropzone" data-upload-show="border-primary-600" data-upload-hide="border-primary-300">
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

- `ref` sets `dropzone` and `browseButton` before `attached` reads them (`:63`, `:145-155`).
- The element renders `files` itself: the list, the value and the previews of `blak-upload` are the attribute's
  (`src/attributes/upload.ts:37-125`), not the base class's.
- A subclass that overrides `attached` or `detaching` calls `super` (as `upload.ts:30` does).
- Measured in `test/upload.spec.ts` (the SPA test): `files.two-way` receives `@bltmp/<name>` once uploaded.
