const mongoose = require('mongoose');

let isConnected = false;

/**
 * Attempts to connect to MongoDB.
 * If connection fails, logs warning and falls back to In-Memory database mode.
 * @returns {Promise<boolean>}
 */
async function connectDB() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.warn('⚠️ MONGO_URI env variable is not set. Database will run in In-Memory Fallback Mode.');
    isConnected = false;
    return false;
  }
  
  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 4000 // Fail fast if local service is not running
    });
    isConnected = true;
    console.log('✅ MongoDB connected successfully.');
    return true;
  } catch (error) {
    console.warn(`⚠️ Failed to connect to MongoDB (${mongoUri}): ${error.message}. Database will run in In-Memory Fallback Mode.`);
    isConnected = false;
    return false;
  }
}

/**
 * Returns connection status.
 * @returns {boolean}
 */
function getDbStatus() {
  return isConnected;
}

module.exports = {
  connectDB,
  getDbStatus
};
