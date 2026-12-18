import { IContainer, IRegistry } from 'aurelia';
import { BlakUploadCustomAttribute } from './attributes/upload';
import { AbstractUpload } from './abstracts/components';
import type { IUploadFile } from './abstracts/components';

export {
    BlakUploadCustomAttribute,
    AbstractUpload
};

export type {
    IUploadFile
};

export const ResumableConfiguration = {
    register(container: IContainer) {
        return container.register(BlakUploadCustomAttribute as unknown as IRegistry);
    }
};
