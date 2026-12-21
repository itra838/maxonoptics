// Stand-in for next/cache inside the Worker, where 'use cache' has no effect. Responses are cached
// by worker.ts instead.
export function cacheLife(): void {}
