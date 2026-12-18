# aurelia-bridge-resumablejs — `blak-upload`

Files: `src/attributes/upload.ts`, `src/abstracts/components/abstract-upload.ts`, `src/index.ts`.

## Markup

```html
<div blak-upload="endpoint: /upload; preview-endpoint: /upload/preview?name=__name__; delete-endpoint: /upload/delete?name=__name__; multiple.bind: true; max-files: 3; accept: jpg,png; type-error: …; upload-error: …; response-error: …; max-files-error: …; error-title: …">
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

| Element | Role | Ref |
|---|---|---|
| host | carries `blak-upload`; the targets are read at `attaching` | `src/attributes/upload.ts:16-22` |
| `data-disabled` on the host | nothing is read, nothing listens | `:27-32` |
| `[data-upload=dropzone]` | drop target, `data-upload-show` / `data-upload-hide` classes (`setState` of the kit) | `:17`, `abstract-upload.ts:149-155`, `:223-239` |
| `[data-upload=browse]` | file picker (Resumable `assignBrowse`, a hidden `input[type=file]` inside) | `:18`, `abstract-upload.ts:145-147` |
| `[data-upload=value]` | paths, comma separated: read on attach, written at each change, `change` bubbling | `:20`, `:29`, `:46-53`, `:131-137` |
| `[data-upload=list]` | emptied and filled with one clone of the template per file | `:19`, `:55-91` |
| `[data-upload=preview-template]` | first element child cloned | `:21`, `:60-61` |
| `[data-upload=preview-link]` | `href` = preview URL + `&original=1`, `#` without preview endpoint | `:64-67` |
| `[data-upload=preview-image]`, `[data-upload=preview-icon]` | image shown once loaded, icon hidden; SVG inline instead | `:69-74`, `:97-125` |
| `[data-upload=preview-name]` | `originalName` | `:76-79` |
| `[data-upload=preview-remove]` | `onClickRemove` | `:81-86` |

## Options (bindables of `AbstractUpload`)

| Option | Type, default | Meaning | Ref |
|---|---|---|---|
| `endpoint` | `string`, `''` | upload endpoint; default property | `abstract-upload.ts:31`, `upload.ts:10` |
| `id` | `string`, `''` | target of `UploadAction.Reset` | `:32`, `:290` |
| `preview-endpoint` | `string`, `''` | `__name__` → `encodeURIComponent(path)` | `:33`, `upload.ts:42-44` |
| `delete-endpoint` | `string`, `''` | `__name__` → `encodeURIComponent(path)` | `:34`, `:171` |
| `accept` | `string`, `''` | extensions, comma separated → Resumable `fileType` | `:35`, `:123-134` |
| `multiple` | `boolean`, `false` | append or replace | `:36`, `:270-277` |
| `max-files` | `number`, `0` (no limit) | most files, with `multiple` | `:37`, `:193-202` |
| `chunk-size` | `number`, `524288` | bytes per chunk | `:38`, `:117` |
| `type-error` | `string`, `''` | `{name}`, `{types}` (upper case, `, `) | `:39`, `:128-133` |
| `response-error` | `string`, `''` | `{name}` | `:40`, `:278-281` |
| `upload-error` | `string`, `''` | `{name}` | `:41`, `:284-287` |
| `max-files-error` | `string`, `''` | `{name}`, `{max}` | `:42`, `:199` |
| `error-title` | `string`, `''` | title of the toasts | `:43`, `:216` |

An option the bridge does not declare breaks the compilation of the template (`AUR0707`).

## Behavior

| When | Does | Ref |
|---|---|---|
| `attached` | `data-disabled` → nothing; else `files` from the value, then `AbstractUpload.attached` | `upload.ts:27-32` |
| `files` changes | list rendered again, value written, `change` dispatched | `:37-40` |
| file added | refuse beyond `max-files`, encode the headers, `upload()` | `abstract-upload.ts:245-252` |
| file uploaded | out of Resumable; `finalFilename` → `@bltmp/…` appended or replacing | `:258-282` |
| type refused | `type-error` toast | `:128-133` |
| chunk error | `upload-error` toast | `:284-287` |
| remove clicked | out of `files`; temporary file deleted | `:88-97` |
| reset (channel, form) | `files = []` | `:289-300` |
| `detaching` | drop unassigned, listeners and subscription removed | `:73-83` |

## Known behaviors

- Single mode, the same file name dropped again: the upload gives the same `@bltmp/<name>`, and the "previous" file
  deleted after the success is that path, so the value names a file deleted on the server (`:273-276`).
- The browse button stays assigned after `detaching` (only the drop is unassigned, `:76-82`).
