const { Queue, Worker } = require('bullmq');
const { getRedisStatus, getRedisConnection } = require('./redis');

const QUEUE_NAME = 'website-scans';
let scanQueue = null;
let scanWorker = null;

// In-Memory Queue State
const inMemoryQueue = [];
let inMemoryWorkerRunning = false;
let jobProcessorFn = null;

/**
 * Initializes BullMQ or the In-Memory queue fallback.
 * @param {Function} processorCallback - Async function (jobId, data) => Promise<any>
 */
async function setupQueue(processorCallback) {
  jobProcessorFn = processorCallback;
  const redisAvailable = getRedisStatus();

  if (redisAvailable) {
    try {
      const connection = getRedisConnection();
      
      // Initialize BullMQ Queue
      scanQueue = new Queue(QUEUE_NAME, { 
        connection,
        defaultJobOptions: {
          attempts: 2,
          backoff: 5000
        }
      });
      
      // Initialize BullMQ Worker
      scanWorker = new Worker(QUEUE_NAME, async (job) => {
        console.log(`[BullMQ] Worker started job ${job.id} for: ${job.data.url}`);
        return await jobProcessorFn(job.id, job.data);
      }, { connection, concurrency: 2 });

      scanWorker.on('completed', (job) => {
        console.log(`[BullMQ] Job ${job.id} has completed.`);
      });

      scanWorker.on('failed', (job, err) => {
        console.error(`[BullMQ] Job ${job.id} failed: ${err.message}`);
      });

      console.log('✅ BullMQ Queue and Worker initialized.');
    } catch (err) {
      console.warn(`⚠️ Failed to initialize BullMQ: ${err.message}. Falling back to In-Memory Queue.`);
      setupInMemoryFallback();
    }
  } else {
    setupInMemoryFallback();
  }
}

function setupInMemoryFallback() {
  console.log('✅ In-Memory Queue and Worker initialized (Fallback Mode).');
}

/**
 * Adds a scanning job to the active queue.
 * @param {string} jobId 
 * @param {object} data - { url, deepScan }
 * @returns {Promise<string>}
 */
async function addScanJob(jobId, data) {
  const redisAvailable = getRedisStatus() && scanQueue;
  
  if (redisAvailable) {
    await scanQueue.add('analyze', data, { jobId });
    return jobId;
  } else {
    // InMemory Fallback
    inMemoryQueue.push({ id: jobId, data });
    console.log(`[InMemoryQueue] Enqueued job ${jobId} for: ${data.url}`);
    
    // Start worker loop if not already running
    if (!inMemoryWorkerRunning) {
      triggerInMemoryProcessor();
    }
    return jobId;
  }
}

/**
 * Processes queued items sequentially in the background.
 */
async function triggerInMemoryProcessor() {
  if (inMemoryQueue.length === 0) {
    inMemoryWorkerRunning = false;
    return;
  }

  inMemoryWorkerRunning = true;
  const currentJob = inMemoryQueue.shift();

  // Run the processor asynchronously
  setImmediate(async () => {
    try {
      console.log(`[InMemoryWorker] Started job ${currentJob.id} for: ${currentJob.data.url}`);
      if (jobProcessorFn) {
        await jobProcessorFn(currentJob.id, currentJob.data);
      }
      console.log(`[InMemoryWorker] Completed job ${currentJob.id}`);
    } catch (err) {
      console.error(`[InMemoryWorker] Job ${currentJob.id} failed: ${err.message}`);
    }

    // Process next job
    triggerInMemoryProcessor();
  });
}

module.exports = {
  setupQueue,
  addScanJob
};
