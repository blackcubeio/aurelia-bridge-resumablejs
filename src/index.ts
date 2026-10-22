import { IContainer, IRegistry } from 'aurelia';
import { BleetUploadCustomAttribute } from './attributes/upload';
import { AbstractUpload } from './abstracts/components';
import type { IUploadFile } from './abstracts/components';

export {
    BleetUploadCustomAttribute,
    AbstractUpload
};

export type {
    IUploadFile
};

export const ResumableConfiguration = {
    register(container: IContainer) {
        return container.register(BleetUploadCustomAttribute as unknown as IRegistry);
    }
};
