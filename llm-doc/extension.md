# aurelia-bridge-resumablejs — Extension

## Extension points

| Where | Member | Use |
|---|---|---|
| a SPA element | `extends AbstractUpload`, `ref="dropzone"`, `ref="browseButton"`, `files` | its own markup on the same behavior (`src/abstracts/components/abstract-upload.ts:30`, `:46-47`) |
| lifecycle | `attached()`, `detaching()` overridden with `super` | read targets, read a value, as the attribute does (`src/attributes/upload.ts:27-32`) |
| `files` | bound two-way, or `filesChanged()` in a subclass | follow the field (`upload.ts:37-40`) |
| headers | a codec of `@blackcube/aurelia-api` | `Authorization` or any header on every chunk and delete (`abstract-upload.ts:104-109`) |
| reset | `UploadAction.Reset` on `Channels.Upload` (`@blackcube/aurelia-kit`) | empty a field (its `id`) or all (`:289-293`) |
| texts | the `*-error` options, `error-title` | the toasts, with `{name}`, `{types}`, `{max}` (`:207-221`) |
| the change | a `change` listener on the value or the form | `blak-upload` dispatches it at each change (`upload.ts:51`) |
| styles | `data-upload-show` / `data-upload-hide` of the drop zone, the classes of the template | the drag state and the list |

## Not extensible

| Element | Reason |
|---|---|
| the configuration of Resumable | built in a private method: 3 simultaneous uploads, permanent errors, no retry (`abstract-upload.ts:114-161`) |
| the temporary prefix | `@bltmp/`, an enum of the file (`:15-17`) |
| the CSRF input | `input[name=_csrf]` of the enclosing form, header `X-CSRF-Token` (`:106-107`) |
| the toast | `UiLevel.Danger`, 5 s, id `upload-error-<time>` (`:209-219`) |
| the target names | `data-upload="…"`, fixed in the attribute (`upload.ts:17-21`, `:64-81`) |
| the separator of the value | `, ` written, `\s*,\s*` read (`upload.ts:48-50`, `:132`) |
| the options | the bindables only: another option breaks the template (`AUR0707`) |
| the option `accept` | its name shadows the `accept(visitor)` hook of Aurelia; renaming it changes the contract of `blackcube/bleet` |
