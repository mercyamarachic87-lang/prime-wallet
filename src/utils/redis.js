import Redis from 'ioredis';
import logger from './logger.js';

let redis;

const getRedisClient = () => {
  if (!redis) {
    if (!process.env.REDIS_URL) {
      logger.warn('REDIS_URL not set — using in-memory fallback (not for production)');
      return null;
    }
    redis = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });
    redis.on('connect', () => logger.info('Redis connected'));
    redis.on('error', (err) => logger.error('Redis error', { error: err.message }));
  }
  return redis;
};

// In-memory fallback for development when Redis not available
const memoryStore = new Map();

export const cache = {
  async set(key, value, ttlSeconds = 300) {
    const client = getRedisClient();
    const serialized = JSON.stringify(value);
    if (client) {
      await client.set(key, serialized, 'EX', ttlSeconds);
    } else {
      memoryStore.set(key, { value: serialized, expires: Date.now() + ttlSeconds * 1000 });
    }
  },

  async get(key) {
    const client = getRedisClient();
    if (client) {
      const data = await client.get(key);
      return data ? JSON.parse(data) : null;
    } else {
      const entry = memoryStore.get(key);
      if (!entry) return null;
      if (Date.now() > entry.expires) {
        memoryStore.delete(key);
        return null;
      }
      return JSON.parse(entry.value);
    }
  },

  async del(key) {
    const client = getRedisClient();
    if (client) {
      await client.del(key);
    } else {
      memoryStore.delete(key);
    }
  },
};

export default getRedisClient;