/**
 * Combined Insight Engine
 * Analyzes scores and raw metrics across modules to synthesize cross-functional insights.
 */

/**
 * Generates combined insights from multiple dimensions.
 * @param {object} scores - { performance, ux, seo, overall }
 * @param {object} perfMetrics - { loadTimeMs, assetSize, apiResponseTimeMs }
 * @param {object} uxMetrics - { ctaPresence, ctaCount, avgSentenceLength, hasViewport, overflowCount }
 * @param {object} seoMetrics - { hasTitle, hasDescription, h1Count, headingsHierarchyOkay, missingAltsCount, totalImages }
 * @returns {string[]} - Array of actionable combined insights strings
 */
function generateCombinedInsights(scores, perfMetrics, uxMetrics, seoMetrics, securityDetails = null) {
  const insights = [];

  // Security + SEO/Access Cross-Insights
  if (securityDetails?.metrics) {
    const sec = securityDetails.metrics;
    if (!sec.isHttps || !sec.tlsValid) {
      insights.push(
        "Unencrypted HTTP or an invalid TLS certificate hurts both user trust (Security) and organic search ranking (SEO), as modern browsers flag the site as Not Secure and search engines penalize non-HTTPS pages."
      );
    }
    if (sec.exposedRoutesCount > 0 || sec.sensitiveSitemapCount > 0) {
      insights.push(
        "Protected or sensitive routes appear publicly reachable or listed in sitemap.xml. Aligning server-side auth guards with X-Robots-Tag: noindex rules simultaneously closes access-control exposure and prevents search index leaks."
      );
    }
    if (sec.vulnerablePackagesCount > 0 || sec.devBuildDetected) {
      insights.push(
        "Outdated/vulnerable client libraries or unminified development bundles increase security CVE exposure while inflating JavaScript execution overhead (TBT/Performance)."
      );
    }
  }

  // Insight 1: Slow load time causing bounce (Performance -> UX -> SEO)
  if (perfMetrics.loadTimeMs > 3000 && scores.ux < 70) {
    insights.push(
      `Your slow page load speed (${(perfMetrics.loadTimeMs / 1000).toFixed(1)}s) is causing a poor UX, which increases bounce rates. Since search engines treat user engagement and page load metrics as key ranking factors, this latency directly hurts your organic SEO ranking.`
    );
  }

  // Insight 2: Size & Mobile viewports (Performance -> UX)
  const sizeMb = (perfMetrics.assetSize / (1024 * 1024)).toFixed(1);
  if (perfMetrics.assetSize > 3.0 * 1024 * 1024 && !uxMetrics.hasViewport) {
    insights.push(
      `With a heavy page weight of ${sizeMb}MB and a missing responsive viewport tag, mobile users face a double penalty: extremely slow loading speeds and a layout that doesn't adapt to smaller screens, creating a high-friction experience.`
    );
  }

  // Insight 3: Missing metadata & conversion (SEO -> UX)
  if (!seoMetrics.hasDescription && !uxMetrics.ctaPresence) {
    insights.push(
      "Missing meta description tags hurt search CTR (SEO). Coupled with a lack of prominent Call-to-Actions (UX), the few users who do click through are met with a page that doesn't guide them to take action, causing a critical conversion bottleneck."
    );
  }

  // Insight 4: Heading layout & structural crawler visibility (SEO -> UX)
  if (seoMetrics.h1Count !== 1 && uxMetrics.overflowCount > 0) {
    insights.push(
      "A broken heading structure (multiple or zero H1 tags) confuses search bots mapping your page context. When paired with layout rendering overflows, the structural instability frustrates human visitors while degrading your index accessibility."
    );
  }

  // Fallback insights if page is mostly optimized
  if (insights.length === 0) {
    if (scores.overall >= 85) {
      insights.push(
        "Strong synergy detected. Your fast loading times, responsive mobile rendering, clear meta structures, and hardened security posture work together to satisfy search algorithms, human visitors, and production reliability standards."
      );
    } else {
      insights.push(
        "The components are relatively stable, but fixing the specific individual issues outlined under each module on the right will create positive spillover effects, raising your site's overall search, security, and retention performance."
      );
    }
  }

  return insights.slice(0, 4); // Cap at 4 insights
}

module.exports = {
  generateCombinedInsights
};
