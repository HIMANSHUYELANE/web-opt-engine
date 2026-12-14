const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim().replace(/\/+$/, '');
const API_BASE = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;

/**
 * Initiates a scan job by submitting a URL to the backend.
 * @param {string} url - Target website address
 * @param {boolean} deepScan - Whether to force a headless browser check
 * @returns {Promise<{jobId: string, status: string}>}
 */
export async function queueScan(url, deepScan = false) {
  const response = await fetch(`${API_BASE}/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, deepScan })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || 'Failed to submit URL for analysis.');
  }

  return await response.json();
}

/**
 * Retrieves the status and details of a specific scan job.
 * @param {string} jobId 
 * @returns {Promise<object>}
 */
export async function getScanStatus(jobId) {
  const response = await fetch(`${API_BASE}/scans/${jobId}`);
  if (!response.ok) {
    throw new Error('Failed to fetch scanner status.');
  }
  return await response.json();
}

/**
 * Retrieves a list of previously audited website URLs.
 * @returns {Promise<Array>}
 */
export async function getPastScans() {
  try {
    const response = await fetch(`${API_BASE}/scans`);
    if (!response.ok) {
      throw new Error('Failed to fetch historical audit logs.');
    }
    return await response.json();
  } catch (error) {
    console.error('getPastScans error:', error);
    return [];
  }
}

/**
 * Triggers on-demand Gemini AI enhancement for a specific rule-based issue.
 * @param {string} jobId 
 * @param {string} moduleName - 'performance' | 'ux' | 'seo'
 * @param {string} issue 
 * @param {string} description 
 * @param {number} currentScore 
 * @returns {Promise<{enhancedText: string}>}
 */
export async function getAiEnhancement(jobId, moduleName, issue, description, currentScore) {
  const response = await fetch(`${API_BASE}/scans/${jobId}/enhance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleName, issue, description, currentScore })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || 'Failed to generate AI recommendations.');
  }

  return await response.json();
}
