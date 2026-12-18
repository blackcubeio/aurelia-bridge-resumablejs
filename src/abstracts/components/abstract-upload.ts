import { bindable, BindingMode, IDisposable, IEventAggregator, ILogger, INode, IPlatform, resolve } from 'aurelia';
import Resumable from 'resumablejs';
import { IApiService } from '@blackcube/aurelia-api';
import { Channels, IToaster, IUpload, setState, ToasterAction, UiLevel, UiToastIcon, UploadAction } from '@blackcube/aurelia-kit';

/**
 * A file of the upload: its path (@bltmp/<name> once uploaded, the stored path otherwise) and the name it had.
 */
export interface IUploadFile {
    path: string;
    originalName: string;
}

/** The prefix of the temporary files: only those are deleted on the server. */
enum UploadPath {
    TempPrefix = '@bltmp/',
}

/**
 * The fundamentals of a Resumable.js upload, without markup — the server side is blackcube/resumable (PHP) or
 * @blackcube/nestjs-resumablejs. The element or the attribute that extends it gives the drop zone and the browse button
 * (dropzone, browseButton) and renders files; the drop zone takes the data-upload-show classes while a file is dragged over it,
 * its data-upload-hide classes otherwise. A file uploaded joins files (or replaces it, without multiple: the temporary
 * file it replaces is deleted on the server); a file removed (onClickRemove) leaves it, and the server while it is
 * temporary. With multiple, maxFiles (0: no limit) is the most files it holds: a file beyond is refused before
 * anything is sent. UploadAction.Reset on Channels.Upload (for its id, or without id) and the reset of the enclosing
 * form empty it, without deleting anything on the server. The errors are danger toasts, with the texts given ({name},
 * {types}, {max} replaced); none without text. maxFiles and chunkSize written as text (by PHP) are read as numbers.
 */
export abstract class AbstractUpload {
    @bindable endpoint: string = '';
    @bindable() id: string = '';
    @bindable() previewEndpoint: string = '';
    @bindable() deleteEndpoint: string = '';
    @bindable() accept: string = '';
    @bindable() multiple: boolean = false;
    @bindable({ set: readNumber }) maxFiles: number = 0;
    @bindable({ set: readNumber }) chunkSize: number = 512 * 1024;
    @bindable() typeError: string = '';
    @bindable() responseError: string = '';
    @bindable() uploadError: string = '';
    @bindable() maxFilesError: string = '';
    @bindable() errorTitle: string = '';
    @bindable({ mode: BindingMode.twoWay }) files: IUploadFile[] = [];

    protected dropzone: HTMLElement | null = null;
    protected browseButton: HTMLElement | null = null;

    private resumable: Resumable | null = null;
    private parentForm: HTMLFormElement | null = null;
    private disposable?: IDisposable;
    private headers: Record<string, string> = {};

    public constructor(
        private readonly logger: ILogger = resolve(ILogger).scopeTo('upload'),
        protected readonly element: HTMLElement = resolve(INode) as HTMLElement,
        private readonly ea: IEventAggregator = resolve(IEventAggregator),
        protected readonly p: IPlatform = resolve(IPlatform),
        private readonly apiService: IApiService = resolve(IApiService),
    ) {}

    public attached(): void {
        if (!this.endpoint || !this.dropzone) {
            this.logger.warn('Missing endpoint or dropzone');
        } else {
            this.parentForm = this.element.closest('form');
            this.initResumable();
            this.disposable = this.ea.subscribe(Channels.Upload, this.onUploadEvent);
            this.parentForm?.addEventListener('reset', this.onFormReset);
        }
    }

    public detaching(): void {
        this.disposable?.dispose();
        this.parentForm?.removeEventListener('reset', this.onFormReset);
        if (this.resumable && this.dropzone) {
            this.resumable.unAssignDrop(this.dropzone);
            this.dropzone.removeEventListener('dragover', this.onDragEnter);
            this.dropzone.removeEventListener('dragenter', this.onDragEnter);
            this.dropzone.removeEventListener('dragleave', this.onDragLeave);
            this.dropzone.removeEventListener('drop', this.onDragLeave);
        }
    }

    /**
     * The remove button of a file: click.trigger="onClickRemove($event, file)".
     */
    public onClickRemove(event: Event, file: IUploadFile): Promise<void> {
        event.stopPropagation();
        event.preventDefault();

        this.files = this.files.filter((candidate) => {
            return candidate.path !== file.path;
        });

        return this.deleteOnServer(file.path);
    }

    /**
     * The headers of a request (chunk, delete): those of @blackcube/aurelia-api — its CSRF meta and the codecs of the
     * application (Authorization…) — and the CSRF of the _csrf input of the form, read at each request: a token
     * renewed by the page is the one sent.
     */
    private encodeHeaders(): Promise<Record<string, string>> {
        return this.apiService.encodeHeaders().then((headers) => {
            const csrfInput = this.parentForm?.querySelector('input[name=_csrf]') as HTMLInputElement | null;
            return csrfInput ? { ...headers, 'X-CSRF-Token': csrfInput.value } : headers;
        });
    }

    /**
     * The type error callback receives the raw File (name), the other callbacks a ResumableFile (fileName).
     */
    private initResumable(): void {
        const resumableConfig: Resumable.ConfigurationHash = {
            target: this.endpoint,
            chunkSize: this.chunkSize,
            simultaneousUploads: 3,
            permanentErrors: [400, 404, 415, 422, 500, 501],
            maxChunkRetries: 0
        };

        if (this.accept) {
            const fileTypes = this.accept.split(/\s*,\s*/).filter((type) => {
                return type.trim() !== '';
            });
            resumableConfig.fileType = fileTypes;
            resumableConfig.fileTypeErrorCallback = (file: Resumable.ResumableFile | File) => {
                const name = 'fileName' in file ? file.fileName : file.name;
                this.showErrorToast(this.typeError, name, fileTypes.map((type) => {
                    return type.toUpperCase();
                }).join(', '));
            };
        }

        resumableConfig.headers = () => {
            return this.headers;
        };

        this.resumable = new Resumable(resumableConfig);

        if (!this.resumable.support) {
            this.logger.warn('Resumable.js not supported');
        } else {
            if (this.browseButton) {
                this.resumable.assignBrowse(this.browseButton, false);
            }

            if (this.dropzone) {
                this.resumable.assignDrop(this.dropzone);
                this.dropzone.addEventListener('dragover', this.onDragEnter);
                this.dropzone.addEventListener('dragenter', this.onDragEnter);
                this.dropzone.addEventListener('dragleave', this.onDragLeave);
                this.dropzone.addEventListener('drop', this.onDragLeave);
            }

            this.resumable.on('fileAdded', this.onFileAdded);
            this.resumable.on('fileSuccess', this.onFileSuccess);
            this.resumable.on('fileError', this.onFileError);
        }
    }

    /**
     * Only a file still in @bltmp is deleted, by the delete endpoint (__name__ replaced by its path): what is stored
     * elsewhere is not the upload's business.
     */
    private deleteOnServer(path: string): Promise<void> {
        let deletion = Promise.resolve();

        if (path.startsWith(UploadPath.TempPrefix) && this.deleteEndpoint) {
            const deleteUrl = this.deleteEndpoint.replace('__name__', encodeURIComponent(path));
            deletion = this.encodeHeaders()
                .then((headers) => {
                    return this.p.window.fetch(deleteUrl, { method: 'DELETE', headers });
                })
                .then((response) => {
                    if (response.ok === false) {
                        this.logger.warn('Delete refused', response.status);
                    }
                })
                .catch((error: unknown) => {
                    this.logger.error('Delete failed', error);
                });
        }

        return deletion;
    }

    /**
     * With multiple and maxFiles, the files of Resumable beyond the room left are refused, before anything is sent:
     * Resumable adds every file of a drop before it announces the first one, and the first one sent sends them all.
     */
    private refuseBeyondLimit(): void {
        if (this.resumable !== null && this.multiple === true && this.maxFiles > 0) {
            const room = Math.max(this.maxFiles - this.files.length, 0);
            this.resumable.files.slice(room).forEach((refused) => {
                this.logger.warn('Too many files', refused.fileName);
                this.resumable?.removeFile(refused);
                this.showErrorToast(this.maxFilesError, refused.fileName, '', String(this.maxFiles));
            });
        }
    }

    /**
     * Danger toast with a text given ({name}, {types}, {max} replaced); none without text.
     */
    private showErrorToast(text: string, name: string = '', types: string = '', max: string = ''): void {
        if (text !== '') {
            this.ea.publish(Channels.Toaster, <IToaster>{
                action: ToasterAction.Add,
                toast: {
                    id: `upload-error-${Date.now()}`,
                    duration: 5000,
                    level: UiLevel.Danger,
                    icon: UiToastIcon.Danger,
                    title: this.errorTitle,
                    content: text.replace('{name}', name).replace('{types}', types).replace('{max}', max)
                }
            });
        }
    }

    private onDragEnter = (evt: DragEvent): void => {
        evt.preventDefault();
        const dt = evt.dataTransfer;
        if (dt && dt.types.indexOf('Files') >= 0) {
            evt.stopPropagation();
            dt.dropEffect = 'copy';
            if (this.dropzone) {
                setState(this.dropzone, 'upload', 'show');
            }
        }
    };

    private onDragLeave = (): void => {
        if (this.dropzone) {
            setState(this.dropzone, 'upload', 'hide');
        }
    };

    /**
     * A file added leaves once the headers are encoded: Resumable reads them again at each chunk. The files beyond
     * maxFiles are refused first: out of Resumable, they do not leave.
     */
    private onFileAdded = (file: Resumable.ResumableFile): Promise<void> => {
        this.logger.debug('onFileAdded', file.fileName);
        this.refuseBeyondLimit();
        return this.encodeHeaders().then((headers) => {
            this.headers = headers;
            this.resumable?.upload();
        });
    };

    /**
     * Once uploaded, the file leaves Resumable: the same file dropped again is uploaded again instead of being skipped
     * silently.
     */
    private onFileSuccess = (file: Resumable.ResumableFile, serverMessage: string): void => {
        this.logger.debug('onFileSuccess', file.fileName, serverMessage);
        this.resumable?.removeFile(file);

        try {
            const response = JSON.parse(serverMessage);
            if (!response.finalFilename) {
                throw new Error('Missing finalFilename in response');
            }

            const uploaded: IUploadFile = { path: `${UploadPath.TempPrefix}${response.finalFilename}`, originalName: file.fileName };

            if (this.multiple) {
                this.files = [...this.files, uploaded];
            } else {
                this.files.forEach((previous) => {
                    void this.deleteOnServer(previous.path);
                });
                this.files = [uploaded];
            }
        } catch (e: unknown) {
            this.logger.error('Failed to parse server response', e);
            this.showErrorToast(this.responseError, file.fileName);
        }
    };

    private onFileError = (file: Resumable.ResumableFile, message: string): void => {
        this.logger.error('onFileError', file.fileName, message);
        this.showErrorToast(this.uploadError, file.fileName);
    };

    private onUploadEvent = (data: IUpload): void => {
        if (data.action === UploadAction.Reset && (data.id === undefined || data.id === this.id)) {
            this.files = [];
        }
    };

    /**
     * Empties the list; the temporary files stay on the server (a posted form has used them).
     */
    private onFormReset = (): void => {
        this.files = [];
    };
}

/**
 * A number option as the markup gives it: PHP writes `max-files: 3`, a text.
 */
function readNumber(value: unknown): number {
    return Number(value);
}
