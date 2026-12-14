/**
 * Calculates Performance, UX, and SEO scores based on parsed page metrics.
 * Ensures the output is clamped between 0 and 100.
 */

/**
 * Calculates Performance Score (Out of 100)
 * Weights: Load time -> 40%, Asset size -> 30%, API response -> 30%
 * @param {object} metrics - { loadTimeMs, assetSize, apiResponseTimeMs }
 * @returns {number}
 */
function calculatePerformanceScore(metrics) {
  const { loadTimeMs, assetSize, apiResponseTimeMs, lcpMs, clsScore, tbtMs, ttfbMs } = metrics;
  
  // If Core Web Vitals are present, use Lighthouse-aligned weighting
  if (typeof lcpMs === 'number' || typeof clsScore === 'number' || typeof tbtMs === 'number') {
    const lcp = lcpMs || loadTimeMs || 2500;
    const lcpScore = lcp <= 2500 ? 100 : Math.max(0, 100 - ((lcp - 2500) / 25)); // 2500ms -> 100, 5000ms -> 0

    const tbt = typeof tbtMs === 'number' ? tbtMs : 100;
    const tbtScore = tbt <= 200 ? 100 : Math.max(0, 100 - ((tbt - 200) / 4)); // 200ms -> 100, 600ms -> 0

    const cls = typeof clsScore === 'number' ? clsScore : 0.05;
    const clsFinalScore = cls <= 0.10 ? 100 : Math.max(0, 100 - ((cls - 0.10) / 0.002)); // 0.1 -> 100, 0.3 -> 0

    const ttfb = ttfbMs || apiResponseTimeMs || 250;
    const ttfbScore = ttfb <= 500 ? 100 : Math.max(0, 100 - ((ttfb - 500) / 15)); // 500ms -> 100, 2000ms -> 0

    const idealSize = 1.5 * 1024 * 1024;
    const limitSize = 6.0 * 1024 * 1024;
    let assetSizeScore = 100;
    if (assetSize > idealSize) {
      assetSizeScore = Math.max(0, 100 - ((assetSize - idealSize) / ((limitSize - idealSize) / 100)));
    }

    const overallPerf = (lcpScore * 0.30) + (tbtScore * 0.25) + (clsFinalScore * 0.15) + (ttfbScore * 0.15) + (assetSizeScore * 0.15);
    return Math.round(overallPerf);
  }

  // Fallback to classic loadTime / assetSize / apiResponse calculation
  let loadTimeScore = 100;
  if (loadTimeMs > 1200) {
    loadTimeScore = Math.max(0, 100 - ((loadTimeMs - 1200) / 38)); 
  }

  const idealSize = 1.5 * 1024 * 1024;
  const limitSize = 6.0 * 1024 * 1024;
  let assetSizeScore = 100;
  if (assetSize > idealSize) {
    assetSizeScore = Math.max(0, 100 - ((assetSize - idealSize) / ((limitSize - idealSize) / 100)));
  }

  let apiResponseScore = 100;
  if (apiResponseTimeMs > 200) {
    apiResponseScore = Math.max(0, 100 - ((apiResponseTimeMs - 200) / 10));
  }

  const overallPerf = (loadTimeScore * 0.40) + (assetSizeScore * 0.30) + (apiResponseScore * 0.30);
  return Math.round(overallPerf);
}

/**
 * Calculates UX Score (Out of 100)
 * Weights: CTA presence -> 30%, Readability -> 30%, Structure -> 40%
 * @param {object} uxMetrics - { ctaPresence, ctaCount, avgSentenceLength, hasViewport, overflowCount }
 * @returns {number}
 */
function calculateUxScore(uxMetrics) {
  const { ctaPresence, avgSentenceLength, hasViewport, overflowCount } = uxMetrics;

  // 1. CTA Presence Score (30%)
  const ctaScore = ctaPresence ? 100 : 0;

  // 2. Readability Score (30%)
  // Ideal average sentence length: 12-18 words
  let readabilityScore = 100;
  if (avgSentenceLength > 18) {
    // Deduct points for long sentences
    readabilityScore = Math.max(20, 100 - (avgSentenceLength - 18) * 3);
  } else if (avgSentenceLength < 6) {
    // Deduct points for overly simple/broken text
    readabilityScore = Math.max(50, 100 - (6 - avgSentenceLength) * 8);
  }

  // 3. Structure Score (40%)
  // Viewport setup (50% of structure) + No layout overflows (50% of structure)
  const viewportScore = hasViewport ? 100 : 0;
  const layoutOverflowScore = Math.max(0, 100 - (overflowCount * 25)); // 4 or more overlaps = 0
  const structureScore = (viewportScore * 0.50) + (layoutOverflowScore * 0.50);

  const overallUx = (ctaScore * 0.30) + (readabilityScore * 0.30) + (structureScore * 0.40);
  return Math.round(overallUx);
}

/**
 * Calculates SEO Score (Out of 100)
 * Weights: Meta tags -> 30%, Keywords -> 30%, Headings -> 40%
 * @param {object} seoMetrics - { hasTitle, hasDescription, h1Count, headingsHierarchyOkay, missingAltsCount, totalImages }
 * @returns {number}
 */
function calculateSeoScore(seoMetrics) {
  const { hasTitle, hasDescription, h1Count, headingsHierarchyOkay, missingAltsCount, totalImages, hasRobots, hasSitemap } = seoMetrics;

  // 1. Meta Tags Score (30%) - including robots.txt and sitemap.xml
  let metaScore = 0;
  if (hasTitle) metaScore += 40;
  if (hasDescription) metaScore += 40;
  if (hasRobots) metaScore += 10;
  if (hasSitemap) metaScore += 10;

  // 2. Keywords presence Score (30%)
  // Mock check based on title and description being present + alt tags compliance
  let keywordScore = 100;
  if (totalImages > 0 && missingAltsCount > 0) {
    const missingRatio = missingAltsCount / totalImages;
    keywordScore -= Math.round(missingRatio * 40); // deduct up to 40 points if alt tags are completely missing
  }
  if (!hasTitle || !hasDescription) {
    keywordScore -= 30; // keyword targeting is impossible without metadata
  }
  keywordScore = Math.max(0, keywordScore);

  // 3. Headings Structure Score (40%)
  // Standard: exactly 1 H1 tag (50% of heading score), valid hierarchy (50% of heading score)
  let h1Score = 0;
  if (h1Count === 1) {
    h1Score = 100;
  } else if (h1Count > 1) {
    h1Score = 50; // Too many H1s is bad
  }

  const hierarchyScore = headingsHierarchyOkay ? 100 : 40;
  const headingScore = (h1Score * 0.50) + (hierarchyScore * 0.50);

  const overallSeo = (metaScore * 0.30) + (keywordScore * 0.30) + (headingScore * 0.40);
  return Math.round(overallSeo);
}

/**
 * Calculates Security & Production Readiness Score (Out of 100)
 * Weights: Transport/TLS -> 25%, Headers/CORS -> 25%, Auth/Routes -> 25%, Packages/Indexation/Hygiene -> 25%
 * @param {object} secMetrics
 * @returns {number}
 */
function calculateSecurityScore(secMetrics = {}) {
  const {
    isHttps = true,
    tlsValid = true,
    redirectsHttpToHttps = true,
    mixedContentCount = 0,
    headersScorePercent = 0,
    serverLeakCount = 0,
    corsStatus = 'safe',
    exposedRoutesCount = 0,
    exposedSecretsCount = 0,
    insecurePasswordForms = 0,
    cookiesWithIssuesCount = 0,
    vulnerablePackagesCount = 0,
    outdatedPackagesCount = 0,
    indexationStatus = 'good',
    stackTraceDetected = false,
    devBuildDetected = false,
    missingSriCount = 0
  } = secMetrics;

  // 1. Transport & TLS (25%)
  let transportScore = 100;
  if (!isHttps) {
    transportScore = 10;
  } else {
    if (!tlsValid) transportScore -= 60;
    if (!redirectsHttpToHttps) transportScore -= 15;
    if (mixedContentCount > 0) transportScore -= Math.min(25, mixedContentCount * 10);
  }
  transportScore = Math.max(0, transportScore);

  // 2. Security Headers & CORS (25%)
  let headersScore = typeof headersScorePercent === 'number' ? headersScorePercent : 50;
  if (serverLeakCount > 0) headersScore -= Math.min(15, serverLeakCount * 5);
  if (corsStatus === 'critical') headersScore -= 35;
  else if (corsStatus === 'warning') headersScore -= 15;
  headersScore = Math.max(0, Math.min(100, headersScore));

  // 3. Auth, Sessions & Protected Routes (25%)
  let authScore = 100;
  if (exposedRoutesCount > 0) authScore -= Math.min(50, exposedRoutesCount * 35);
  if (exposedSecretsCount > 0) authScore -= 45;
  if (insecurePasswordForms > 0) authScore -= 35;
  if (cookiesWithIssuesCount > 0) authScore -= Math.min(25, cookiesWithIssuesCount * 10);
  authScore = Math.max(0, authScore);

  // 4. Packages, Indexation & Hygiene (25%)
  let hygieneScore = 100;
  if (vulnerablePackagesCount > 0) hygieneScore -= Math.min(45, vulnerablePackagesCount * 25);
  if (outdatedPackagesCount > 0) hygieneScore -= Math.min(20, outdatedPackagesCount * 10);
  if (indexationStatus === 'poor') hygieneScore -= 25;
  else if (indexationStatus === 'needs-improvement') hygieneScore -= 10;
  if (stackTraceDetected) hygieneScore -= 25;
  if (devBuildDetected) hygieneScore -= 15;
  if (missingSriCount > 0) hygieneScore -= Math.min(10, missingSriCount * 3);
  hygieneScore = Math.max(0, hygieneScore);

  const overallSecurity = (transportScore * 0.25) + (headersScore * 0.25) + (authScore * 0.25) + (hygieneScore * 0.25);
  return Math.max(0, Math.min(100, Math.round(overallSecurity)));
}

/**
 * Overall score coordinator.
 */
function calculateScores(performance, ux, seo, security = null) {
  const perfScore = calculatePerformanceScore(performance);
  const uxScore = calculateUxScore(ux);
  const seoScore = calculateSeoScore(seo);

  if (security) {
    const securityScore = calculateSecurityScore(security);
    const overall = Math.round((perfScore + uxScore + seoScore + securityScore) / 4);
    return {
      performance: perfScore,
      ux: uxScore,
      seo: seoScore,
      security: securityScore,
      overall
    };
  }

  const overall = Math.round((perfScore + uxScore + seoScore) / 3);
  return {
    performance: perfScore,
    ux: uxScore,
    seo: seoScore,
    overall
  };
}

module.exports = {
  calculateScores,
  calculatePerformanceScore,
  calculateUxScore,
  calculateSeoScore,
  calculateSecurityScore
};
