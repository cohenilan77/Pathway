import { Redis } from '@upstash/redis';
import { fileStore } from './file-store.js';

let cached;

export function getStore() {
  if (cached) return cached;
  const hasRedis = !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
  if (!hasRedis && process.env.VERCEL) {
    // The local JSON file store is for development only. On Vercel the file
    // system is not persistent, so falling back would silently lose data.
    throw new Error('Data store is not configured: set KV_REST_API_URL and KV_REST_API_TOKEN.');
  }
  cached = hasRedis ? Redis.fromEnv() : fileStore;
  return cached;
}
