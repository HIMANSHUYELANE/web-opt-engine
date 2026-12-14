const { GoogleGenerativeAI } = require('@google/generative-ai');

let genAI = null;

/**
 * Initializes and retrieves the Google Generative AI client.
 * @returns {GoogleGenerativeAI|null}
 */
function getGenAI() {
  if (genAI) return genAI;
  
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  
  try {
    genAI = new GoogleGenerativeAI(apiKey);
    return genAI;
  } catch (error) {
    console.error(`[AiService] Failed to initialize Gemini client: ${error.message}`);
    return null;
  }
}

/**
 * Enhances a rule-based issue suggestion using Gemini.
 * @param {string} url - Target URL
 * @param {string} moduleName - 'performance' | 'ux' | 'seo'
 * @param {string} issue - Title of the issue (e.g. 'Slow Load Time')
 * @param {string} description - Rule-based explanation
 * @param {number} currentScore - The score of the category
 * @returns {Promise<string>}
 */
async function getAiEnhancement(url, moduleName, issue, description, currentScore) {
  const client = getGenAI();
  if (!client) {
    return '⚠️ Gemini AI capability is currently inactive. To enable on-demand enhancements, please set GEMINI_API_KEY inside the backend .env configuration.';
  }

  // Cost optimization: restrict prompt and output bounds
  try {
    const model = client.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `You are a premium SaaS optimization consultant.
Target Webpage: ${url}
Issue Category: ${moduleName.toUpperCase()} (Score: ${currentScore}/100)
Detected Problem: "${issue}"
Current Analysis: "${description}"

Enhance this issue review:
1. Explain the business impact (why it matters for conversions/retention) in exactly 2 clear, encouraging sentences. Avoid heavy developer jargon.
2. List 2 concrete, step-by-step tasks the site owner can hand directly to their development team.
Keep the entire output under 120 words. Do not repeat the problem statement.`;

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: 180, // strict limit on tokens to save cost
        temperature: 0.65
      }
    });

    const response = result.response;
    const text = response.text();
    
    if (!text || text.trim().length === 0) {
      throw new Error('Received empty response from Gemini API.');
    }

    return text.trim();
  } catch (error) {
    console.error(`[AiService] Error generating Gemini enhancement: ${error.message}`);
    return `Unable to fetch AI enhancement at this time. Developer note: ${error.message}`;
  }
}

module.exports = {
  getAiEnhancement
};
