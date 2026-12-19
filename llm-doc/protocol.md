# aurelia-bridge-resumablejs — Protocol

## Requests sent

| Request | By | Headers | Ref |
|---|---|---|---|
| `GET <endpoint>?resumableChunkNumber=…&resumableIdentifier=…&resumableFilename=…` (chunk test) | Resumable (`testChunks` default) | `encodeHeaders()` + `X-CSRF-Token` | `abstract-upload.ts:136-138` |
| `POST <endpoint>`, multipart, the chunk as `file` | Resumable | the same | `:115-121`, `:250` |
| `DELETE <deleteEndpoint with __name__>` | `fetch` | the same | `:167-187` |
| `GET <previewEndpoint>` (image) | `<img src>` | none | `src/attributes/upload.ts:116` |
| `GET <previewEndpoint>` (`.svg`) | `fetch` | none | `upload.ts:98-114` |

The identifier is the size and the name of the file, cleaned (Resumable): the same file sent twice has the same
identifier.

## Answers read

| Answer | Effect | Ref |
|---|---|---|
| chunk test `200` / `201` | chunk skipped; any other answer: the chunk is sent | `resumablejs/resumable.js:608-617` |
| chunk `200` / `201` | next chunk; the last one fires `fileSuccess` | `resumablejs/resumable.js:829-831` |
| last chunk, JSON with `finalFilename` | `@bltmp/<finalFilename>` joins `files` | `abstract-upload.ts:262-277` |
| last chunk, unreadable or without `finalFilename` | `response-error` toast | `:278-281` |
| chunk, any other status | error at once (`maxChunkRetries: 0`): `upload-error` toast | `:119-120`, `resumable.js:832-834`, `abstract-upload.ts:284-287` |
| delete not ok | `logger.warn` | `:177-179` |
| delete rejected (network) | `logger.error` | `:181-183` |
| SVG not ok | nothing, icon kept | `upload.ts:101`, `:113-114` |

## Server: `blackcube/resumable`

| Handler | Request | Answer |
|---|---|---|
| `ResumableUploadHandler` | `GET` chunk test | `200` present, `204` absent, `400` missing parameter |
| | `POST` chunk | JSON `{"complete": bool, "finalFilename": string\|null}` |
| `ResumablePreviewHandler` | `GET ?name=…` (`&original=1`) | thumbnail, image, SVG or type icon; `404`, `400` |
| `ResumableDeleteHandler` | `DELETE ?name=…` | `204`; `403` outside `@bltmp`; `400` |

The final file keeps the name sent: the same name gives the same `@bltmp` path. `@blackcube/nodejs-resumablejs` gives
the same answers (`handleTestChunk`, `handleUploadChunk`, `deleteTmpFile`).

Cross origin: the chunks and the deletions carry headers, so they are preflighted; the server answers the `OPTIONS`
and the `Access-Control-Allow-*` headers (`test/server-php/router.php` does it for the tests).
