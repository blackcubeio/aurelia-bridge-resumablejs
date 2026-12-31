# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [2.0.1] - 2026-12-31

- `package.json` declares its keywords: `aurelia`, `aurelia2`, `upload`, `resumable`, `chunks`, `resumablejs`.
- The peer dependencies `@blackcube/aurelia-api` and `@blackcube/aurelia-kit` are required in `^2.0`.
- The documentation names the Node server package, `@blackcube/resumablejs`.

## [2.0.0] - 2026-12-22

- The peer dependencies `@blackcube/aurelia-api` and `@blackcube/aurelia-kit` are `^2.0.0`.

## [1.0.2] - 2026-12-19

### Fixed

- The documentation names the Node server side by its npm name, `@blackcube/resumablejs`.

## [1.0.1] - 2026-12-19

### Fixed

- The server side in Node is `@blackcube/resumablejs`.
- Related packages: the server-side counterparts only.

## [1.0.0] - 2026-12-18

Initial release, published as `@blackcube/aurelia-bridge-resumablejs`.

- `AbstractUpload`, the behavior without markup: Resumable.js sends each file in chunks to `blackcube/resumable` (or
  `@blackcube/resumablejs`) with the headers of `@blackcube/aurelia-api` and the CSRF token of the form; the
  file uploaded joins `files` as `@bltmp/<name>`; a removal or a replacement deletes the temporary file on the server;
  `UploadAction.Reset` on `Channels.Upload` and the reset of the form empty the field; the errors are danger toasts of
  `@blackcube/aurelia-kit`, with the texts given.
- The `blak-upload` attribute, registered by `ResumableConfiguration`: `AbstractUpload` on the markup of the PHP
  `Upload` widget (`blackcube/bleet`), the list rendered from its template, the value written to its hidden input.
- `max-files`: the most files of a multiple field, no limit by default; a file beyond is refused before anything is
  sent, with the `max-files-error` toast (`{name}`, `{max}`). `max-files` and `chunk-size` written as text are read as
  numbers.
- The attribute was `bleet-upload` in the release candidates; its class is `BlakUploadCustomAttribute`.
- Documentation: `docs/` for developers, `llm-doc/` for LLMs, shipped in the package.
- Tested in Chromium (Vitest, Playwright): the markup of the contract, the real Resumable.js, real files, a PHP server
  running `blackcube/resumable`, no mock.
- Peer dependencies: `@blackcube/aurelia-api` `^1.0.0`, `@blackcube/aurelia-kit` `^1.0.0`, `aurelia` `^2.0.0-rc.2`,
  `resumablejs` `^1.1.0`.
