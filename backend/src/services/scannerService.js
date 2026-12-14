const cheerio = require('cheerio');
const { detectTechStack, enrichTechStackWithVersions } = require('../utils/techStackDetector');
const { runPageSpeedScan } = require('./pageSpeedScanner');
const { runHtmlRulesScan } = require('./htmlRulesScanner');
const { runPuppeteerScan } = require('./puppeteerScanner');
const { runSecurityScan } = require('./securityScanner');
const { calculateScores } = require('../utils/scoring');
const { generateCombinedInsights } = require('../utils/insightEngine');

/**
 * Coordinates and executes the hybrid scanning routine.
 * @param {string} url 
 * @param {boolean} deepScan 
 * @returns {Promise<object>}
 */
async function runScan(url, deepScan = false) {
  console.log(`[ScannerService] Initiating hybrid scan sequence for: ${url} (deepScan: ${deepScan})`);

  // 1. Static HTML rule check
  const staticResult = await runHtmlRulesScan(url);
  if (!staticResult.success) {
    throw new Error(`Static parsing failed: ${staticResult.error}`);
  }

  // 2. Intelligent Trigger Logic: Decide if Puppeteer should execute
  let runPuppeteer = deepScan;
  let spaDetected = false;

  const contentSize = staticResult.htmlContentSize || 0;
  const scriptCount = staticResult.assets.scripts || 0;
  // If base HTML is very small but contains script tags and little static text, it is likely a client-rendered SPA
  const textWordCount = staticResult.ux.wordCount || 0;
  
  if (contentSize < 7000 && scriptCount > 1 && textWordCount < 80) {
    console.log(`[ScannerService] SPA Triggered: Page HTML is small (${contentSize}B) with scripts (${scriptCount}). Running Puppeteer.`);
    runPuppeteer = true;
    spaDetected = true;
  }

  // 3. Primary Scanner: PageSpeed Insights
  const pageSpeedResult = await runPageSpeedScan(url);

  // 4. Secondary Scanner: Puppeteer (conditional)
  let puppeteerResult = null;
  if (runPuppeteer) {
    puppeteerResult = await runPuppeteerScan(url);
  }

  // 4b. Security & Production Readiness Scanner (Passive)
  const effectiveHtml = puppeteerResult?.success && puppeteerResult.renderedHtml
    ? puppeteerResult.renderedHtml
    : (staticResult.html || '');
  const effectiveHeaders = {
    ...(staticResult.responseHeaders || {}),
    ...(puppeteerResult?.securityData?.responseHeaders || {})
  };
  const securityDetails = await runSecurityScan({
    url: staticResult.finalUrl || url,
    html: effectiveHtml,
    responseHeaders: effectiveHeaders,
    robotsTxtContent: staticResult.robotsTxtContent || '',
    sitemapXmlContent: staticResult.sitemapXmlContent || '',
    puppeteerResult
  });

  // 5. Consolidate and synthesize data
  // Consolidate tech stack and enrich with detected versions & update advisories
  let finalTechStack = staticResult.techStack || [];
  if (puppeteerResult?.success && puppeteerResult.renderedHtml) {
    try {
      console.log(`[ScannerService] Analyzing tech stack on dynamically rendered Puppeteer DOM for ${url}`);
      const $puppeteer = cheerio.load(puppeteerResult.renderedHtml);
      const dynamicTechStack = detectTechStack(
        $puppeteer, 
        puppeteerResult.renderedHtml, 
        puppeteerResult.browserGlobals || {}
      );
      
      // Merge unique entries by name
      const mergedMap = new Map();
      finalTechStack.forEach(t => mergedMap.set(t.name, t));
      dynamicTechStack.forEach(t => mergedMap.set(t.name, t));
      finalTechStack = Array.from(mergedMap.values());
    } catch (err) {
      console.warn(`[ScannerService] Failed to analyze tech stack on Puppeteer content: ${err.message}`);
    }
  }
  finalTechStack = enrichTechStackWithVersions(finalTechStack, securityDetails.packageUpdates || []);
  // Select best data sources dynamically
  const pageSpeedMetrics = pageSpeedResult.success ? pageSpeedResult.metrics : {};
  const puppeteerVitals = puppeteerResult?.success && puppeteerResult.webVitals ? puppeteerResult.webVitals : {};

  // Consolidate Core Web Vitals with highest-fidelity sources first
  const consolidatedPerf = {
    loadTimeMs: pageSpeedMetrics.loadTimeMs 
      ? pageSpeedMetrics.loadTimeMs 
      : (puppeteerResult?.success ? puppeteerResult.loadTimeMs : staticResult.responseTimeMs * 2.5),
    assetSize: pageSpeedMetrics.totalAssetSize 
      ? pageSpeedMetrics.totalAssetSize 
      : staticResult.assets.estimatedTotalSize,
    apiResponseTimeMs: pageSpeedMetrics.apiResponseTimeMs 
      ? pageSpeedMetrics.apiResponseTimeMs 
      : (puppeteerVitals.ttfbMs || staticResult.responseTimeMs),
    // Web Vitals: LCP, CLS, TTFB, FCP, TBT, INP
    lcpMs: pageSpeedMetrics.lcpMs || puppeteerVitals.lcpMs || (staticResult.responseTimeMs * 2.2),
    clsScore: typeof pageSpeedMetrics.clsScore === 'number' 
      ? pageSpeedMetrics.clsScore 
      : (typeof puppeteerVitals.clsScore === 'number' ? puppeteerVitals.clsScore : 0.02),
    fcpMs: pageSpeedMetrics.fcpMs || puppeteerVitals.fcpMs || Math.round(staticResult.responseTimeMs * 1.5),
    tbtMs: typeof pageSpeedMetrics.tbtMs === 'number' 
      ? pageSpeedMetrics.tbtMs 
      : (typeof puppeteerVitals.tbtMs === 'number' ? puppeteerVitals.tbtMs : 60),
    ttfbMs: pageSpeedMetrics.ttfbMs || puppeteerVitals.ttfbMs || staticResult.responseTimeMs,
    inpMs: pageSpeedMetrics.inpMs || puppeteerVitals.inpMs || 80,
    inpSource: pageSpeedMetrics.inpSource || puppeteerVitals.inpSource || 'estimated'
  };

  const evaluatedWebVitals = evaluateWebVitals(consolidatedPerf);

  const consolidatedUx = {
    ctaPresence: (puppeteerResult?.success && puppeteerResult.pageMetrics.ctaCount > 0) || (staticResult.ux.ctaCount > 0),
    ctaCount: puppeteerResult?.success ? puppeteerResult.pageMetrics.ctaCount : staticResult.ux.ctaCount,
    avgSentenceLength: staticResult.ux.avgSentenceLength,
    hasViewport: staticResult.ux.hasViewport,
    isUserScalable: staticResult.ux.isUserScalable !== false,
    touchTargetCompliance: puppeteerResult?.success && typeof puppeteerResult.pageMetrics?.touchTargetCompliance === 'number'
      ? puppeteerResult.pageMetrics.touchTargetCompliance
      : 92,
    overflowCount: puppeteerResult?.success 
      ? puppeteerResult.pageMetrics.overflowIssuesCount 
      : (staticResult.ux.hasViewport ? 0 : 2) // Estimate overflow if viewport missing
  };

  // Merge interactive elements from static and dynamic checks
  let mergedInteractiveElements = staticResult.ux.interactiveElements || [];
  if (puppeteerResult?.success && puppeteerResult.interactiveElements) {
    const staticMap = new Map();
    mergedInteractiveElements.forEach((el, idx) => {
      const key = `${el.tag}_${el.label}_${el.target}`;
      staticMap.set(key, idx);
    });

    puppeteerResult.interactiveElements.forEach(dynEl => {
      const key = `${dynEl.tag}_${dynEl.label}_${dynEl.target}`;
      if (staticMap.has(key)) {
        const idx = staticMap.get(key);
        mergedInteractiveElements[idx].isVisible = true;
      } else {
        mergedInteractiveElements.push(dynEl);
      }
    });
  }

  const consolidatedSeo = {
    hasTitle: staticResult.seo.titleLength > 0,
    hasDescription: staticResult.seo.descriptionLength > 0,
    h1Count: staticResult.seo.h1Count,
    headingsHierarchyOkay: staticResult.seo.h1Count === 1 && staticResult.seo.h2Count > 0,
    missingAltsCount: staticResult.seo.imagesMissingAlt,
    totalImages: staticResult.seo.totalImages,
    hasRobots: staticResult.seo.hasRobots,
    hasSitemap: staticResult.seo.hasSitemap,
    hasCanonical: !!staticResult.seo.hasCanonical,
    hasSchemaOrg: !!staticResult.seo.hasSchemaOrg,
    openGraphCount: staticResult.seo.openGraphCount || 0,
    hasTwitterCard: !!staticResult.seo.hasTwitterCard
  };

  // Run Calculations
  const scores = calculateScores(consolidatedPerf, consolidatedUx, consolidatedSeo, securityDetails.metrics);
  const combinedInsights = generateCombinedInsights(scores, consolidatedPerf, consolidatedUx, consolidatedSeo, securityDetails);

  // Evaluate 4 pillars of vitals
  const evaluatedUxVitals = evaluateUxVitals(consolidatedUx, mergedInteractiveElements);
  const evaluatedSeoVitals = evaluateSeoVitals(consolidatedSeo, staticResult.seo);
  const evaluatedSecurityVitals = securityDetails.securityVitals;

  // Build recommendation cards
  const perfRecommendations = buildPerformanceRecommendations(consolidatedPerf, evaluatedWebVitals);
  const uxRecommendations = buildUxRecommendations(consolidatedUx, spaDetected, evaluatedUxVitals);
  const seoRecommendations = buildSeoRecommendations(consolidatedSeo, staticResult.seo, evaluatedSeoVitals);

  return {
    url,
    scores,
    webVitals: evaluatedWebVitals,
    seoVitals: evaluatedSeoVitals,
    uxVitals: evaluatedUxVitals,
    securityVitals: evaluatedSecurityVitals,
    securityDetails,
    performanceDetails: {
      metrics: {
        loadTime: (consolidatedPerf.loadTimeMs / 1000).toFixed(2),
        assetSizeMb: (consolidatedPerf.assetSize / (1024 * 1024)).toFixed(2),
        ttfbMs: consolidatedPerf.apiResponseTimeMs
      },
      webVitals: evaluatedWebVitals,
      recommendations: perfRecommendations
    },
    uxDetails: {
      metrics: {
        ctaCount: consolidatedUx.ctaCount,
        avgSentenceLength: consolidatedUx.avgSentenceLength,
        hasMobileViewport: consolidatedUx.hasViewport,
        layoutOverflows: consolidatedUx.overflowCount,
        touchTargetCompliance: consolidatedUx.touchTargetCompliance
      },
      uxVitals: evaluatedUxVitals,
      recommendations: uxRecommendations,
      interactiveElements: mergedInteractiveElements
    },
    seoDetails: {
      metadata: {
        title: staticResult.seo.title,
        description: staticResult.seo.description,
        hasKeywordsMeta: staticResult.seo.hasKeywords,
        hasRobots: consolidatedSeo.hasRobots,
        hasSitemap: consolidatedSeo.hasSitemap,
        canonicalUrl: staticResult.seo.canonicalUrl,
        openGraphCount: consolidatedSeo.openGraphCount,
        hasSchemaOrg: consolidatedSeo.hasSchemaOrg
      },
      metrics: {
        h1Count: consolidatedSeo.h1Count,
        totalImages: consolidatedSeo.totalImages,
        missingAlts: consolidatedSeo.missingAltsCount,
        openGraphCount: consolidatedSeo.openGraphCount
      },
      seoVitals: evaluatedSeoVitals,
      recommendations: seoRecommendations
    },
    combinedInsights,
    techStack: finalTechStack,
    scannerDetails: {
      pageSpeedTriggered: pageSpeedResult.success,
      puppeteerTriggered: !!puppeteerResult?.success,
      spaDetected
    }
  };
}

/**
 * Standardizes Core Web Vitals scores and classifications based on official Google thresholds.
 */
function evaluateWebVitals(perf) {
  const lcpMs = Math.round(perf.lcpMs || perf.loadTimeMs || 2200);
  const clsScore = typeof perf.clsScore === 'number' ? perf.clsScore : 0.03;
  const ttfbMs = Math.round(perf.ttfbMs || perf.apiResponseTimeMs || 250);
  const fcpMs = Math.round(perf.fcpMs || Math.round(lcpMs * 0.6) || 1200);
  const tbtMs = Math.round(perf.tbtMs || 80);
  const inpMs = Math.round(perf.inpMs || Math.max(40, Math.round(tbtMs * 0.75 + 40)));

  // LCP: Good <= 2500ms, Needs Improvement <= 4000ms, Poor > 4000ms
  let lcpStatus = 'good';
  if (lcpMs > 4000) lcpStatus = 'poor';
  else if (lcpMs > 2500) lcpStatus = 'needs-improvement';

  // CLS: Good <= 0.10, Needs Improvement <= 0.25, Poor > 0.25
  let clsStatus = 'good';
  if (clsScore > 0.25) clsStatus = 'poor';
  else if (clsScore > 0.10) clsStatus = 'needs-improvement';

  // TTFB: Good <= 800ms, Needs Improvement <= 1800ms, Poor > 1800ms
  let ttfbStatus = 'good';
  if (ttfbMs > 1800) ttfbStatus = 'poor';
  else if (ttfbMs > 800) ttfbStatus = 'needs-improvement';

  // FCP: Good <= 1800ms, Needs Improvement <= 3000ms, Poor > 3000ms
  let fcpStatus = 'good';
  if (fcpMs > 3000) fcpStatus = 'poor';
  else if (fcpMs > 1800) fcpStatus = 'needs-improvement';

  // TBT: Good <= 200ms, Needs Improvement <= 600ms, Poor > 600ms
  let tbtStatus = 'good';
  if (tbtMs > 600) tbtStatus = 'poor';
  else if (tbtMs > 200) tbtStatus = 'needs-improvement';

  // INP: Good <= 200ms, Needs Improvement <= 500ms, Poor > 500ms
  let inpStatus = 'good';
  if (inpMs > 500) inpStatus = 'poor';
  else if (inpMs > 200) inpStatus = 'needs-improvement';

  return {
    lcp: {
      name: 'Largest Contentful Paint',
      acronym: 'LCP',
      value: (lcpMs / 1000).toFixed(2),
      unit: 's',
      raw: lcpMs,
      status: lcpStatus,
      benchmark: '≤ 2.5s',
      category: 'Core Web Vital',
      description: 'Perceived loading speed: measures when the main page content has finished rendering.'
    },
    cls: {
      name: 'Cumulative Layout Shift',
      acronym: 'CLS',
      value: clsScore.toFixed(3),
      unit: '',
      raw: clsScore,
      status: clsStatus,
      benchmark: '≤ 0.10',
      category: 'Core Web Vital',
      description: 'Visual stability: quantifies unexpected layout movement and jumps during load.'
    },
    ttfb: {
      name: 'Time to First Byte',
      acronym: 'TTFB',
      value: ttfbMs,
      unit: 'ms',
      raw: ttfbMs,
      status: ttfbStatus,
      benchmark: '≤ 800ms',
      category: 'Server Vital',
      description: 'Server latency: measures how fast the backend server starts sending the HTML document.'
    },
    fcp: {
      name: 'First Contentful Paint',
      acronym: 'FCP',
      value: (fcpMs / 1000).toFixed(2),
      unit: 's',
      raw: fcpMs,
      status: fcpStatus,
      benchmark: '≤ 1.8s',
      category: 'Web Vital',
      description: 'First paint: time until the browser renders the first piece of text, image, or canvas.'
    },
    tbt: {
      name: 'Total Blocking Time',
      acronym: 'TBT',
      value: tbtMs,
      unit: 'ms',
      raw: tbtMs,
      status: tbtStatus,
      benchmark: '≤ 200ms',
      category: 'Lab Metric',
      description: 'Interactivity proxy: total time the main thread was blocked by tasks exceeding 50ms.'
    },
    inp: {
      name: 'Interaction to Next Paint',
      acronym: 'INP',
      value: inpMs,
      unit: 'ms',
      raw: inpMs,
      status: inpStatus,
      benchmark: '≤ 200ms',
      category: 'Core Web Vital',
      description: 'Responsiveness: measures how quickly the page updates visually after user clicks or taps.'
    }
  };
}

function buildPerformanceRecommendations(metrics, vitals) {
  const recs = [];

  // LCP Check
  if (vitals && vitals.lcp) {
    if (vitals.lcp.status === 'poor') {
      recs.push({
        severity: 'critical',
        issue: 'Critical Largest Contentful Paint (LCP)',
        description: `LCP is ${vitals.lcp.value}s (Google target: ≤ 2.5s). Large hero images or unoptimized fonts are delaying main content visibility.`,
        fix: 'Preload the primary hero image (<link rel="preload">), convert banner images to WebP/AVIF, and self-host critical fonts with font-display: swap.'
      });
    } else if (vitals.lcp.status === 'needs-improvement') {
      recs.push({
        severity: 'improve',
        issue: 'Sub-optimal Largest Contentful Paint (LCP)',
        description: `LCP is ${vitals.lcp.value}s. While usable, optimizing hero assets will boost Google Core Web Vitals rankings.`,
        fix: 'Compress above-the-fold imagery and ensure the LCP element does not have loading="lazy".'
      });
    } else {
      recs.push({
        severity: 'good',
        issue: 'Optimized Largest Contentful Paint (LCP)',
        description: `LCP is stellar at ${vitals.lcp.value}s, well within Google's 2.5s target.`,
        fix: 'Maintain current asset delivery strategy.'
      });
    }
  }

  // CLS Check
  if (vitals && vitals.cls) {
    if (vitals.cls.status === 'poor') {
      recs.push({
        severity: 'critical',
        issue: 'Excessive Cumulative Layout Shift (CLS)',
        description: `CLS is ${vitals.cls.value} (target: ≤ 0.10). Elements are jumping unexpectedly during page load, frustrating visitors.`,
        fix: 'Always provide explicit width and height attributes on <img> and <iframe> elements, and reserve space for dynamic ad banners.'
      });
    } else if (vitals.cls.status === 'needs-improvement') {
      recs.push({
        severity: 'improve',
        issue: 'Noticeable Layout Shifts (CLS)',
        description: `CLS is ${vitals.cls.value}. Minor layout jumps observed during rendering.`,
        fix: 'Set CSS aspect-ratio on media containers to reserve bounding space before assets download.'
      });
    } else {
      recs.push({
        severity: 'good',
        issue: 'Rock-Solid Visual Stability (CLS)',
        description: `CLS is ${vitals.cls.value}, demonstrating excellent visual stability.`,
        fix: 'Keep maintaining explicit dimensions on dynamic media.'
      });
    }
  }

  // TTFB Check
  if (vitals && vitals.ttfb) {
    if (vitals.ttfb.status === 'poor') {
      recs.push({
        severity: 'critical',
        issue: 'Slow Time-to-First-Byte (TTFB)',
        description: `Server response time is ${vitals.ttfb.value}ms (benchmark: ≤ 800ms). The origin server or hosting provider is creating a significant bottleneck.`,
        fix: 'Implement edge page caching via a CDN (Cloudflare/Fastly), optimize server database queries, and enable HTTP/2 or HTTP/3.'
      });
    } else if (vitals.ttfb.status === 'needs-improvement') {
      recs.push({
        severity: 'improve',
        issue: 'Moderate Server Response Time (TTFB)',
        description: `TTFB is ${vitals.ttfb.value}ms. Fast, but edge caching can drop this under 200ms.`,
        fix: 'Deploy server-side caching headers (Cache-Control: s-maxage) to serve static routes from the nearest CDN PoP.'
      });
    } else {
      recs.push({
        severity: 'good',
        issue: 'Ultra-Fast Server Latency (TTFB)',
        description: `TTFB is lightning fast at ${vitals.ttfb.value}ms.`,
        fix: 'Current backend configuration and CDN edge caching are optimal.'
      });
    }
  }

  // FCP Check
  if (vitals && vitals.fcp) {
    if (vitals.fcp.status === 'poor') {
      recs.push({
        severity: 'critical',
        issue: 'Delayed First Contentful Paint (FCP)',
        description: `FCP took ${vitals.fcp.value}s (target: ≤ 1.8s). The screen remains blank for too long while synchronous CSS/JS loads.`,
        fix: 'Inline critical path CSS, defer non-essential JavaScript tags with "defer" or "async", and eliminate render-blocking fonts.'
      });
    } else if (vitals.fcp.status === 'needs-improvement') {
      recs.push({
        severity: 'improve',
        issue: 'First Contentful Paint (FCP) Improvement Opportunity',
        description: `FCP is ${vitals.fcp.value}s. Visitors experience a noticeable pause before any content appears.`,
        fix: 'Audit render-blocking scripts in the <head> tag and enable text compression (Gzip/Brotli).'
      });
    } else {
      recs.push({
        severity: 'good',
        issue: 'Rapid First Contentful Paint (FCP)',
        description: `FCP is rapid at ${vitals.fcp.value}s, displaying content almost instantaneously.`,
        fix: 'No adjustments required.'
      });
    }
  }

  // TBT & INP Check
  if (vitals && vitals.tbt) {
    if (vitals.tbt.status === 'poor') {
      recs.push({
        severity: 'critical',
        issue: 'High Total Blocking Time (TBT)',
        description: `Main thread was blocked for ${vitals.tbt.value}ms (benchmark: ≤ 200ms). Heavy JavaScript execution freezes the page UI.`,
        fix: 'Break up long JavaScript tasks into smaller chunks using requestIdleCallback(), remove unused polyfills, and code-split your client bundle.'
      });
    } else if (vitals.tbt.status === 'needs-improvement') {
      recs.push({
        severity: 'improve',
        issue: 'Elevated Main Thread Blocking (TBT)',
        description: `TBT is ${vitals.tbt.value}ms. Some long tasks may slightly delay user taps during load.`,
        fix: 'Audit third-party tracking scripts and analytics tags that may execute heavy synchronous code.'
      });
    } else {
      recs.push({
        severity: 'good',
        issue: 'Clean Main Thread Execution (TBT)',
        description: `TBT is low at ${vitals.tbt.value}ms, keeping the browser responsive to immediate interactions.`,
        fix: 'Continue keeping client-side JS bundles lightweight.'
      });
    }
  }

  // INP Check
  if (vitals && vitals.inp && (vitals.inp.status === 'poor' || vitals.inp.status === 'needs-improvement')) {
    recs.push({
      severity: vitals.inp.status === 'poor' ? 'critical' : 'improve',
      issue: 'Interaction to Next Paint (INP) Vulnerability',
      description: `Estimated INP is ${vitals.inp.value}ms (target: ≤ 200ms). Complex click handlers or layout recalculations may make UI feel sluggish.`,
      fix: 'Debounce event listeners, minimize DOM manipulation in response handlers, and avoid forced synchronous layouts.'
    });
  }

  // Asset Size
  const sizeMb = metrics.assetSize / (1024 * 1024);
  if (sizeMb > 3.5) {
    recs.push({
      severity: 'critical',
      issue: 'Huge Asset Payload',
      description: `The page assets aggregate to ${sizeMb.toFixed(1)}MB. Large page weights degrade performance on cellular devices.`,
      fix: 'Compress images into next-gen formats (WebP/AVIF), minify Javascript bundles, and purge unused CSS.'
    });
  } else if (sizeMb > 1.5) {
    recs.push({
      severity: 'improve',
      issue: 'Moderate Asset Payload',
      description: `Page weight is ${sizeMb.toFixed(1)}MB.`,
      fix: 'Enable Gzip/Brotli compression and lazy-load decorative images.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Optimized Asset Sizes',
      description: `Page assets total only ${sizeMb.toFixed(2)}MB, inside guidelines.`,
      fix: 'No actions required.'
    });
  }

  return recs;
}

function buildUxRecommendations(ux, spaDetected, vitals) {
  const recs = [];

  // Touch Target Sizing (Google Material & WCAG standard)
  if (vitals && vitals.targets) {
    if (vitals.targets.status === 'poor') {
      recs.push({
        severity: 'critical',
        issue: 'Sub-standard Touch Target Sizes',
        description: `Only ${vitals.targets.value}% of interactive buttons/links meet mobile tap dimensions (Google target: ≥ 90% at ≥ 48×48px). Small targets lead to frequent user misclicks.`,
        fix: 'Increase padding and min-height/min-width on buttons, navigation links, and inputs to at least 48px.'
      });
    } else if (vitals.targets.status === 'needs-improvement') {
      recs.push({
        severity: 'improve',
        issue: 'Touch Targets Can Be Improved',
        description: `Touch target compliance is ${vitals.targets.value}%. Some interactive links are tightly spaced or smaller than 40px.`,
        fix: 'Add margin spacing between links and expand clickable hitboxes.'
      });
    } else {
      recs.push({
        severity: 'good',
        issue: 'Excellent Touch Target Sizing',
        description: `Touch target compliance is high (${vitals.targets.value}%), making elements easily tappable on touchscreen devices.`,
        fix: 'Maintain adequate button padding across mobile views.'
      });
    }
  }

  // CTA Check
  if (!ux.ctaPresence) {
    recs.push({
      severity: 'critical',
      issue: 'No Call-To-Action (CTA) Found',
      description: 'The scan did not locate any visible action buttons (e.g. Sign Up, Register, Buy Now) on the landing page.',
      fix: 'Add a clear, highlighted CTA button above the fold to guide user interaction.'
    });
  } else if (ux.ctaCount < 2) {
    recs.push({
      severity: 'improve',
      issue: 'Sparse CTAs',
      description: `Only ${ux.ctaCount} actionable buttons were found. User conversion depends on frequent and clear engagement paths.`,
      fix: 'Consider placing a secondary CTA button at the bottom of the page or in the navigation bar.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Sufficient CTAs',
      description: `Detected ${ux.ctaCount} action links/buttons. Visitors have clear paths to interact.`,
      fix: 'Ensure button styles make them pop visually.'
    });
  }

  // Viewport Check
  if (!ux.hasViewport) {
    recs.push({
      severity: 'critical',
      issue: 'Missing Responsive Viewport Meta Tag',
      description: 'No viewport meta tag was found in the HTML head. This forces mobile browsers to render the desktop viewport.',
      fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> to your HTML head.'
    });
  } else if (!ux.isUserScalable) {
    recs.push({
      severity: 'improve',
      issue: 'Viewport Disables User Zooming',
      description: 'The viewport contains "user-scalable=no" or "maximum-scale=1", preventing low-vision users from zooming (WCAG 1.4.4 violation).',
      fix: 'Remove user-scalable=no and maximum-scale=1 to restore mobile accessibility.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Viewport Configured & Accessible',
      description: 'Viewport tag is configured with responsive scaling enabled.',
      fix: 'Verify element layouts render cleanly across all breakpoint sizes.'
    });
  }

  // Layout Overflow
  if (ux.overflowCount > 0) {
    recs.push({
      severity: 'critical',
      issue: 'Mobile Layout Overflows',
      description: `Found ${ux.overflowCount} elements extending beyond the page's viewport width, causing broken horizontal scrolls.`,
      fix: 'Review stylesheet settings. Ensure elements do not use hardcoded pixel widths and set "max-width: 100%".'
    });
  }

  // Readability
  if (ux.avgSentenceLength > 24) {
    recs.push({
      severity: 'critical',
      issue: 'Poor Content Readability',
      description: `The average sentence length is ${ux.avgSentenceLength} words. Visitors struggle to parse long paragraphs.`,
      fix: 'Break down complex blocks into smaller, bite-sized sentences of 12-15 words.'
    });
  } else if (ux.avgSentenceLength > 18) {
    recs.push({
      severity: 'improve',
      issue: 'Sub-optimal Sentence Flow',
      description: `Sentence lengths average ${ux.avgSentenceLength} words.`,
      fix: 'Break up compound clauses with punctuation or bullet points.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Great Readability',
      description: `Text reads cleanly (average sentence length is ${ux.avgSentenceLength} words).`,
      fix: 'Ensure typography sizes and line-height spacing match this clarity.'
    });
  }

  // Navigation Link Health
  if (vitals && vitals.links && vitals.links.status !== 'good') {
    recs.push({
      severity: vitals.links.status === 'poor' ? 'critical' : 'improve',
      issue: 'Placeholder or Dead Link Stubs Detected',
      description: `Only ${vitals.links.value}% of links point to real URLs; placeholder links with href="#" or javascript:void(0) were found.`,
      fix: 'Wire up unfinished placeholder links or replace them with real semantic destination paths.'
    });
  }

  if (spaDetected) {
    recs.push({
      severity: 'improve',
      issue: 'Single Page Application (SPA) Render Mode',
      description: 'Detected a Client-Side Rendered framework structure. Visually, content is dynamic but can face crawl latency.',
      fix: 'Utilize Server-Side Rendering (SSR) or Static Site Generation (SSG) like Next.js/Vite SSG for optimal SEO indexation.'
    });
  }

  return recs;
}

function buildSeoRecommendations(seo, rawSeo, vitals) {
  const recs = [];

  // robots.txt check
  if (!seo.hasRobots) {
    recs.push({
      severity: 'improve',
      issue: 'Missing robots.txt File',
      description: 'No active robots.txt file was found at the domain root. Search crawlers use this file to understand indexing rules.',
      fix: 'Create a robots.txt file in your website root folder to control search engine crawler access.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'robots.txt Active',
      description: 'Your robots.txt file is present at the domain root, guiding indexing crawlers.',
      fix: 'No adjustments required.'
    });
  }

  // sitemap.xml check
  if (!seo.hasSitemap) {
    recs.push({
      severity: 'improve',
      issue: 'Missing XML Sitemap',
      description: 'No active sitemap.xml file was detected at the root. Sitemaps help search engines index your pages more efficiently.',
      fix: 'Generate an XML sitemap of your site and place it at the root folder, then submit it via Google Search Console.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'XML Sitemap Active',
      description: 'An XML sitemap was detected at the website root, enabling optimal page indexing.',
      fix: 'No adjustments required.'
    });
  }

  // Title check
  if (!seo.hasTitle) {
    recs.push({
      severity: 'critical',
      issue: 'Missing Title Tag',
      description: 'No HTML <title> tag was found. Browsers cannot render document headers, and search indexers reject nameless files.',
      fix: 'Add a descriptive <title> tag between 40-60 characters.'
    });
  } else if (rawSeo.titleLength < 30 || rawSeo.titleLength > 70) {
    recs.push({
      severity: 'improve',
      issue: 'Title Tag Length Issue',
      description: `Title length is ${rawSeo.titleLength} characters. Recommended range is 40-60 characters to prevent snippet truncations.`,
      fix: 'Rewrite title to contain key brand descriptors inside standard boundaries.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Title Tag Optimized',
      description: `Page title is active and within range: "${rawSeo.title}".`,
      fix: 'No adjustments needed.'
    });
  }

  // Description check
  if (!seo.hasDescription) {
    recs.push({
      severity: 'critical',
      issue: 'Missing Meta Description',
      description: 'The site lacks a description meta tag, which search engines rely on to display descriptive search snippet previews.',
      fix: 'Create a meta description summarizing page contents between 120-160 characters.'
    });
  } else if (rawSeo.descriptionLength < 100 || rawSeo.descriptionLength > 165) {
    recs.push({
      severity: 'improve',
      issue: 'Sub-optimal Description Length',
      description: `The meta description length is ${rawSeo.descriptionLength} characters. Ideally, keep it between 120 and 160 characters.`,
      fix: 'Adjust description lengths to prevent clipping in Google search result pages.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Description Tag Active',
      description: 'Your meta description tag exists and is properly formatted.',
      fix: 'No actions needed.'
    });
  }

  // Heading tags structure
  if (seo.h1Count === 0) {
    recs.push({
      severity: 'critical',
      issue: 'Missing H1 Header',
      description: 'No H1 tags were found. Crawlers look for H1 tags to categorize the page theme.',
      fix: 'Add exactly one H1 tag summarizing the main product value proposition.'
    });
  } else if (seo.h1Count > 1) {
    recs.push({
      severity: 'improve',
      issue: 'Multiple H1 Headings',
      description: `Found ${seo.h1Count} H1 tags. This dilutes keyword focus and disrupts standard page hierarchies.`,
      fix: 'Convert extra H1 headings into H2 or H3 tags.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Valid H1 Hierarchy',
      description: 'Exactly one main H1 header is configured on the page.',
      fix: 'Ensure H2/H3 subtitles flow sequentially underneath.'
    });
  }

  // Alt Tags
  if (seo.missingAltsCount > 0) {
    recs.push({
      severity: 'improve',
      issue: 'Images Missing Alt Text',
      description: `Found ${seo.missingAltsCount} images out of ${seo.totalImages} without alternative text descriptions.`,
      fix: 'Add descriptive "alt" attributes to all images to aid screen-readers and Google image crawls.'
    });
  } else if (seo.totalImages > 0) {
    recs.push({
      severity: 'good',
      issue: 'Image Alt Tags Complete',
      description: 'All embedded images contain alternative text values.',
      fix: 'Keep up current workflow.'
    });
  }

  // Structured Data / Schema / OpenGraph check
  if (vitals && vitals.schema) {
    if (vitals.schema.status === 'poor') {
      recs.push({
        severity: 'improve',
        issue: 'Missing OpenGraph & Schema Markup',
        description: 'No OpenGraph meta tags or JSON-LD schema markup detected. Links shared on social media and Google rich search snippets will display unformatted.',
        fix: 'Add <meta property="og:title">, <meta property="og:image">, and a JSON-LD structured data block (<script type="application/ld+json">).'
      });
    } else if (vitals.schema.status === 'good') {
      recs.push({
        severity: 'good',
        issue: 'Rich Social & Schema Graphs Active',
        description: 'OpenGraph preview tags and structured data were detected, boosting social and search snippet presentation.',
        fix: 'Keep schema data updated when page content changes.'
      });
    }
  }

  return recs;
}

/**
 * Standardizes SEO properties and classifications.
 */
function evaluateSeoVitals(seo, rawSeo) {
  const titleLen = rawSeo.titleLength || 0;
  const descLen = rawSeo.descriptionLength || 0;
  const h1Count = seo.h1Count || 0;
  const totalImgs = seo.totalImages || 0;
  const missingAlts = seo.missingAltsCount || 0;
  const altCoverage = totalImgs > 0 ? Math.round(((totalImgs - missingAlts) / totalImgs) * 100) : 100;
  const hasRobots = !!seo.hasRobots;
  const hasSitemap = !!seo.hasSitemap;
  const hasSchema = !!seo.hasSchemaOrg;
  const openGraphCount = seo.openGraphCount || 0;

  // 1. Title: Good 40-60, Needs Work 25-39 or 61-75, Poor < 25 or > 75
  let titleStatus = 'good';
  if (titleLen === 0 || titleLen < 25 || titleLen > 75) titleStatus = 'poor';
  else if (titleLen < 40 || titleLen > 60) titleStatus = 'needs-improvement';

  // 2. Description: Good 120-160, Needs Work 80-119 or 161-180, Poor < 80 or > 180
  let descStatus = 'good';
  if (descLen === 0 || descLen < 80 || descLen > 180) descStatus = 'poor';
  else if (descLen < 120 || descLen > 160) descStatus = 'needs-improvement';

  // 3. H1 Heading: Good === 1, Needs Work 2-3, Poor 0 or > 3
  let h1Status = 'good';
  if (h1Count === 0 || h1Count > 3) h1Status = 'poor';
  else if (h1Count > 1) h1Status = 'needs-improvement';

  // 4. Alt Coverage: Good >= 95%, Needs Work 80-94%, Poor < 80%
  let altStatus = 'good';
  if (altCoverage < 80) altStatus = 'poor';
  else if (altCoverage < 95) altStatus = 'needs-improvement';

  // 5. Crawler Directives: Good both, Needs Work one, Poor neither
  let robotsStatus = 'good';
  let robotsDisplay = 'Robots & Sitemap Active';
  if (hasRobots && hasSitemap) {
    robotsStatus = 'good';
    robotsDisplay = 'Robots & Sitemap Active';
  } else if (hasRobots) {
    robotsStatus = 'needs-improvement';
    robotsDisplay = 'Robots Only (No Sitemap)';
  } else if (hasSitemap) {
    robotsStatus = 'needs-improvement';
    robotsDisplay = 'Sitemap Only (No Robots)';
  } else {
    robotsStatus = 'poor';
    robotsDisplay = 'Missing Directives';
  }

  // 6. Schema & Social Graph: Good schema + OG, Needs Work either, Poor none
  let schemaStatus = 'good';
  let schemaDisplay = 'Rich Schema & OG Active';
  if (hasSchema && openGraphCount > 0) {
    schemaStatus = 'good';
    schemaDisplay = `${openGraphCount} OG Tags + JSON-LD`;
  } else if (hasSchema) {
    schemaStatus = 'needs-improvement';
    schemaDisplay = 'Schema.org JSON-LD Only';
  } else if (openGraphCount > 0) {
    schemaStatus = 'needs-improvement';
    schemaDisplay = `${openGraphCount} OpenGraph Tags`;
  } else {
    schemaStatus = 'poor';
    schemaDisplay = 'No Structured Data';
  }

  return {
    title: {
      name: 'Title Tag Optimization',
      acronym: 'TITLE',
      value: titleLen,
      unit: 'chars',
      raw: titleLen,
      status: titleStatus,
      benchmark: '40 – 60 chars',
      category: 'Meta Health',
      description: 'Page title length optimized for Google search snippets without pixel truncation.'
    },
    desc: {
      name: 'Meta Description Health',
      acronym: 'DESC',
      value: descLen,
      unit: 'chars',
      raw: descLen,
      status: descStatus,
      benchmark: '120 – 160 chars',
      category: 'SERP CTR',
      description: 'Search snippet preview length to prevent clipping and maximize organic click-through.'
    },
    h1: {
      name: 'Heading Structure & H1',
      acronym: 'H1',
      value: h1Count,
      unit: 'found',
      raw: h1Count,
      status: h1Status,
      benchmark: 'Exactly 1 H1',
      category: 'Hierarchy',
      description: 'Unambiguous single primary header establishing canonical page topic focus for crawlers.'
    },
    alt: {
      name: 'Image Alt-Text Coverage',
      acronym: 'ALT',
      value: altCoverage,
      unit: '%',
      raw: altCoverage,
      status: altStatus,
      benchmark: '100% with Alt',
      category: 'Image SEO',
      description: 'Percentage of visual images with descriptive alternative text for Google Image crawls.'
    },
    robots: {
      name: 'Crawler Directives',
      acronym: 'ROBOT',
      value: robotsDisplay,
      unit: '',
      raw: (hasRobots ? 1 : 0) + (hasSitemap ? 1 : 0),
      status: robotsStatus,
      benchmark: 'Robots & Sitemap active',
      category: 'Indexation',
      description: 'Accessible robots.txt rules and sitemap.xml index for optimal search bot crawling.'
    },
    schema: {
      name: 'Structured Data & Social Graph',
      acronym: 'SCHEMA',
      value: schemaDisplay,
      unit: '',
      raw: openGraphCount + (hasSchema ? 1 : 0),
      status: schemaStatus,
      benchmark: 'OG + Schema.org active',
      category: 'Rich Snippets',
      description: 'OpenGraph previews for social sharing and JSON-LD schema markup for Google rich results.'
    }
  };
}

/**
 * Standardizes UI / UX properties and classifications.
 */
function evaluateUxVitals(ux, interactiveElements) {
  const touchTargets = typeof ux.touchTargetCompliance === 'number' ? ux.touchTargetCompliance : 92;
  const hasViewport = !!ux.hasViewport;
  const isUserScalable = ux.isUserScalable !== false;
  const overflows = ux.overflowCount || 0;
  const ctas = ux.ctaCount || 0;
  const avgSentLen = ux.avgSentenceLength || 14;

  const totalLinks = interactiveElements ? interactiveElements.filter(el => el.tag === 'A').length : 0;
  const brokenLinks = interactiveElements ? interactiveElements.filter(el => el.tag === 'A' && el.isBrokenPlaceholder).length : 0;
  const healthyLinksPercent = totalLinks > 0 ? Math.round(((totalLinks - brokenLinks) / totalLinks) * 100) : 100;

  // 1. Touch Targets: Good >= 90%, Needs Work 75-89%, Poor < 75%
  let targetStatus = 'good';
  if (touchTargets < 75) targetStatus = 'poor';
  else if (touchTargets < 90) targetStatus = 'needs-improvement';

  // 2. Viewport: Good hasViewport && isUserScalable, Needs Work hasViewport, Poor missing
  let viewportStatus = 'good';
  let viewportDisplay = 'Responsive & Scalable';
  if (hasViewport && isUserScalable) {
    viewportStatus = 'good';
    viewportDisplay = 'Responsive & Scalable';
  } else if (hasViewport) {
    viewportStatus = 'needs-improvement';
    viewportDisplay = 'Zoom Locked (WCAG issue)';
  } else {
    viewportStatus = 'poor';
    viewportDisplay = 'Missing Viewport';
  }

  // 3. Overflow: Good 0, Needs Work 1-2, Poor > 2
  let overflowStatus = 'good';
  if (overflows > 2) overflowStatus = 'poor';
  else if (overflows > 0) overflowStatus = 'needs-improvement';

  // 4. CTA: Good >= 2, Needs Work 1, Poor 0
  let ctaStatus = 'good';
  if (ctas === 0) ctaStatus = 'poor';
  else if (ctas === 1) ctaStatus = 'needs-improvement';

  // 5. Readability: Good 12-18, Needs Work 8-11 or 19-24, Poor < 8 or > 24
  let readStatus = 'good';
  if (avgSentLen < 8 || avgSentLen > 24) readStatus = 'poor';
  else if (avgSentLen < 12 || avgSentLen > 18) readStatus = 'needs-improvement';

  // 6. Links Integrity: Good >= 95%, Needs Work 80-94%, Poor < 80%
  let linksStatus = 'good';
  if (healthyLinksPercent < 80) linksStatus = 'poor';
  else if (healthyLinksPercent < 95) linksStatus = 'needs-improvement';

  return {
    targets: {
      name: 'Touch Target Sizing',
      acronym: 'TARGETS',
      value: touchTargets,
      unit: '%',
      raw: touchTargets,
      status: targetStatus,
      benchmark: '≥ 90% (≥ 48×48px)',
      category: 'Accessibility',
      description: 'Buttons and links sized for comfortable, error-free tapping on mobile touchscreens.'
    },
    viewport: {
      name: 'Mobile Viewport & Scaling',
      acronym: 'VIEWPORT',
      value: viewportDisplay,
      unit: '',
      raw: hasViewport ? 1 : 0,
      status: viewportStatus,
      benchmark: 'Fluid & Scalable',
      category: 'Responsiveness',
      description: 'Ensures fluid layout scaling across mobile viewports without disabling user pinch-to-zoom.'
    },
    overflow: {
      name: 'Layout Overflow Stability',
      acronym: 'OVERFLOW',
      value: overflows,
      unit: 'spills',
      raw: overflows,
      status: overflowStatus,
      benchmark: '0 horizontal spills',
      category: 'Visual Polish',
      description: 'Eliminates unexpected horizontal scrollbars and elements overflowing phone screens.'
    },
    cta: {
      name: 'Call-To-Action Prominence',
      acronym: 'CTA',
      value: ctas,
      unit: 'actions',
      raw: ctas,
      status: ctaStatus,
      benchmark: '≥ 1 clear action',
      category: 'Conversion',
      description: 'Validates clear, actionable buttons guiding visitors along primary conversion pathways.'
    },
    read: {
      name: 'Content Readability',
      acronym: 'READ',
      value: avgSentLen,
      unit: 'words/sent',
      raw: avgSentLen,
      status: readStatus,
      benchmark: '12 – 18 words / sent',
      category: 'Cognitive Load',
      description: 'Average sentence length and cognitive flow optimized for rapid visual scanning.'
    },
    links: {
      name: 'Link & Navigation Health',
      acronym: 'LINKS',
      value: healthyLinksPercent,
      unit: '% active',
      raw: healthyLinksPercent,
      status: linksStatus,
      benchmark: '0 broken / placeholder',
      category: 'Navigation',
      description: 'Ensures navigation paths lead to valid URLs rather than empty or unlinked placeholder stubs.'
    }
  };
}

module.exports = {
  runScan
};
