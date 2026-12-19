# Documentation — @blackcube/aurelia-bridge-resumablejs

The upload bridge of an Aurelia 2 application: the `blak-upload` attribute, which drives the `Upload` widget rendered
by PHP (`blackcube/bleet`, `Bleet::upload()`) — files dropped or picked, sent in chunks by
[Resumable.js](https://github.com/23/resumable.js) to the actions of `blackcube/resumable`, listed with their preview,
their temporary paths posted by the form. `AbstractUpload` gives the same behavior to the element of a SPA.

## What this package gives you

```
  the page rendered by PHP          Bleet::upload()
     <div blak-upload="endpoint: /upload; preview-endpoint: …; delete-endpoint: …; accept: png,pdf; …">
         [data-upload=dropzone] [data-upload=browse]       ← a file dropped or picked
         [data-upload=list]                                ← one clone of the preview template per file
         <input type="hidden" data-upload="value">         ← @bltmp/a.png, @bltmp/b.pdf — posted by the form
            │
            │  au.enhance() with ResumableConfiguration
            ▼
     Resumable.js   GET  /upload?resumableChunkNumber=…     is this chunk there?
                    POST /upload  (multipart, the chunk)     headers of @blackcube/aurelia-api + X-CSRF-Token
            │
            ▼  {"complete": true, "finalFilename": "a.png"}
     files += @bltmp/a.png    → the list, the value (a change that bubbles)
     a remove, a replacement  → DELETE /upload/delete?name=@bltmp/…
     an error                 → a danger toast on Channels.Toaster (@blackcube/aurelia-kit)
```

Four parts, each owned by one side:

- **The markup** — rendered by PHP: the host carries the attribute and its options, the targets are marked
  `data-upload`, the preview template is the PHP widget's.
- **The upload** — Resumable.js, the chunks, the headers of `@blackcube/aurelia-api` and the CSRF token of the form;
  the list, the value, the deletions, the resets, the error toasts.
- **The server** — `blackcube/resumable` (PHP) or `@blackcube/nodejs-resumablejs`: the chunks, the previews, the
  deletions, in the temporary store `@bltmp`.
- **The styles** — the classes of the markup; the drop zone takes its `data-upload-show` classes while a file is
  dragged over it.

## Contents

| File | Topic |
|---|---|
| [installation.md](installation.md) | Install, register `ResumableConfiguration`, the server side |
| [blak-upload.md](blak-upload.md) | The attribute: the markup, its targets, the options, the behavior |
| [abstract-upload.md](abstract-upload.md) | `AbstractUpload`: the behavior for the element of a SPA |
| [protocol.md](protocol.md) | What the server answers (`blackcube/resumable`), what the bridge sends |

## When to use what

| You want to… | Use |
|---|---|
| Upload files in a form rendered by PHP | `Bleet::upload()`: `blak-upload` on the host, the actions of `blackcube/resumable` routed by the application |
| Several files | `multiple.bind: true`; `max-files` for a limit |
| Restrict the types | `accept: png,pdf`; `type-error` for the toast |
| Upload in a SPA | an element of the application extending `AbstractUpload`, `files` bound both ways |
| Empty the field from the code | `UploadAction.Reset` on `Channels.Upload`, with the `id` of the field |
| Send a bearer token or other headers with the chunks | a codec of `@blackcube/aurelia-api`: the bridge sends its headers |
| Show the errors | the `*-error` texts: each error is a danger toast; without a text, the error is only logged |
| Keep the files | move `@bltmp/<file>` to the final store on the server, when the form is posted |

## Conventions

- **Behavior only.** The markup and its classes are PHP's; the bridge reads its targets, renders the list from the
  template of the markup, writes the value.
- **The value is the truth.** It holds the paths, comma separated: read on attach, written at each change, posted by
  the form. An uploaded file is `@bltmp/<name>`; the application moves it.
- **The temporary store only.** The bridge deletes a file on the server only while it is in `@bltmp`: what is stored
  elsewhere is not the upload's business.
- **No text in the bridge.** The texts of the toasts are options; without them, the errors are logged only.
