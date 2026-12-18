import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import aurelia from '@aurelia/vite-plugin';

/**
 * The tests run IN A BROWSER (Chromium, by Playwright): the markup of the contract enhanced by Aurelia, the real DOM,
 * the real Resumable.js sending its chunks with the real XMLHttpRequest — against the real server side,
 * blackcube/resumable under PHP (started by `test/global-setup.ts`). The Aurelia plugin pairs the attribute of `src`
 * with its decorators, as the build does. In development the plugin imports the `/development` builds of Aurelia:
 * they are optimized before the tests start with Resumable.js, the kit and the api, or Vite would discover them during
 * the run and reload the page under the tests. No mock.
 */
export default defineConfig({
    plugins: [aurelia()],
    optimizeDeps: {
        include: [
            'aurelia/development',
            '@aurelia/kernel/development',
            '@aurelia/metadata/development',
            '@aurelia/runtime-html/development',
            'resumablejs',
            '@blackcube/aurelia-kit',
            '@blackcube/aurelia-api',
        ],
    },
    test: {
        include: ['test/**/*.spec.ts'],
        globalSetup: ['test/global-setup.ts'],
        browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [
                { browser: 'chromium' },
            ],
        },
    },
});
