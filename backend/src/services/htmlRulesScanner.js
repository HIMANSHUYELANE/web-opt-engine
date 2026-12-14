const axios = require('axios');
const cheerio = require('cheerio');
const { detectTechStack } = require('../utils/techStackDetector');
const { isSafeUrl } = require('../utils/ssrfValidator');

/**
 * Runs rule-based static analysis directly on the page HTML.
 * Used for detailed structure verification and fallback.
 * @param {string} url 
 * @returns {Promise<object>}
 */
async function runHtmlRulesScan(url) {
  console.log(`[HtmlRulesScanner] Executing static analysis for ${url}`);
  const startTime = Date.now();

  try {
    let response;
    let attempts = 0;
    const maxAttempts = 3;
    let backoffDelay = 1000;

    while (attempts < maxAttempts) {
      try {
        attempts++;
        response = await axios.get(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br'
          },
          timeout: 15000 // 15 seconds
        });
        break; // Success! Break out of the retry loop.
      } catch (err) {
        const isRateLimit = err.response && err.response.status === 429;
        if (isRateLimit && attempts < maxAttempts) {
          console.warn(`[HtmlRulesScanner] Hit 429 Rate Limit for ${url}. Retrying attempt ${attempts}/${maxAttempts} after ${backoffDelay}ms...`);
          await new Promise(resolve => setTimeout(resolve, backoffDelay));
          backoffDelay *= 2; // exponential backoff
        } else {
          throw err; // throw non-429 errors, or rate limits when attempts are exhausted
        }
      }
    }

    const responseTimeMs = Date.now() - startTime;
    const html = response.data;
    if (typeof html !== 'string') {
      throw new Error('Response is not HTML text.');
    }

    const $ = cheerio.load(html);
    const basePageSize = Buffer.byteLength(html, 'utf8');

    // 1. Performance - Script, Stylesheet and Image counts
    const scripts = $('script[src]').length;
    const styles = $('link[rel="stylesheet"]').length;
    const images = $('img[src]').length;
    const assetCount = scripts + styles + images;
    
    // Estimate size based on count if PageSpeed fails (fallback assumption: 20KB per script/css/img + base HTML)
    const estimatedBytes = basePageSize + (assetCount * 20000);

    // 2. UX Analyzer
    // Call-To-Action (CTA) Detection
    const ctas = [];
    const ctaKeywords = [
      /sign\s*up/i, /register/i, /join/i, /subscribe/i, /get\s*started/i,
      /buy/i, /purchase/i, /add\s*to\s*cart/i, /try\s*free/i, /contact\s*us/i,
      /download/i, /login/i, /sign\s*in/i, /book\s*now/i, /learn\s*more/i
    ];

    $('a, button, input[type="submit"], input[type="button"]').each((_, el) => {
      const $el = $(el);
      const text = ($el.text().trim() || $el.val()?.trim() || '').replace(/\s+/g, ' ');
      if (text.length > 0 && text.length < 30) {
        for (const kw of ctaKeywords) {
          if (kw.test(text)) {
            ctas.push({ text, element: el.name || 'input' });
            break;
          }
        }
      }
    });

    // Mobile Viewport Check
    const viewportMeta = $('meta[name="viewport"]');
    const hasViewport = viewportMeta.length > 0;
    const viewportContent = viewportMeta.attr('content')?.trim() || '';
    const isUserScalable = !viewportContent.includes('user-scalable=no') && !viewportContent.includes('maximum-scale=1');

    // Readability Check
    // Strip scripts, styles, metadata and get clean text body
    const clone = $('body').clone();
    clone.find('script, style, noscript, iframe, svg, header, footer, nav').remove();
    const textContent = clone.text().replace(/\s+/g, ' ').trim();
    
    const sentences = textContent.split(/[.!?]+/).filter(s => s.trim().length > 3);
    const words = textContent.split(/\s+/).filter(w => w.length > 1);

    const sentenceCount = sentences.length || 1;
    const wordCount = words.length || 1;
    const avgSentenceLength = Math.round(wordCount / sentenceCount);

    // 3. SEO Analyzer
    // Meta Tags Check
    const title = $('title').text().trim() || '';
    const description = $('meta[name="description"]').attr('content')?.trim() || '';
    const keywords = $('meta[name="keywords"]').attr('content')?.trim() || '';
    const canonicalUrl = $('link[rel="canonical"]').attr('href')?.trim() || '';
    const hasCanonical = canonicalUrl.length > 0;

    // Structured Data & Social Meta (OpenGraph, Twitter Cards, Schema.org JSON-LD)
    const openGraphCount = $('meta[property^="og:"]').length;
    const hasOpenGraphTitle = !!$('meta[property="og:title"]').attr('content');
    const hasOpenGraphImage = !!$('meta[property="og:image"]').attr('content');
    const hasTwitterCard = $('meta[name^="twitter:"]').length > 0;
    const hasSchemaOrg = $('script[type="application/ld+json"]').length > 0;

    // Headings Structure
    const h1s = [];
    $('h1').each((_, el) => {
      h1s.push($(el).text().trim().replace(/\s+/g, ' '));
    });
    const h2Count = $('h2').length;
    const h3Count = $('h3').length;

    // Image alt validation
    const totalImages = $('img').length;
    let missingAlts = 0;
    $('img').each((_, el) => {
      const alt = $(el).attr('alt');
      if (alt === undefined || alt === null || alt.trim() === '') {
        missingAlts++;
      }
    });

    // 4. Clickable / Interactive Elements Detector
    const interactiveElements = [];
    $('a, button, input[type="button"], input[type="submit"], [role="button"], [onclick]').each((_, el) => {
      if (interactiveElements.length >= 100) return false; // Break Cheerio loop to prevent db bloat
      
      const $el = $(el);
      const tag = el.name || '';
      const text = ($el.text().trim() || $el.attr('aria-label')?.trim() || $el.attr('value')?.trim() || $el.attr('title')?.trim() || '').replace(/\s+/g, ' ');
      const label = text.length > 50 ? text.substring(0, 47) + '...' : text || 'Unlabeled';
      const target = $el.attr('href')?.trim() || $el.attr('onclick')?.trim() || '';
      
      let category = 'Placeholder / Broken Link';
      let isBrokenPlaceholder = false;
      
      if (tag === 'a') {
        const isPlaceholder = !target || target.startsWith('#') || target.startsWith('javascript:');
        if (isPlaceholder) {
          category = 'Placeholder / Broken Link';
          isBrokenPlaceholder = true;
        } else {
          category = 'Navigation Link';
        }
      } else if (tag === 'button' || $el.attr('type') === 'button' || $el.attr('type') === 'submit' || $el.attr('role') === 'button') {
        category = 'Interactive Button';
      } else if ($el.attr('onclick')) {
        category = 'Interactive Button';
      }
      
      const isEmptyLabel = !text;
      const elementId = $el.attr('id') ? `#${$el.attr('id')}` : '';
      const elementClass = $el.attr('class') ? `.${$el.attr('class').split(/\s+/)[0]}` : '';
      const selector = `${tag}${elementId}${elementClass || ''}`.substring(0, 40);

      const outerHtml = $.html($el) || '';
      const codeSnippet = outerHtml.length > 250 ? outerHtml.substring(0, 247) + '...' : outerHtml;

      interactiveElements.push({
        label,
        tag: tag.toUpperCase(),
        target: target || 'none',
        category,
        selector,
        codeSnippet,
        isEmptyLabel,
        isBrokenPlaceholder,
        isVisible: false
      });
    });

    // Robots.txt & Sitemap.xml existence + content checks
    let hasRobots = false;
    let hasSitemap = false;
    let robotsTxtContent = '';
    let sitemapXmlContent = '';

    try {
      const robotsUrl = new URL('/robots.txt', url).href;
      const robotsSafety = await isSafeUrl(robotsUrl);
      if (robotsSafety.safe) {
        const robotsRes = await axios.get(robotsUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          timeout: 4000,
          maxContentLength: 200 * 1024,
          validateStatus: (status) => status === 200
        });
        if (typeof robotsRes.data === 'string') {
          hasRobots = true;
          robotsTxtContent = robotsRes.data.slice(0, 150000);
        }
      }
    } catch (_) {}

    try {
      const sitemapUrl = new URL('/sitemap.xml', url).href;
      const sitemapSafety = await isSafeUrl(sitemapUrl);
      if (sitemapSafety.safe) {
        const sitemapRes = await axios.get(sitemapUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          timeout: 4000,
          maxContentLength: 400 * 1024,
          validateStatus: (status) => status === 200
        });
        if (typeof sitemapRes.data === 'string' && /<(?:urlset|sitemapindex)\b/i.test(sitemapRes.data)) {
          hasSitemap = true;
          sitemapXmlContent = sitemapRes.data.slice(0, 250000);
        } else if (sitemapRes.status === 200) {
          hasSitemap = true;
        }
      }
    } catch (_) {}

    const techStack = detectTechStack($, html);

    return {
      success: true,
      html,
      responseHeaders: response.headers || {},
      finalUrl: response.request?.res?.responseUrl || url,
      robotsTxtContent,
      sitemapXmlContent,
      htmlContentSize: basePageSize,
      responseTimeMs,
      techStack,
      assets: {
        scripts,
        stylesheets: styles,
        images,
        totalCount: assetCount,
        estimatedTotalSize: estimatedBytes
      },
      ux: {
        hasViewport,
        viewportContent,
        isUserScalable,
        ctas,
        ctaCount: ctas.length,
        avgSentenceLength,
        wordCount,
        sentenceCount,
        interactiveElements
      },
      seo: {
        title,
        titleLength: title.length,
        description,
        descriptionLength: description.length,
        hasKeywords: keywords.length > 0,
        canonicalUrl,
        hasCanonical,
        openGraphCount,
        hasOpenGraphTitle,
        hasOpenGraphImage,
        hasTwitterCard,
        hasSchemaOrg,
        h1s,
        h1Count: h1s.length,
        h2Count,
        h3Count,
        totalImages,
        imagesMissingAlt: missingAlts,
        hasRobots,
        hasSitemap
      }
    };
  } catch (error) {
    console.error(`[HtmlRulesScanner] Static analysis failed: ${error.message}`);
    return {
      success: false,
      error: error.message
    };
  }
}

module.exports = {
  runHtmlRulesScan
};
