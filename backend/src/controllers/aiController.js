const Job = require('../models/jobModel');
const { getAiEnhancement } = require('../services/aiService');

/**
 * Controller to trigger and cache AI enhancements for individual issues.
 */
async function enhanceIssue(req, res) {
  try {
    const { id } = req.params;
    const { moduleName, issue, description, currentScore } = req.body;

    if (!moduleName || !issue || !description) {
      return res.status(400).json({ 
        error: 'Missing required parameters: moduleName, issue, or description.' 
      });
    }

    const job = await Job.findById(id);
    if (!job) {
      return res.status(404).json({ error: 'Audit job not found.' });
    }

    // 1. Check if we have cached AI response for this specific issue
    let cacheMap = {};
    if (job.aiSuggestions) {
      try {
        cacheMap = typeof job.aiSuggestions === 'string' 
          ? JSON.parse(job.aiSuggestions) 
          : job.aiSuggestions;
      } catch (err) {
        cacheMap = {};
      }
    }

    // Unique key identifying this issue
    const cacheKey = `${moduleName.toLowerCase()}_${issue.replace(/\s+/g, '_')}`;
    
    if (cacheMap[cacheKey]) {
      console.log(`[AiController] Cache hit for "${cacheKey}". Returning saved response.`);
      return res.json({ 
        enhancedText: cacheMap[cacheKey],
        cached: true 
      });
    }

    // 2. Active enhancement via Gemini API
    console.log(`[AiController] Cache miss for "${cacheKey}". Fetching from Gemini API...`);
    const enhancedText = await getAiEnhancement(
      job.url, 
      moduleName, 
      issue, 
      description, 
      currentScore || 50
    );

    // 3. Update persistent database cache
    cacheMap[cacheKey] = enhancedText;
    await Job.findByIdAndUpdate(id, { 
      aiSuggestions: cacheMap 
    });

    return res.json({ 
      enhancedText,
      cached: false 
    });
  } catch (error) {
    console.error(`[AiController] enhanceIssue error: ${error.message}`);
    return res.status(500).json({ error: 'Failed to generate AI recommendations.' });
  }
}

module.exports = {
  enhanceIssue
};
