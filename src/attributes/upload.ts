import {customAttribute, bindable} from "aurelia";
import {AbstractUpload, IUploadFile} from '../abstracts/components';

/**
 * Resumable.js upload on the markup rendered by the PHP Upload widget (blackcube/bleet): the fundamentals of
 * AbstractUpload on the [data-upload] marks of that markup — the drop zone, the browse button, the list rendered from
 * [data-upload=preview-template], and the value in [data-upload=value]: the paths, comma separated, a change dispatched
 * at each change.
 */
@customAttribute({ name: 'bleet-upload', defaultProperty: 'endpoint' })
export class BleetUploadCustomAttribute extends AbstractUpload {
    @bindable() maxFiles: number = 1;

    private fileList: HTMLElement | null = null;
    private hiddenInput: HTMLInputElement | null = null;
    private previewTemplate: HTMLTemplateElement | null = null;

    public attaching(): void {
        this.dropzone = this.element.querySelector('[data-upload=dropzone]');
        this.browseButton = this.element.querySelector('[data-upload=browse]');
        this.fileList = this.element.querySelector('[data-upload=list]');
        this.hiddenInput = this.element.querySelector('[data-upload=value]') as HTMLInputElement;
        this.previewTemplate = this.element.querySelector('[data-upload=preview-template]') as HTMLTemplateElement;
    }

    /**
     * A disabled widget (data-disabled) is only shown; else its files are those of its value.
     */
    public override attached(): void {
        if (this.element.hasAttribute('data-disabled') === false) {
            this.files = readFiles(this.hiddenInput?.value || '');
            super.attached();
        }
    }

    /**
     * The list and the value follow the files.
     */
    public filesChanged(): void {
        this.renderFileList();
        this.updateHiddenInput();
    }

    private generatePreviewUrl(path: string): string {
        return this.previewEndpoint ? this.previewEndpoint.replace('__name__', encodeURIComponent(path)) : '';
    }

    private updateHiddenInput(): void {
        if (this.hiddenInput) {
            this.hiddenInput.value = this.files.map((file) => {
                return file.path;
            }).join(', ');
            this.hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    private renderFileList(): void {
        if (this.fileList && this.previewTemplate) {
            this.fileList.innerHTML = '';

            this.files.forEach((file) => {
                const fragment = this.previewTemplate!.content.cloneNode(true) as DocumentFragment;
                const item = fragment.firstElementChild as HTMLElement;
                const previewUrl = this.generatePreviewUrl(file.path);

                const previewLink = item.querySelector('[data-upload=preview-link]') as HTMLAnchorElement;
                if (previewLink) {
                    previewLink.href = previewUrl ? `${previewUrl}&original=1` : '#';
                }

                const previewImage = item.querySelector('[data-upload=preview-image]') as HTMLImageElement;
                const previewIcon = item.querySelector('[data-upload=preview-icon]') as Element;

                if (previewUrl) {
                    this.loadPreview(previewImage, previewIcon, file, previewUrl);
                }

                const nameEl = item.querySelector('[data-upload=preview-name]') as HTMLElement;
                if (nameEl) {
                    nameEl.textContent = file.originalName;
                }

                const removeBtn = item.querySelector('[data-upload=preview-remove]') as HTMLButtonElement;
                if (removeBtn) {
                    removeBtn.addEventListener('click', (e) => {
                        void this.onClickRemove(e, file);
                    });
                }

                this.fileList!.appendChild(fragment);
            });
        }
    }

    /**
     * Shows the preview: an inline SVG for .svg files, the image otherwise; the generic icon is hidden then.
     * Sizes come from the PHP markup (the preview link sizes its inline SVG).
     */
    private loadPreview(previewImage: HTMLImageElement, previewIcon: Element, file: IUploadFile, previewUrl: string): void {
        if (file.originalName.toLowerCase().endsWith('.svg')) {
            this.p.window.fetch(previewUrl)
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
            previewImage.src = previewUrl;
            previewImage.alt = file.originalName;
            previewImage.onload = () => {
                previewImage.hidden = false;
                previewIcon.setAttribute('hidden', '');
            };
            previewImage.onerror = () => {
            };
        }
    }
}

/**
 * The files of a value: its paths, comma separated, each named after its last segment.
 */
function readFiles(value: string): IUploadFile[] {
    return value.split(/\s*,\s*/).filter((path) => {
        return path.trim() !== '';
    }).map((path) => {
        return { path, originalName: path.split(/.*[\/|\\]/).pop() ?? path };
    });
}
