import { CustomAttribute, CustomElement } from 'aurelia';
import { Channels, UiLevel, UploadAction, type IToaster, type IUpload } from '@blackcube/aurelia-kit';
import { afterEach, describe, expect, inject, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { AbstractUpload, type IUploadFile } from '../src/index';
import { mount, record, settle, type IMounted } from './bench';

/**
 * `blak-upload`, IN A BROWSER — the markup of the contract (README) enhanced by Aurelia, the real Resumable.js sending
 * its chunks to the real server side, blackcube/resumable under PHP: the file picked or dropped sent in chunks, its
 * temporary path in the value, the list rendered from the preview template, the deletions on the server, the error
 * toasts, the resets; and `AbstractUpload` for a SPA.
 */

const SERVER = inject('server');

/** The CSRF token the server of the tests accepts (test/server-php/router.php). */
const CSRF_TOKEN = 'bench-csrf-token';

/** The chunk size of the tests: the files of the tests are sent in several chunks. */
const CHUNK_SIZE = 4096;

let mounted: IMounted | null = null;

afterEach(() => {
    let stopped = Promise.resolve();
    if (mounted !== null) {
        mounted.platform.window.performance.clearResourceTimings();
        stopped = mounted.stop();
        mounted = null;
    }
    return stopped;
});

/** A PNG of noise, distinct by its name: several chunks of CHUNK_SIZE. */
function png(name: string): Promise<File> {
    const side = 64;
    const canvas = new OffscreenCanvas(side, side);
    const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    const pixels = context.createImageData(side, side);
    let seed = name.length * 7919;
    for (let index = 0; index < pixels.data.length; index = index + 1) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        pixels.data[index] = seed % 256;
    }
    context.putImageData(pixels, 0, 0);

    return canvas.convertToBlob({ type: 'image/png' }).then((blob) => {
        return new File([blob], name, { type: 'image/png' });
    });
}

/** A file of another type than the accepted ones. */
function text(name: string): File {
    return new File(['Not an image'], name, { type: 'text/plain' });
}

/** The options of the attribute as PHP writes them; an option given '' is left out. */
function options(overrides: Record<string, string> = {}): string {
    const given: Record<string, string> = {
        'endpoint': `${SERVER}/upload`,
        'preview-endpoint': `${SERVER}/upload/preview?name=__name__`,
        'delete-endpoint': `${SERVER}/upload/delete?name=__name__`,
        'chunk-size.bind': String(CHUNK_SIZE),
        'accept': 'png,svg',
        'type-error': '{name} refused, {types} only',
        'upload-error': '{name} not uploaded',
        'response-error': '{name} unreadable',
        'max-files-error': '{name} refused, {max} files at most',
        'error-title': 'Upload',
        ...overrides,
    };
    return Object.keys(given).filter((key) => given[key] !== '').map((key) => `${key}: ${given[key]}`).join('; ');
}

/** The widget rendered by PHP (Bleet::upload()) in a form carrying its CSRF token. */
function widget(overrides: Record<string, string> = {}, value: string = '', csrfToken: string = CSRF_TOKEN, disabled: boolean = false): string {
    return '<form data-test="form">'
        + '<input type="hidden" name="_csrf" value="' + csrfToken + '">'
        + '<div blak-upload="' + options(overrides) + '"' + (disabled === true ? ' data-disabled' : '') + ' data-test="upload">'
        + '<div data-upload="dropzone" data-upload-show="drag-over" data-upload-hide="drag-out" data-test="dropzone">'
        + '<button type="button" data-upload="browse" data-test="browse">Browse</button>'
        + '</div>'
        + '<div data-upload="list" data-test="list"></div>'
        + '<input type="hidden" data-upload="value" name="files" value="' + value + '" data-test="value">'
        + '<template data-upload="preview-template">'
        + '<div data-test="item">'
        + '<a data-upload="preview-link" href="#" target="_blank">'
        + '<img data-upload="preview-image" hidden>'
        + '<svg data-upload="preview-icon"></svg>'
        + '</a>'
        + '<div data-upload="preview-name" data-test="name"></div>'
        + '<button type="button" data-upload="preview-remove" data-test="remove">Remove</button>'
        + '</div>'
        + '</template>'
        + '</div>'
        + '</form>';
}

/** A drag event over the drop zone carrying these files, as the browser dispatches it. */
function drag(page: IMounted, type: string, files: File[]): void {
    const transfer = new DataTransfer();
    files.forEach((file) => {
        transfer.items.add(file);
    });
    page.query('[data-test=dropzone]').dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }));
}

/** Files dragged in and dropped on the drop zone. */
function drop(page: IMounted, files: File[]): void {
    drag(page, 'dragenter', files);
    drag(page, 'drop', files);
}

/** The value of the widget, once it is the one expected: the upload is done. */
function valueBecomes(page: IMounted, expected: string): Promise<void> {
    return vi.waitFor(() => {
        expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe(expected);
    }, { timeout: 5000 });
}

/** The names the list shows. */
function namesOf(page: IMounted): string[] {
    const names: string[] = [];
    page.host.querySelectorAll('[data-test=name]').forEach((element) => {
        names.push(element.textContent ?? '');
    });
    return names;
}

/** The URL of a file on the preview endpoint. */
function previewOf(path: string): string {
    return `${SERVER}/upload/preview?name=${encodeURIComponent(path)}`;
}

/** The status of a file on the server: 200 stored, 404 absent. */
function storedStatus(path: string): Promise<number> {
    return fetch(`${previewOf(path)}&original=1`).then((response) => response.status);
}

/** The status of a file on the server, once it is the one expected. */
function storedBecomes(path: string, expected: number): Promise<void> {
    return vi.waitFor(() => {
        return storedStatus(path).then((status) => {
            expect(status).toBe(expected);
        });
    }, { timeout: 5000 });
}

/** The chunk requests of Resumable.js for a file, as the browser timed them (its tests of the chunks, in GET). */
function chunkRequestsOf(page: IMounted, name: string): URL[] {
    const requests: URL[] = [];
    page.platform.window.performance.getEntriesByType('resource').forEach((entry) => {
        const url = new URL(entry.name);
        if (url.pathname === '/upload' && url.searchParams.get('resumableFilename') === name) {
            requests.push(url);
        }
    });
    return requests;
}

/**
 * The view-model of the attribute. Its bindable `accept`, an option of the contract, hides the `accept(visitor)` hook
 * of the view-models Aurelia types: hence the conversion.
 */
function uploadOf(page: IMounted): AbstractUpload | undefined {
    return CustomAttribute.for(page.query('[data-test=upload]'), 'blak-upload')?.viewModel as unknown as AbstractUpload | undefined;
}

/** The toasts published from now on. */
function toasts(page: IMounted): IToaster[] {
    return record<IToaster>(page.ea, Channels.Toaster);
}

describe('blak-upload', () => {
    it('a file picked is sent in chunks to blackcube/resumable: the value is its temporary path, the list shows it with its preview', () => {
        return Promise.all([mount(widget()), png('picked.png')]).then(([page, file]) => {
            mounted = page;
            const value = page.query<HTMLInputElement>('[data-test=value]');
            let changes = 0;
            page.query('[data-test=form]').addEventListener('change', (event: Event) => {
                if (event.target === value) {
                    changes = changes + 1;
                }
            });

            return userEvent.upload(page.query('[data-test=browse] input[type=file]'), file).then(() => {
                return valueBecomes(page, '@bltmp/picked.png');
            }).then(() => {
                expect(changes).toBeGreaterThan(0);
                expect(namesOf(page)).toEqual(['picked.png']);
                expect(page.query<HTMLAnchorElement>('[data-upload=preview-link]').href).toBe(`${previewOf('@bltmp/picked.png')}&original=1`);
                const requests = chunkRequestsOf(page, 'picked.png');
                expect(requests.length).toBeGreaterThan(1);
                expect(requests[0].searchParams.get('resumableChunkSize')).toBe(String(CHUNK_SIZE));
                expect(Number(requests[0].searchParams.get('resumableTotalChunks'))).toBe(Math.floor(file.size / CHUNK_SIZE));

                return vi.waitFor(() => {
                    expect(page.query<HTMLImageElement>('[data-upload=preview-image]').hidden).toBe(false);
                }, { timeout: 5000 });
            }).then(() => {
                expect(page.query<HTMLImageElement>('[data-upload=preview-image]').src).toBe(previewOf('@bltmp/picked.png'));
                expect(page.query('[data-upload=preview-icon]').hasAttribute('hidden')).toBe(true);

                return Promise.all([
                    fetch(`${previewOf('@bltmp/picked.png')}&original=1`).then((response) => response.arrayBuffer()),
                    file.arrayBuffer(),
                ]);
            }).then(([stored, sent]) => {
                expect(new Uint8Array(stored)).toEqual(new Uint8Array(sent));
            });
        });
    });

    it('a file dropped is sent; the drop zone takes its show classes while a file is dragged over it, its hide classes after', () => {
        return Promise.all([mount(widget()), png('dropped.png')]).then(([page, file]) => {
            mounted = page;
            const dropzone = page.query('[data-test=dropzone]');

            drag(page, 'dragenter', [file]);
            expect(dropzone.classList.contains('drag-over')).toBe(true);
            expect(dropzone.classList.contains('drag-out')).toBe(false);

            drag(page, 'dragleave', [file]);
            expect(dropzone.classList.contains('drag-over')).toBe(false);
            expect(dropzone.classList.contains('drag-out')).toBe(true);

            drop(page, [file]);
            expect(dropzone.classList.contains('drag-over')).toBe(false);

            return valueBecomes(page, '@bltmp/dropped.png').then(() => {
                expect(namesOf(page)).toEqual(['dropped.png']);
            });
        });
    });

    it('single mode: a new file replaces the current one, whose temporary file is deleted on the server', () => {
        return Promise.all([mount(widget()), png('first.png'), png('second-file.png')]).then(([page, first, second]) => {
            mounted = page;

            drop(page, [first]);
            return valueBecomes(page, '@bltmp/first.png').then(() => {
                drop(page, [second]);
                return valueBecomes(page, '@bltmp/second-file.png');
            }).then(() => {
                expect(namesOf(page)).toEqual(['second-file.png']);
                return storedBecomes('@bltmp/first.png', 404);
            }).then(() => {
                return storedStatus('@bltmp/second-file.png');
            }).then((status) => {
                expect(status).toBe(200);
            });
        });
    });

    it('multiple: the files add up, and the same file dropped again is sent again', () => {
        return Promise.all([mount(widget({ 'multiple.bind': 'true' })), png('one.png'), png('two-files.png')]).then(([page, one, two]) => {
            mounted = page;

            drop(page, [one]);
            return valueBecomes(page, '@bltmp/one.png').then(() => {
                drop(page, [two]);
                return valueBecomes(page, '@bltmp/one.png, @bltmp/two-files.png');
            }).then(() => {
                drop(page, [one]);
                return valueBecomes(page, '@bltmp/one.png, @bltmp/two-files.png, @bltmp/one.png');
            }).then(() => {
                expect(namesOf(page)).toEqual(['one.png', 'two-files.png', 'one.png']);
            });
        });
    });

    it('multiple with max-files: a file beyond the limit is refused, with the max-files-error toast, and not sent', () => {
        return Promise.all([mount(widget({ 'multiple.bind': 'true', 'max-files': '2' })), png('limit-a.png'), png('limit-bb.png'), png('limit-ccc.png')]).then(([page, first, second, third]) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [first]);
            return valueBecomes(page, '@bltmp/limit-a.png').then(() => {
                drop(page, [second]);
                return valueBecomes(page, '@bltmp/limit-a.png, @bltmp/limit-bb.png');
            }).then(() => {
                drop(page, [third]);
                return vi.waitFor(() => {
                    expect(published.length).toBe(1);
                });
            }).then(() => {
                expect(published[0].toast.level).toBe(UiLevel.Danger);
                expect(published[0].toast.content).toBe('limit-ccc.png refused, 2 files at most');
                return settle(300);
            }).then(() => {
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('@bltmp/limit-a.png, @bltmp/limit-bb.png');
                expect(chunkRequestsOf(page, 'limit-ccc.png')).toEqual([]);
                return storedStatus('@bltmp/limit-ccc.png');
            }).then((status) => {
                expect(status).toBe(404);
            });
        });
    });

    it('multiple with max-files: of the files dropped at once, those beyond the room left are refused, the others sent', () => {
        return Promise.all([
            mount(widget({ 'multiple.bind': 'true', 'max-files': '3' })),
            png('room-a.png'),
            png('room-bb.png'),
            png('room-ccc.png'),
            png('room-dddd.png'),
        ]).then(([page, first, second, third, fourth]) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [first]);
            return valueBecomes(page, '@bltmp/room-a.png').then(() => {
                drop(page, [second, third, fourth]);
                return vi.waitFor(() => {
                    expect(page.query<HTMLInputElement>('[data-test=value]').value.split(', ').sort()).toEqual(['@bltmp/room-a.png', '@bltmp/room-bb.png', '@bltmp/room-ccc.png']);
                }, { timeout: 5000 });
            }).then(() => {
                return settle(300);
            }).then(() => {
                expect(published.map((message) => message.toast.content)).toEqual(['room-dddd.png refused, 3 files at most']);
                expect(chunkRequestsOf(page, 'room-dddd.png')).toEqual([]);
            });
        });
    });

    it('multiple without max-files: the files dropped at once are all sent', () => {
        return Promise.all([
            mount(widget({ 'multiple.bind': 'true' })),
            png('free-a.png'),
            png('free-bb.png'),
            png('free-ccc.png'),
        ]).then(([page, first, second, third]) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [first, second, third]);
            return vi.waitFor(() => {
                expect(page.query<HTMLInputElement>('[data-test=value]').value.split(', ').sort()).toEqual(['@bltmp/free-a.png', '@bltmp/free-bb.png', '@bltmp/free-ccc.png']);
            }, { timeout: 5000 }).then(() => {
                expect(published).toEqual([]);
            });
        });
    });

    it('single mode with max-files: a new file still replaces the current one', () => {
        return Promise.all([mount(widget({ 'max-files': '1' })), png('only-a.png'), png('only-bb.png')]).then(([page, first, second]) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [first]);
            return valueBecomes(page, '@bltmp/only-a.png').then(() => {
                drop(page, [second]);
                return valueBecomes(page, '@bltmp/only-bb.png');
            }).then(() => {
                expect(published).toEqual([]);
            });
        });
    });

    it('max-files and chunk-size written as text by PHP are numbers for the attribute', () => {
        return mount(widget({ 'chunk-size.bind': '', 'chunk-size': String(CHUNK_SIZE), 'max-files': '2' })).then((page) => {
            mounted = page;
            const upload = uploadOf(page);

            expect(upload?.maxFiles).toBe(2);
            expect(upload?.chunkSize).toBe(CHUNK_SIZE);
        });
    });

    it('remove: the file leaves the list and the value, its temporary file is deleted on the server', () => {
        return Promise.all([mount(widget()), png('removed.png')]).then(([page, file]) => {
            mounted = page;

            drop(page, [file]);
            return valueBecomes(page, '@bltmp/removed.png').then(() => {
                return userEvent.click(page.query('[data-test=remove]'));
            }).then(() => {
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('');
                expect(namesOf(page)).toEqual([]);
                return storedBecomes('@bltmp/removed.png', 404);
            });
        });
    });

    it('the files of the value rendered by PHP are listed, each named after its last segment, its preview link set', () => {
        return mount(widget({}, '@blfs/documents/stored.png, @bltmp/kept.png')).then((page) => {
            mounted = page;

            expect(namesOf(page)).toEqual(['stored.png', 'kept.png']);
            expect(page.query<HTMLAnchorElement>('[data-upload=preview-link]').href).toBe(`${previewOf('@blfs/documents/stored.png')}&original=1`);
        });
    });

    it('a file of a type refused gives the type-error toast, with its name and the types accepted', () => {
        return mount(widget()).then((page) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [text('notes.txt')]);

            return vi.waitFor(() => {
                expect(published.length).toBe(1);
            }).then(() => {
                expect(published[0].toast.level).toBe(UiLevel.Danger);
                expect(published[0].toast.title).toBe('Upload');
                expect(published[0].toast.content).toBe('notes.txt refused, PNG, SVG only');
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('');
            });
        });
    });

    it('without its text, an error gives no toast', () => {
        return mount(widget({ 'type-error': '' })).then((page) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [text('silent.txt')]);

            return settle(300).then(() => {
                expect(published).toEqual([]);
            });
        });
    });

    it('a server that refuses the chunks gives the upload-error toast', () => {
        return Promise.all([mount(widget({ endpoint: `${SERVER}/nowhere` })), png('failed.png')]).then(([page, file]) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [file]);

            return vi.waitFor(() => {
                expect(published.length).toBe(1);
            }, { timeout: 5000 }).then(() => {
                expect(published[0].toast.content).toBe('failed.png not uploaded');
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('');
            });
        });
    });

    it('an answer Resumable.js cannot read gives the response-error toast', () => {
        return Promise.all([mount(widget({ endpoint: `${SERVER}/unreadable` })), png('unreadable.png')]).then(([page, file]) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [file]);

            return vi.waitFor(() => {
                expect(published.length).toBe(1);
            }, { timeout: 5000 }).then(() => {
                expect(published[0].toast.content).toBe('unreadable.png unreadable');
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('');
            });
        });
    });

    it('the CSRF token of the form goes with each chunk: a token the server refuses fails the upload', () => {
        return Promise.all([mount(widget({}, '', 'expired-token')), png('refused.png')]).then(([page, file]) => {
            mounted = page;
            const published = toasts(page);

            drop(page, [file]);

            return vi.waitFor(() => {
                expect(published.length).toBe(1);
            }, { timeout: 5000 }).then(() => {
                expect(published[0].toast.content).toBe('refused.png not uploaded');
                return storedStatus('@bltmp/refused.png');
            }).then((status) => {
                expect(status).toBe(404);
            });
        });
    });

    it('an element with data-disabled is only shown: nothing is listed, nothing can be picked', () => {
        return mount(widget({}, '@bltmp/shown.png', CSRF_TOKEN, true)).then((page) => {
            mounted = page;

            expect(namesOf(page)).toEqual([]);
            expect(page.host.querySelector('input[type=file]')).toBe(null);
        });
    });

    it('UploadAction.Reset on Channels.Upload, for its id or without id, empties the list and the value; the temporary file stays', () => {
        return Promise.all([mount(widget({ id: 'document-file' })), png('reset.png')]).then(([page, file]) => {
            mounted = page;

            drop(page, [file]);
            return valueBecomes(page, '@bltmp/reset.png').then(() => {
                page.ea.publish(Channels.Upload, <IUpload>{ action: UploadAction.Reset, id: 'other-file' });
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('@bltmp/reset.png');

                page.ea.publish(Channels.Upload, <IUpload>{ action: UploadAction.Reset, id: 'document-file' });
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('');
                expect(namesOf(page)).toEqual([]);

                drop(page, [file]);
                return valueBecomes(page, '@bltmp/reset.png');
            }).then(() => {
                page.ea.publish(Channels.Upload, <IUpload>{ action: UploadAction.Reset });
                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('');

                return settle(300);
            }).then(() => {
                return storedStatus('@bltmp/reset.png');
            }).then((status) => {
                expect(status).toBe(200);
            });
        });
    });

    it('the reset of the enclosing form empties the list and the value; the temporary file stays', () => {
        return Promise.all([mount(widget()), png('form-reset.png')]).then(([page, file]) => {
            mounted = page;

            drop(page, [file]);
            return valueBecomes(page, '@bltmp/form-reset.png').then(() => {
                page.query<HTMLFormElement>('[data-test=form]').reset();

                expect(page.query<HTMLInputElement>('[data-test=value]').value).toBe('');
                expect(namesOf(page)).toEqual([]);
                return settle(300);
            }).then(() => {
                return storedStatus('@bltmp/form-reset.png');
            }).then((status) => {
                expect(status).toBe(200);
            });
        });
    });

    it('an SVG file is shown inline, its size left to the markup', () => {
        const vector = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><rect width="40" height="20"/></svg>'], 'vector.svg', { type: 'image/svg+xml' });

        return mount(widget()).then((page) => {
            mounted = page;

            drop(page, [vector]);
            return valueBecomes(page, '@bltmp/vector.svg').then(() => {
                return vi.waitFor(() => {
                    expect(page.host.querySelector('[data-test=item] svg:not([data-upload])') !== null).toBe(true);
                }, { timeout: 5000 });
            }).then(() => {
                const inline = page.query('[data-test=item] svg:not([data-upload])');
                expect(inline.getAttribute('viewBox')).toBe('0 0 40 20');
                expect(inline.hasAttribute('width')).toBe(false);
                expect(inline.hasAttribute('height')).toBe(false);
                expect(page.query('[data-upload=preview-icon]').hasAttribute('hidden')).toBe(true);
            });
        });
    });

    it('once detached, a file dropped is not sent and the resets are ignored: its files stay', () => {
        return Promise.all([mount(widget({}, '@bltmp/detached-kept.png')), png('detached.png')]).then(([page, file]) => {
            const upload = uploadOf(page);
            const dropzone = page.query('[data-test=dropzone]');
            const form = page.query<HTMLFormElement>('[data-test=form]');
            const value = page.query<HTMLInputElement>('[data-test=value]');
            const performance = page.platform.window.performance;
            let changes = 0;
            value.addEventListener('change', () => {
                changes = changes + 1;
            });

            return page.stop().then(() => {
                const transfer = new DataTransfer();
                transfer.items.add(file);
                dropzone.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
                page.ea.publish(Channels.Upload, <IUpload>{ action: UploadAction.Reset });
                form.reset();

                return settle(300);
            }).then(() => {
                const sent = performance.getEntriesByType('resource').filter((entry) => entry.name.includes('resumableFilename=detached.png'));
                expect(sent).toEqual([]);
                expect(changes).toBe(0);
                expect(upload?.files).toEqual([{ path: '@bltmp/detached-kept.png', originalName: 'detached-kept.png' }]);
            });
        });
    });
});

/** The element of a SPA: the behavior of AbstractUpload with its own template. */
const AppUploadElement = CustomElement.define({
    name: 'app-upload',
    template: '<div ref="dropzone" data-upload-show="drag-over" data-upload-hide="drag-out" data-test="dropzone">'
        + '<button type="button" ref="browseButton">Browse</button>'
        + '</div>'
        + '<div repeat.for="file of files" data-test="item">'
        + '<span data-test="name">${file.originalName}</span>'
        + '<button type="button" click.trigger="onClickRemove($event, file)" data-test="remove">Remove</button>'
        + '</div>',
}, class AppUpload extends AbstractUpload {});

describe('AbstractUpload (SPA)', () => {
    it('files is bound both ways with the page: a file dropped joins it, a file removed leaves it and the server', () => {
        const markup = `<app-upload files.two-way="uploaded" endpoint="${SERVER}/upload" delete-endpoint="${SERVER}/upload/delete?name=__name__" accept="png" chunk-size.bind="${CHUNK_SIZE}"></app-upload>`;
        const component: { uploaded: IUploadFile[] } = { uploaded: [] };

        return Promise.all([mount(markup, [AppUploadElement], component), png('spa.png')]).then(([page, file]) => {
            mounted = page;

            drop(page, [file]);
            return vi.waitFor(() => {
                expect(component.uploaded).toEqual([{ path: '@bltmp/spa.png', originalName: 'spa.png' }]);
            }, { timeout: 5000 }).then(() => {
                return vi.waitFor(() => {
                    expect(namesOf(page)).toEqual(['spa.png']);
                });
            }).then(() => {
                return userEvent.click(page.query('[data-test=remove]'));
            }).then(() => {
                expect(component.uploaded).toEqual([]);
                return storedBecomes('@bltmp/spa.png', 404);
            });
        });
    });
});
