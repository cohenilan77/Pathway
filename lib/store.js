import { Redis } from '@upstash/redis';
import { fileStore } from './file-store.js';

let cached;

export function getStore() {
  if (cached) return cached;
  const hasRedis = !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
  if (!hasRedis && process.env.VERCEL) {
    // The file store writes under process.cwd(), which is read-only on Vercel,
    // so falling back would only surface later as opaque write errors.
    throw new Error(
      'Storage is not configured: KV_REST_API_URL and KV_REST_API_TOKEN must be set on Vercel. '
      + 'The local file store is for development only.'
    );
  }
  cached = hasRedis ? Redis.fromEnv() : fileStore;
  return cached;
}
