require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/db');
const { checkRedis } = require('./config/redis');
const { setupQueue } = require('./config/queue');
const Job = require('./models/jobModel');
const { runScan } = require('./services/scannerService');

const PORT = process.env.PORT || 5000;

/**
 * Background worker task processor.
 * Updates DB states, runs the scanner orchestrator, and saves the final insights.
 * @param {string} jobId 
 * @param {object} data - { url, deepScan }
 */
async function processScanJob(jobId, data) {
  console.log(`[Queue Worker] Starting audit routine for job ${jobId} (${data.url})`);
  
  try {
    // 1. Mark status as processing in database
    await Job.findByIdAndUpdate(jobId, {
      status: 'processing',
      updatedAt: new Date()
    });

    // 2. Perform the actual scans (PageSpeed + Puppeteer hybrid)
    const scanResults = await runScan(data.url, data.deepScan);

    // 3. Save outcomes and flag completion
    await Job.findByIdAndUpdate(jobId, {
      status: 'completed',
      scores: scanResults.scores,
      performanceDetails: scanResults.performanceDetails,
      uxDetails: scanResults.uxDetails,
      seoDetails: scanResults.seoDetails,
      securityDetails: scanResults.securityDetails,
      combinedInsights: scanResults.combinedInsights,
      techStack: scanResults.techStack,
      updatedAt: new Date()
    });

    console.log(`[Queue Worker] Audit completed successfully for job ${jobId}`);
  } catch (error) {
    console.error(`[Queue Worker] Audit failed for job ${jobId}: ${error.message}`);
    
    // Flag failure in database
    await Job.findByIdAndUpdate(jobId, {
      status: 'failed',
      error: error.message,
      updatedAt: new Date()
    });
  }
}

/**
 * Main server startup function.
 */
async function startServer() {
  console.log('🚀 Starting Website Optimization Engine Backend...');

  // Initialize service checks
  await connectDB();
  await checkRedis();

  // Initialize queues (registers processScanJob)
  await setupQueue(processScanJob);

  // Bind server
  app.listen(PORT, () => {
    console.log(`✅ Server is running on port ${PORT}`);
    console.log(`📡 URL: http://localhost:${PORT}`);
  });
}

startServer();
