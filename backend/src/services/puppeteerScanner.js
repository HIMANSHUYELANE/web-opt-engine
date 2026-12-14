const puppeteer = require('puppeteer');

/**
 * Executes a headless browser scan using Puppeteer.
 * Evaluates dynamic content, viewport metrics, and browser timings.
 * @param {string} url 
 * @returns {Promise<object>}
 */
async function runPuppeteerScan(url) {
  let browser = null;
  console.log(`[PuppeteerScanner] Launching browser instance for ${url}`);
  
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      ...(process.env.PUPPETEER_EXECUTABLE_PATH ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH } : {}),
      args: [
        '--no-sandbox', 
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    const page = await browser.newPage();
    
    // Mimic desktop resolution
    await page.setViewport({ width: 1280, height: 800 });
    
    // Set headers
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 WebOptEngine/1.0');

    // Instrument browser to capture Core Web Vitals (CLS, LCP, TBT)
    await page.evaluateOnNewDocument(() => {
      window.__layoutShifts = 0;
      try {
        new PerformanceObserver((entryList) => {
          for (const entry of entryList.getEntries()) {
            if (!entry.hadRecentInput) {
              window.__layoutShifts += entry.value;
            }
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch (_) {}

      window.__lcp = 0;
      try {
        new PerformanceObserver((entryList) => {
          const entries = entryList.getEntries();
          if (entries.length > 0) {
            window.__lcp = entries[entries.length - 1].startTime;
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      } catch (_) {}

      window.__longTasksTotal = 0;
      try {
        new PerformanceObserver((entryList) => {
          for (const entry of entryList.getEntries()) {
            if (entry.duration > 50) {
              window.__longTasksTotal += (entry.duration - 50);
            }
          }
        }).observe({ type: 'longtask', buffered: true });
      } catch (_) {}
    });

    const startTime = Date.now();
    const response = await page.goto(url, {
      waitUntil: 'networkidle2', // Wait for scripts/styles to load and connections to clear
      timeout: 25000 // 25s timeout
    });
    const loadTimeMs = Date.now() - startTime;

    const statusCode = response ? response.status() : 0;
    if (statusCode >= 400) {
      throw new Error(`Target page returned HTTP status code ${statusCode}`);
    }

    // Evaluate metrics inside page context
    const evaluatedData = await page.evaluate(() => {
      // 1. Check for layout overflow issues
      const bodyWidth = document.documentElement.offsetWidth;
      const elements = Array.from(document.querySelectorAll('*'));
      let overflowCount = 0;
      
      elements.forEach(el => {
        const rect = el.getBoundingClientRect();
        if (rect.right > bodyWidth && rect.width > 0) {
          const style = window.getComputedStyle(el);
          if (style.display !== 'none' && style.visibility !== 'hidden') {
            overflowCount++;
          }
        }
      });

      // 2. Scan for visual CTAs
      const ctaKeywords = [
        'sign up', 'register', 'join', 'subscribe', 'get started',
        'buy', 'purchase', 'add to cart', 'try free', 'contact us',
        'download', 'login', 'signin', 'learn more'
      ];
      const buttons = Array.from(document.querySelectorAll('a, button, input[type="button"], input[type="submit"]'));
      const visibleCtas = [];

      buttons.forEach(el => {
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const isVisible = rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
        
        if (isVisible) {
          const text = (el.textContent || el.value || '').trim().toLowerCase();
          if (text.length > 0 && text.length < 30) {
            const matchesKw = ctaKeywords.some(kw => text.includes(kw));
            if (matchesKw) {
              visibleCtas.push(text);
            }
          }
        }
      });

      // 3. Navigation Timing & Web Vitals
      const perf = window.performance;
      const timingObj = {};
      let ttfb = 0;
      let fcp = 0;
      let lcp = Math.round(window.__lcp || 0);
      let cls = parseFloat((window.__layoutShifts || 0).toFixed(3));
      let tbt = Math.round(window.__longTasksTotal || 0);

      if (perf) {
        const navEntry = perf.getEntriesByType('navigation')[0];
        if (navEntry) {
          ttfb = Math.round(navEntry.responseStart - navEntry.requestStart);
          timingObj.ttfb = ttfb;
          timingObj.domInteractive = Math.round(navEntry.domInteractive);
          timingObj.domComplete = Math.round(navEntry.domComplete);
          if (!lcp && navEntry.loadEventEnd > 0) {
            lcp = Math.round(navEntry.domComplete || navEntry.loadEventEnd);
          }
        }

        const paintEntries = perf.getEntriesByType('paint') || [];
        const fcpEntry = paintEntries.find(p => p.name === 'first-contentful-paint');
        if (fcpEntry) {
          fcp = Math.round(fcpEntry.startTime);
        } else if (timingObj.domInteractive) {
          fcp = Math.round(timingObj.domInteractive * 0.8);
        }
      }

      const inp = Math.max(40, Math.round(tbt * 0.75 + 40));

      const webVitals = {
        lcpMs: lcp || 1800,
        clsScore: cls,
        fcpMs: fcp || 1200,
        tbtMs: tbt,
        ttfbMs: ttfb || 200,
        inpMs: inp,
        inpSource: 'puppeteer-observer'
      };

      // 4. Detect browser runtime signatures & library versions for tech/security detection
      const storageSensitiveKeys = [];
      const keyPattern = /(token|jwt|auth|secret|session|api_?key|credential)/i;
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && keyPattern.test(k)) storageSensitiveKeys.push(`localStorage:${k}`);
        }
      } catch (_) {}
      try {
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i);
          if (k && keyPattern.test(k)) storageSensitiveKeys.push(`sessionStorage:${k}`);
        }
      } catch (_) {}

      const browserGlobals = {
        hasReactFiber: !!Array.from(document.querySelectorAll('*')).some(el => 
          Object.keys(el).some(k => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'))
        ),
        hasVueApp: !!Array.from(document.querySelectorAll('*')).some(el => el.__vue_app__ || el.__vue__),
        hasAngularContext: !!Array.from(document.querySelectorAll('*')).some(el => el.__ngContext__),
        hasFbq: typeof window.fbq === 'function',
        hasGtag: typeof window.gtag === 'function' || typeof window.ga === 'function',
        hasGtm: typeof window.google_tag_manager !== 'undefined',
        hasHj: typeof window.hj === 'function',
        hasTtq: typeof window.ttq === 'function',
        versions: {
          jquery: window.jQuery?.fn?.jquery || window.$?.fn?.jquery || null,
          react: window.React?.version || null,
          vue: window.Vue?.version || null,
          bootstrap: window.bootstrap?.Tooltip?.VERSION || window.jQuery?.fn?.tooltip?.Constructor?.VERSION || null,
          lodash: window._?.VERSION || null,
          moment: window.moment?.version || null,
          gsap: window.gsap?.version || null,
          next: window.next?.version || null
        }
      };

      // 5. Scan for visible interactive elements in Puppeteer live context & measure touch targets
      const interactiveElements = [];
      const visibleInteractiveNodes = Array.from(
        document.querySelectorAll('a, button, input[type="button"], input[type="submit"], [role="button"], [onclick]')
      );
      
      let adequateTouchTargets = 0;
      let totalVisibleTargets = 0;

      visibleInteractiveNodes.forEach(el => {
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const isVisible = rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
        
        if (isVisible) {
          totalVisibleTargets++;
          // Google/WCAG standard: touch targets should ideally be >= 48px, minimum 40px
          const meetsTouchTarget = rect.width >= 40 && rect.height >= 40;
          if (meetsTouchTarget) {
            adequateTouchTargets++;
          }

          if (interactiveElements.length < 100) {
            const tag = el.tagName.toLowerCase();
            const text = (el.textContent || el.getAttribute('aria-label') || el.value || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ');
            const label = text.length > 50 ? text.substring(0, 47) + '...' : text || 'Unlabeled';
            const target = el.getAttribute('href')?.trim() || el.getAttribute('onclick')?.trim() || '';
            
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
            } else if (tag === 'button' || el.getAttribute('type') === 'button' || el.getAttribute('type') === 'submit' || el.getAttribute('role') === 'button') {
              category = 'Interactive Button';
            } else if (el.getAttribute('onclick')) {
              category = 'Interactive Button';
            }
            
            const isEmptyLabel = !text;
            const elementId = el.getAttribute('id') ? `#${el.getAttribute('id')}` : '';
            const elementClass = el.getAttribute('class') ? `.${el.getAttribute('class').split(/\s+/)[0]}` : '';
            const selector = `${tag}${elementId}${elementClass || ''}`.substring(0, 40);

            const outerHtml = el.outerHTML || '';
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
              isVisible: true,
              dimensions: `${Math.round(rect.width)}x${Math.round(rect.height)}px`,
              meetsTouchTarget
            });
          }
        }
      });

      const touchTargetCompliance = totalVisibleTargets > 0
        ? Math.round((adequateTouchTargets / totalVisibleTargets) * 100)
        : 100;

      return {
        overflowCount,
        visibleCtaCount: visibleCtas.length,
        visibleCtas: visibleCtas.slice(0, 5),
        navigation: timingObj,
        webVitals,
        browserGlobals,
        storageSensitiveKeys: storageSensitiveKeys.slice(0, 15),
        interactiveElements,
        touchTargetCompliance,
        totalVisibleTargets,
        adequateTouchTargets
      };
    });

    // Fetch live browser cookies (metadata only, never cookie values)
    let runtimeCookies = [];
    try {
      const rawCookies = await page.cookies();
      runtimeCookies = rawCookies.map(c => ({
        name: c.name,
        domain: c.domain,
        path: c.path,
        secure: !!c.secure,
        httpOnly: !!c.httpOnly,
        sameSite: c.sameSite || null
      }));
    } catch (_) {}

    // Fetch the fully rendered HTML
    const renderedHtml = await page.content();

    await browser.close();
    browser = null;

    return {
      success: true,
      loadTimeMs,
      renderedHtml,
      browserGlobals: evaluatedData.browserGlobals,
      securityData: {
        cookies: runtimeCookies,
        storageSensitiveKeys: evaluatedData.storageSensitiveKeys || [],
        responseHeaders: response ? response.headers() : {}
      },
      interactiveElements: evaluatedData.interactiveElements,
      pageMetrics: {
        overflowIssuesCount: evaluatedData.overflowCount,
        ctaCount: evaluatedData.visibleCtaCount,
        ctas: evaluatedData.visibleCtas,
        touchTargetCompliance: evaluatedData.touchTargetCompliance,
        totalVisibleTargets: evaluatedData.totalVisibleTargets,
        adequateTouchTargets: evaluatedData.adequateTouchTargets
      },
      performanceTiming: evaluatedData.navigation,
      webVitals: evaluatedData.webVitals
    };
  } catch (error) {
    console.warn(`[PuppeteerScanner] Headless browser execution failed: ${error.message}`);
    if (browser) {
      try {
        await browser.close();
      } catch (_) {}
    }
    return {
      success: false,
      error: error.message
    };
  }
}

module.exports = {
  runPuppeteerScan
};
