import { IContainer, IRegistry } from 'aurelia';
import { BleetUploadCustomAttribute } from './attributes/upload';

export {
    BleetUploadCustomAttribute
};

export const ResumableConfiguration = {
    register(container: IContainer) {
        return container.register(BleetUploadCustomAttribute as unknown as IRegistry);
    }
};
