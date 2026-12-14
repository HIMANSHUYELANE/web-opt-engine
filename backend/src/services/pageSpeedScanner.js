const axios = require('axios');

/**
 * Executes a scan using the Google PageSpeed Insights API.
 * Does not require a key but can utilize one if configured.
 * @param {string} url 
 * @returns {Promise<object>}
 */
async function runPageSpeedScan(url) {
  const apiKey = process.env.PAGESPEED_API_KEY;
  const keyParam = apiKey ? `&key=${apiKey}` : '';
  // Use mobile strategy for auditing as it represents modern standard SEO/performance rules
  const apiUrl = `https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&category=performance&category=seo&strategy=mobile${keyParam}`;

  console.log(`[PageSpeedScanner] Dispatching PageSpeed API request for ${url}`);
  try {
    const response = await axios.get(apiUrl, { 
      timeout: 30000, // 30s timeout (PageSpeed analysis can take 10-20 seconds)
      headers: { 'Accept': 'application/json' }
    });
    
    const data = response.data;
    const lh = data.lighthouseResult;

    if (!lh || !lh.categories) {
      throw new Error('Malformed Lighthouse result from PageSpeed API.');
    }

    const performanceScore = Math.round((lh.categories.performance?.score || 0) * 100);
    const seoScore = Math.round((lh.categories.seo?.score || 0) * 100);
    
    // Extract key metrics & Core Web Vitals
    const fcp = Math.round(lh.audits['first-contentful-paint']?.numericValue || 0);
    const lcp = Math.round(lh.audits['largest-contentful-paint']?.numericValue || 0);
    const cls = parseFloat((lh.audits['cumulative-layout-shift']?.numericValue || 0).toFixed(3));
    const tbt = Math.round(lh.audits['total-blocking-time']?.numericValue || 0);
    const ttfb = Math.round(lh.audits['server-response-time']?.numericValue || 0);
    const totalBytes = Math.round(lh.audits['total-byte-weight']?.numericValue || 0);

    // Extract INP from CrUX field data (if available) or calculate lab proxy based on TBT
    let inp = data.loadingExperience?.metrics?.INTERACTION_TO_NEXT_PAINT?.percentile ||
              data.originLoadingExperience?.metrics?.INTERACTION_TO_NEXT_PAINT?.percentile ||
              null;

    let inpSource = 'field';
    if (inp === null || inp === undefined) {
      inpSource = 'lab-proxy';
      // Google standard: TBT is the primary lab proxy for INP/FID
      inp = Math.max(40, Math.round(tbt * 0.75 + 40));
    }

    return {
      success: true,
      performanceScore,
      seoScore,
      metrics: {
        loadTimeMs: lcp || fcp || 2500,
        apiResponseTimeMs: ttfb || 250,
        totalAssetSize: totalBytes,
        totalBlockingTimeMs: tbt,
        lcpMs: lcp,
        clsScore: cls,
        fcpMs: fcp,
        tbtMs: tbt,
        ttfbMs: ttfb,
        inpMs: inp,
        inpSource
      },
      raw: {
        fcp,
        lcp,
        cls,
        tbt,
        ttfb,
        inp,
        inpSource,
        totalBytes
      }
    };
  } catch (error) {
    const errMsg = error.response?.data?.error?.message || error.message;
    console.error(`[PageSpeedScanner] API execution failed: ${errMsg}`);
    return {
      success: false,
      error: errMsg
    };
  }
}

module.exports = {
  runPageSpeedScan
};
