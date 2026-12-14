const Job = require('../models/jobModel');
const { isSafeUrl } = require('../utils/ssrfValidator');
const { addScanJob } = require('../config/queue');

/**
 * Endpoint to initiate a website audit job.
 * Runs SSRF protection and enqueues job asynchronously.
 */
async function createScan(req, res) {
  try {
    const { url, deepScan } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL query parameter is required.' });
    }

    // 1. SSRF Protection check
    const safetyCheck = await isSafeUrl(url);
    if (!safetyCheck.safe) {
      console.warn(`[SSRF Blocked] Refused request to scan "${url}": ${safetyCheck.reason}`);
      return res.status(400).json({
        error: `Security Validation Error: ${safetyCheck.reason}`
      });
    }

    // Normalize URL
    let targetUrl = url.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = `https://${targetUrl}`;
    }

    // 2. Create pending record in database
    const job = await Job.create({
      url: targetUrl,
      status: 'pending'
    });

    // 3. Queue the background audit task
    await addScanJob(job.id, { 
      url: targetUrl, 
      deepScan: !!deepScan 
    });

    // 4. Return job ID immediately (non-blocking)
    return res.status(202).json({
      message: 'Website analysis has been successfully enqueued.',
      jobId: job.id,
      status: 'pending'
    });
  } catch (error) {
    console.error(`[ScanController] createScan error: ${error.message}`);
    return res.status(500).json({ error: 'Failed to queue audit job.' });
  }
}

/**
 * Endpoint to poll or retrieve audit results.
 */
async function getScanStatus(req, res) {
  try {
    const { id } = req.params;
    const job = await Job.findById(id);

    if (!job) {
      return res.status(404).json({ error: 'Audit job not found.' });
    }

    return res.json(job);
  } catch (error) {
    console.error(`[ScanController] getScanStatus error: ${error.message}`);
    return res.status(500).json({ error: 'Failed to retrieve audit job status.' });
  }
}

/**
 * Endpoint to list past scanned jobs for landing log audits.
 */
async function getPastScans(req, res) {
  try {
    const scans = await Job.find({}, 10);
    return res.json(scans);
  } catch (error) {
    console.error(`[ScanController] getPastScans error: ${error.message}`);
    return res.status(500).json({ error: 'Failed to fetch scan audits.' });
  }
}

module.exports = {
  createScan,
  getScanStatus,
  getPastScans
};
