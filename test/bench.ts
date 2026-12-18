import Aurelia, { IEventAggregator, IPlatform, type IAppRoot } from 'aurelia';
import { ResumableConfiguration } from '../src/index';

/**
 * The bench of the bridge: a page of markup enhanced by Aurelia with `ResumableConfiguration`, as an application does,
 * and what the tests read on it.
 */

/** A page mounted: its host, its channels, its platform; `stop()` deactivates it and removes it. */
export interface IMounted {
    host: HTMLElement;
    ea: IEventAggregator;
    platform: IPlatform;
    query<T extends Element = HTMLElement>(selector: string): T;
    stop(): Promise<void>;
}

/**
 * The markup enhanced as an application enhances the page rendered by its server: a fresh Aurelia,
 * `ResumableConfiguration` and the registrations of the test (the elements of a SPA), on a host appended to the body;
 * `component` is what the markup binds to (the page of a SPA).
 */
export function mount(markup: string, registrations: unknown[] = [], component: object = {}): Promise<IMounted> {
    const au = new Aurelia();
    au.register(ResumableConfiguration, ...registrations);
    const platform = au.container.get(IPlatform);
    const page = platform.document;
    const host = page.createElement('div');
    host.innerHTML = markup;
    page.body.appendChild(host);

    return Promise.resolve(au.enhance({ host, component })).then((root: IAppRoot) => {
        return {
            host,
            ea: au.container.get(IEventAggregator),
            platform,
            query<T extends Element = HTMLElement>(selector: string): T {
                const found = host.querySelector<T>(selector);
                if (found === null) {
                    throw new Error(`Nothing matches ${selector}`);
                }
                return found;
            },
            stop(): Promise<void> {
                return Promise.resolve(root.deactivate()).then(() => {
                    host.remove();
                });
            },
        };
    });
}

/** The messages published on a channel from now on, in order. */
export function record<T>(ea: IEventAggregator, channel: string): T[] {
    const messages: T[] = [];
    ea.subscribe(channel, (message: T) => {
        messages.push(message);
    });
    return messages;
}

/** A delay, to tell that nothing happened. */
export function settle(milliseconds: number = 100): Promise<void> {
    return new Promise<void>((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}
