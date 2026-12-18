# @blackcube/aurelia-bridge-resumablejs — LLM index

**Role:** the upload bridge of an Aurelia 2 application. `AbstractUpload` holds the behavior without markup: Resumable.js
sends each file dropped or picked in chunks to the upload endpoint (`blackcube/resumable` or
`@blackcube/nestjs-resumablejs`), with the headers of `@blackcube/aurelia-api` and the CSRF token of the form; the file
uploaded joins `files` as `@bltmp/<finalFilename>`; removals and replacements delete the temporary file on the server;
errors are danger toasts of `@blackcube/aurelia-kit`. The `blak-upload` attribute extends it on the markup of the PHP
`Upload` widget (`blackcube/bleet`): the list rendered from the template of the markup, the value written to the hidden
input. A SPA extends `AbstractUpload` with an element of its own.

## Package card

| | |
|---|---|
| Package | `@blackcube/aurelia-bridge-resumablejs` |
| Entry | the package root only; ES module only (`dist/index.es.js`); 3 runtime exports, 1 type (`src/index.ts:6-19`) |
| Configuration | `ResumableConfiguration`, registers `BlakUploadCustomAttribute` (`src/index.ts:15-19`) |
| Attribute | `blak-upload`, default property `endpoint` (`src/attributes/upload.ts:10`) |
| Base class | `AbstractUpload`, its bindables (`src/abstracts/components/abstract-upload.ts:31-44`) |
| Type | `IUploadFile { path, originalName }` (`abstract-upload.ts:9-12`) |
| Requires | peers `@blackcube/aurelia-api` `^1.0.0-rc2`, `@blackcube/aurelia-kit` `^1.0.0-rc6`, `aurelia` `^2.0.0-rc.2`, `resumablejs` `^1.1.0` (`package.json:31-36`) |
| Server side | `blackcube/resumable` (upload, preview, delete handlers) or `@blackcube/nestjs-resumablejs`; `blackcube/bleet` (`Bleet::upload()`) renders the markup |
| License | BSD-3-Clause |

## Rules

- Without `endpoint` or without a drop zone, `attached` only logs (`abstract-upload.ts:63-64`).
- Resumable: `chunkSize` of the option, 3 simultaneous uploads, permanent errors `400, 404, 415, 422, 500, 501`, no retry
  (`:115-121`); a status other than 200 or 201 is an error (`resumablejs/resumable.js:829-834`).
- Headers of every chunk and every delete: `IApiService.encodeHeaders()` + `X-CSRF-Token` from `input[name=_csrf]` of
  the enclosing form, read at each file added and each delete (`abstract-upload.ts:104-109`, `:136-138`, `:245-252`).
- `files` is the truth: an uploaded file is `@bltmp/<finalFilename>` (`:268`); multiple appends, single replaces and
  deletes the replaced temporary file (`:270-277`).
- Only a path starting with `@bltmp/` is deleted on the server, and only with a `deleteEndpoint` (`:167-187`).
- `maxFiles` acts with `multiple` only; files beyond the room left are removed from Resumable before anything is sent
  (`:193-202`, `:247`).
- `maxFiles` and `chunkSize` are read with `Number()` (`:37-38`, `:306-308`).
- A toast is published only when its text is not empty; `{name}`, `{types}`, `{max}` replaced once each (`:207-221`).
- Reset (`Channels.Upload` with the id or without id, form `reset`) empties `files`, deletes nothing (`:289-300`).
- `blak-upload`: `data-disabled` skips everything (`upload.ts:28`); the value is read on attach (`:29`, `:131-137`) and
  written at each change of `files` with a bubbling `change` (`:37-40`, `:46-53`).
- The `accept` bindable shadows the `accept(visitor)` hook of an Aurelia view model: typing
  `CustomAttribute.for<AbstractUpload>()` fails, and a visit of the controller throws (`this._vm.accept is not a
  function`).

## Parts

| File | Content | Read when |
|---|---|---|
| `blak-upload.md` | The markup, the targets, the options, each behavior with its line. | before writing the markup or the options |
| `abstract-upload.md` | The base class: bindables, members, lifecycle, the element of a SPA. | before an element of a SPA |
| `protocol.md` | The requests sent, the answers read, the errors. | before routing the server side |
| `integration.md` | Installation, configuration, build, tests. | before plugging the package in |
| `extension.md` | Overridable points, what does not extend. | before extending |

A bare reference (`:n`) points into the file named last before it.
