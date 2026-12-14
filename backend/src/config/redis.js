const Redis = require('ioredis');

let isRedisConnected = false;
let redisConnection = null;

/**
 * Returns/configures the shared ioredis connection.
 * @returns {Redis}
 */
function getRedisConnection() {
  if (redisConnection) return redisConnection;

  const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  
  redisConnection = new Redis(redisUrl, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
    connectTimeout: 3000,
    lazyConnect: true // Allows manual connection handling
  });

  redisConnection.on('connect', () => {
    isRedisConnected = true;
    console.log('✅ Redis connected successfully.');
  });

  redisConnection.on('error', (err) => {
    isRedisConnected = false;
    // Suppress verbose reconnect logging to keep terminal clean
  });

  return redisConnection;
}

/**
 * Checks Redis connectivity on startup.
 * @returns {Promise<boolean>}
 */
async function checkRedis() {
  const conn = getRedisConnection();
  try {
    await conn.connect();
    isRedisConnected = true;
    return true;
  } catch (error) {
    console.warn(`⚠️ Redis is unavailable at ${process.env.REDIS_URL || '127.0.0.1:6379'}: ${error.message}. Queue will run in In-Memory Fallback Mode.`);
    isRedisConnected = false;
    
    // Cleanup reference
    try {
      conn.disconnect();
    } catch (_) {}
    redisConnection = null;
    return false;
  }
}

/**
 * Gets Redis connection status.
 * @returns {boolean}
 */
function getRedisStatus() {
  return isRedisConnected;
}

module.exports = {
  getRedisConnection,
  checkRedis,
  getRedisStatus
};
