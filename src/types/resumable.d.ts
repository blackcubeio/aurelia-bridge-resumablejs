// Extend resumablejs types - missing properties in official .d.ts
declare module Resumable {
    interface ConfigurationHash {
        permanentErrors?: number[];
        maxChunkRetries?: number;
    }
}
