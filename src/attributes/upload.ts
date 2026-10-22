import {customAttribute, bindable, IDisposable, ILogger, INode, IEventAggregator, IPlatform, resolve} from "aurelia";
import Resumable from "resumablejs";
import {IApiService} from '@blackcube/aurelia-api';
import {Channels, IToaster, IUpload, setState, ToasterAction, UiColor, UiToastIcon, UploadAction} from '@blackcube/aurelia-kit';

/**
 * File handled by the attribute
 */
interface UploadedFile {
    name: string;
    shortname: string | undefined;
    previewUrl: string;
    deleteUrl: string;
    file?: Resumable.ResumableFile | null;
}

/**
 * Resumable.js upload on the markup rendered by the PHP Upload widget (blackcube/bleet);
 * the server side is blackcube/resumable. UploadAction.Reset on Channels.Upload (for its id, or without id) and the
 * reset of the enclosing form empty it, without deleting anything on the server.
 */
@customAttribute({ name: 'bleet-upload', defaultProperty: 'endpoint' })
export class BleetUploadCustomAttribute {
    @bindable endpoint: string = '';
    @bindable() id: string = '';
    @bindable() previewEndpoint: string = '';
    @bindable() deleteEndpoint: string = '';
    @bindable() accept: string = '';
    @bindable() maxFiles: number = 1;
    @bindable() multiple: boolean = false;
    @bindable() chunkSize: number = 512 * 1024;
    @bindable() typeError: string = '';
    @bindable() responseError: string = '';
    @bindable() uploadError: string = '';
    @bindable() errorTitle: string = '';

    private resumable: Resumable | null = null;
    private dropzone: HTMLElement | null = null;
    private browseButton: HTMLElement | null = null;
    private fileList: HTMLElement | null = null;
    private hiddenInput: HTMLInputElement | null = null;
    private previewTemplate: HTMLTemplateElement | null = null;
    private handledFiles: UploadedFile[] = [];
    private parentForm: HTMLFormElement | null = null;
    private disposable?: IDisposable;
    private headers: Record<string, string> = {};

    public constructor(
        private readonly logger: ILogger = resolve(ILogger).scopeTo('bleet-upload'),
        private readonly element: HTMLElement = resolve(INode) as HTMLElement,
        private readonly ea: IEventAggregator = resolve(IEventAggregator),
        private readonly p: IPlatform = resolve(IPlatform),
        private readonly apiService: IApiService = resolve(IApiService),
    ) {
        this.logger.trace('constructor');
    }

    public attaching(): void {
        this.dropzone = this.element.querySelector('[data-upload=dropzone]');
        this.browseButton = this.element.querySelector('[data-upload=browse]');
        this.fileList = this.element.querySelector('[data-upload=list]');
        this.hiddenInput = this.element.querySelector('[data-upload=value]') as HTMLInputElement;
        this.previewTemplate = this.element.querySelector('[data-upload=preview-template]') as HTMLTemplateElement;
    }

    public attached(): void {
        if (!this.endpoint || !this.dropzone) {
            this.logger.warn('Missing endpoint or dropzone');
        } else if (this.element.hasAttribute('data-disabled') === false) {
            this.parentForm = this.element.closest('form');
            this.initResumable();
            this.setFiles(this.hiddenInput?.value || '');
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
            const fileTypes = this.accept.split(/\s*,\s*/).filter(v => v.trim() !== '');
            resumableConfig.fileType = fileTypes;
            resumableConfig.fileTypeErrorCallback = (file: Resumable.ResumableFile | File) => {
                const name = 'fileName' in file ? file.fileName : file.name;
                this.showErrorToast(this.typeError, name, fileTypes.map(t => t.toUpperCase()).join(', '));
            };
        }

        resumableConfig.headers = () => this.headers;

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
     * Loads the files from a value (initialisation)
     */
    private setFiles(value: string): void {
        const files = value.split(/\s*,\s*/).filter(v => v.trim() !== '');
        this.handledFiles = files.map(name => ({
            name,
            shortname: name.split(/.*[\/|\\]/).pop(),
            previewUrl: this.generatePreviewUrl(name),
            deleteUrl: this.generateDeleteUrl(name)
        }));
        this.renderFileList();
        this.updateHiddenInput();
    }

    /**
     * Replaces all the files by a single one (single mode)
     */
    private setFile(name: string, file: Resumable.ResumableFile | null = null): void {
        this.handledFiles.forEach(f => {
            if (f.file && this.resumable) {
                this.resumable.removeFile(f.file);
            }
            this.deleteFileOnServer(f.name);
        });

        this.handledFiles = [{
            name,
            shortname: name.split(/.*[\/|\\]/).pop(),
            previewUrl: this.generatePreviewUrl(name),
            deleteUrl: this.generateDeleteUrl(name),
            file
        }];
        this.renderFileList();
        this.updateHiddenInput();
    }

    /**
     * Adds a file (multiple mode)
     */
    private appendFile(name: string, file: Resumable.ResumableFile | null = null): void {
        this.handledFiles.push({
            name,
            shortname: name.split(/.*[\/|\\]/).pop(),
            previewUrl: this.generatePreviewUrl(name),
            deleteUrl: this.generateDeleteUrl(name),
            file
        });
        this.renderFileList();
        this.updateHiddenInput();
    }

    /**
     * Removes a file
     */
    private onRemove(handledFile: UploadedFile, evt: Event): void {
        evt.stopPropagation();
        evt.preventDefault();

        const index = this.handledFiles.findIndex(f => f.name === handledFile.name);
        if (index !== -1) {
            if (handledFile.file && this.resumable) {
                this.resumable.removeFile(handledFile.file);
            }

            this.deleteFileOnServer(handledFile.name);
            this.handledFiles.splice(index, 1);
            this.renderFileList();
            this.updateHiddenInput();
        }
    }

    private deleteFileOnServer(name: string): void {
        const deleteUrl = name && name.startsWith('@bltmp/') ? this.generateDeleteUrl(name) : '';
        if (deleteUrl) {
            this.encodeHeaders()
                .then((headers) => this.p.window.fetch(deleteUrl, { method: 'DELETE', headers }))
                .catch(e => this.logger.error('Delete failed', e));
        }
    }

    private generatePreviewUrl(name: string): string {
        return this.previewEndpoint ? this.previewEndpoint.replace('__name__', encodeURIComponent(name)) : '';
    }

    private generateDeleteUrl(name: string): string {
        return this.deleteEndpoint ? this.deleteEndpoint.replace('__name__', encodeURIComponent(name)) : '';
    }

    private updateHiddenInput(): void {
        if (this.hiddenInput) {
            this.hiddenInput.value = this.handledFiles.map(f => f.name).join(', ');
            this.hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    private renderFileList(): void {
        if (this.fileList && this.previewTemplate) {
            this.fileList.innerHTML = '';

            this.handledFiles.forEach(handledFile => {
                const fragment = this.previewTemplate!.content.cloneNode(true) as DocumentFragment;
                const item = fragment.firstElementChild as HTMLElement;

                const previewLink = item.querySelector('[data-upload=preview-link]') as HTMLAnchorElement;
                if (previewLink) {
                    previewLink.href = handledFile.previewUrl ? `${handledFile.previewUrl}&original=1` : '#';
                }

                const previewImage = item.querySelector('[data-upload=preview-image]') as HTMLImageElement;
                const previewIcon = item.querySelector('[data-upload=preview-icon]') as Element;

                if (handledFile.previewUrl) {
                    this.loadPreview(previewImage, previewIcon, handledFile);
                }

                const nameEl = item.querySelector('[data-upload=preview-name]') as HTMLElement;
                if (nameEl) {
                    nameEl.textContent = handledFile.shortname || '';
                }

                const removeBtn = item.querySelector('[data-upload=preview-remove]') as HTMLButtonElement;
                if (removeBtn) {
                    removeBtn.addEventListener('click', (e) => this.onRemove(handledFile, e));
                }

                this.fileList!.appendChild(fragment);
            });
        }
    }

    /**
     * Shows the preview: an inline SVG for .svg files, the image otherwise; the generic icon is hidden then.
     * Sizes come from the PHP markup (the preview link sizes its inline SVG).
     */
    private loadPreview(previewImage: HTMLImageElement, previewIcon: Element, handledFile: UploadedFile): void {
        const shortname = handledFile.shortname || '';

        if (shortname.toLowerCase().endsWith('.svg')) {
            this.p.window.fetch(handledFile.previewUrl)
                .then(response => {
                    if (!response.ok) throw new Error('Failed to load SVG');
                    return response.text();
                })
                .then(svgContent => {
                    previewIcon.setAttribute('hidden', '');
                    previewImage.insertAdjacentHTML('afterend', svgContent);
                    const svg = previewImage.parentElement?.querySelector('svg:not([data-upload])');
                    if (svg) {
                        svg.removeAttribute('width');
                        svg.removeAttribute('height');
                    }
                })
                .catch(() => {
                });
        } else {
            previewImage.src = handledFile.previewUrl;
            previewImage.alt = shortname;
            previewImage.onload = () => {
                previewImage.hidden = false;
                previewIcon.setAttribute('hidden', '');
            };
            previewImage.onerror = () => {
            };
        }
    }

    /**
     * Danger toast with a text given by the PHP widget ({name}, {types} replaced); none without text.
     */
    private showErrorToast(text: string, name: string = '', types: string = ''): void {
        if (text !== '') {
            this.ea.publish(Channels.Toaster, <IToaster>{
                action: ToasterAction.Add,
                toast: {
                    id: `upload-error-${Date.now()}`,
                    duration: 5000,
                    color: UiColor.Danger,
                    icon: UiToastIcon.Danger,
                    title: this.errorTitle,
                    content: text.replace('{name}', name).replace('{types}', types)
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

    private onDragLeave = (evt: Event): void => {
        if (this.dropzone) {
            setState(this.dropzone, 'upload', 'hide');
        }
    };

    /**
     * A file added leaves once the headers are encoded: Resumable reads them again at each chunk.
     */
    private onFileAdded = (file: Resumable.ResumableFile, event: DragEvent): Promise<void> => {
        this.logger.debug('onFileAdded', file.fileName);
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

        try {
            const response = JSON.parse(serverMessage);
            if (!response.finalFilename) {
                throw new Error('Missing finalFilename in response');
            }

            const finalName = `@bltmp/${response.finalFilename}`;

            if (!this.multiple) {
                this.setFile(finalName, file);
            } else {
                this.appendFile(finalName, file);
            }
            this.resumable?.removeFile(file);
        } catch (e: unknown) {
            this.logger.error('Failed to parse server response', e);
            this.showErrorToast(this.responseError);
        }
    };

    private onUploadEvent = (data: IUpload): void => {
        if (data.action === UploadAction.Reset && (data.id === undefined || data.id === this.id)) {
            this.reset();
        }
    };

    private onFormReset = (): void => {
        this.reset();
    };

    /**
     * Empties the list, the value (change dispatched) and Resumable; the temporary files stay on the server (a
     * posted form has used them).
     */
    private reset(): void {
        this.handledFiles.forEach((handledFile) => {
            if (handledFile.file && this.resumable) {
                this.resumable.removeFile(handledFile.file);
            }
        });
        this.handledFiles = [];
        this.renderFileList();
        this.updateHiddenInput();
    }

    private onFileError = (file: Resumable.ResumableFile, message: string): void => {
        this.logger.error('onFileError', file.fileName, message);
        this.showErrorToast(this.uploadError, file.fileName);
    };
}
