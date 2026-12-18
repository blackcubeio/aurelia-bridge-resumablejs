# Protocol

The server side is `blackcube/resumable` (PHP); `@blackcube/nestjs-resumablejs` gives the same answers from its
`ResumableService` (`handleTestChunk`, `handleUploadChunk`, `deleteTmpFile`). The routes are the application's.

## The actions

| Action | Request | Answer |
|---|---|---|
| `ResumableUploadHandler` (upload endpoint) | `GET` with `resumableIdentifier`, `resumableFilename`, `resumableChunkNumber`: is this chunk already there? | `200` present, `204` absent, `400` missing parameter |
| | `POST` multipart: the `resumable*` fields of Resumable.js and the chunk as `file` | JSON `{"complete": bool, "finalFilename": string\|null}`; `finalFilename` is set once the last chunk is in |
| `ResumablePreviewHandler` (preview endpoint) | `GET ?name=@bltmp/<file>` (`&original=1` for the full image) | the thumbnail (or the image), the SVG itself, or a file type icon; `404` unknown file, `400` without `name` |
| `ResumableDeleteHandler` (delete endpoint) | `DELETE ?name=@bltmp/<file>` | `204`; `403` for anything outside `@bltmp`; `400` without `name` |

An uploaded file is named `@bltmp/<finalFilename>` (the temporary store of `blackcube/fileprovider`): that is the
value the form posts; the application moves it to its final place.

## What the bridge sends

| Request | Headers | Note |
|---|---|---|
| chunk test, chunk (Resumable.js) | the headers of `@blackcube/aurelia-api` (`encodeHeaders()`) and `X-CSRF-Token` from the `_csrf` input of the form | three chunks at once; no retry |
| delete (`fetch`, `DELETE`) | the same | a refusal is logged |
| preview of an image (`<img src>`) | none | |
| preview of an SVG (`fetch`) | none | the SVG text, written inline |

## Errors

| Answer to a chunk | Effect |
|---|---|
| `400`, `404`, `415`, `422`, `500`, `501` | the upload stops: `upload-error` toast |
| another error | the upload stops (no retry): `upload-error` toast |
| a success without a JSON holding `finalFilename` | `response-error` toast; nothing joins the field |

The CORS are the server's when the actions are on another origin: the chunks and the deletions carry headers, so they
are preflighted.
