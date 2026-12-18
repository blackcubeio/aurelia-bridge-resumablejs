# `blak-upload`

The `Upload` widget of `blackcube/bleet`, its files sent in chunks, its temporary paths posted by the form.

## The markup rendered by PHP

`blackcube/bleet`: `Bleet::upload()`.

```html
<div blak-upload="endpoint: /upload; preview-endpoint: /upload/preview?name=__name__; delete-endpoint: /upload/delete?name=__name__; multiple.bind: false; accept: jpg,png; type-error: …; upload-error: …; response-error: …; error-title: …">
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

| Element | Role |
|---|---|
| `[data-upload=dropzone]` | drop target; its `data-upload-show` classes while a file is dragged over it, its `data-upload-hide` classes otherwise |
| `[data-upload=browse]` | opens the file picker |
| `[data-upload=value]` | the hidden input holding the paths, comma separated: read on attach, written at each change (a `change` that bubbles) |
| `[data-upload=list]` | receives one clone of the preview template per file |
| `template[data-upload=preview-template]` | one file: the link to the preview, the image (shown once loaded) or the icon, the name, the remove button |
| `data-disabled` on the host | the widget is only shown |

## Options

| Option | Meaning |
|---|---|
| `endpoint` | upload endpoint (default property); without it, or without a drop zone, the attribute does nothing |
| `preview-endpoint`, `delete-endpoint` | URLs with `__name__`, replaced by the URL-encoded path of the file |
| `id` | the id of the field, the one a `UploadAction.Reset` targets |
| `accept` | accepted extensions, comma separated |
| `multiple` | `true` appends files, `false` replaces the current one |
| `max-files` | with `multiple`, the most files of the field (default: no limit); a file beyond is refused |
| `chunk-size` | size of a chunk in bytes (default 512 KB) |
| `type-error` | toast text for a refused type; `{name}` and `{types}` are replaced |
| `upload-error` | toast text for a failed upload; `{name}` is replaced |
| `response-error` | toast text for an unreadable server answer; `{name}` is replaced |
| `max-files-error` | toast text for a file beyond `max-files`; `{name}` and `{max}` are replaced |
| `error-title` | title of the error toasts |

`max-files` and `chunk-size` are numbers: written as text (`max-files: 3`, as PHP writes them), they are read as
numbers. The kit and the bridge write no text: without a text, the error is only logged.

## Behavior

- On attach, the paths of the value are listed, each named after its last segment, its preview loaded.
- A dropped or picked file is sent at once, in chunks. Each request (chunk, delete) carries the headers of
  `@blackcube/aurelia-api` — `IApiService.encodeHeaders()`: its CSRF meta and the codecs of the application, such as
  an `Authorization` — and the CSRF token of the enclosing form (`_csrf`), read at each request and sent as
  `X-CSRF-Token`.
- Once sent, the file is `@bltmp/<name>` in the list and the value. It leaves Resumable: the same file dropped again
  is sent again.
- The preview: an image is shown once loaded (the icon hidden); an SVG file is written inline, its `width` and
  `height` removed so that the markup sizes it. The link opens the original (`&original=1`).
- A file refused for its type gives the `type-error` toast with its name and the accepted types.
- Single mode: a new file replaces the current one, and the replaced temporary file is deleted on the server.
- Multiple mode with `max-files`: the files beyond the room left (`max-files` less the files of the field) are refused
  before anything is sent, each with the `max-files-error` toast; of several files dropped at once, the first ones
  within the room are sent.
- Remove: the file leaves the list and the value; a temporary file (`@bltmp/…`) is deleted on the server.
- A chunk refused by the server gives the `upload-error` toast; an answer without `finalFilename` the `response-error`
  toast.
- Reset: `UploadAction.Reset` on `Channels.Upload` (`@blackcube/aurelia-kit`) for the `id` of the field, or without id
  for every upload, and the `reset` of the enclosing form empty the list and the value; the temporary files stay on
  the server.
- Detaching removes the drop listeners and the subscriptions: a file dropped, a reset are ignored.

```typescript
resolve(IEventAggregator).publish(Channels.Upload, <IUpload>{ action: UploadAction.Reset, id: 'document-file' });
```
