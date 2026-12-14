/**
 * Tech Stack Detector Utility
 * Analyzes HTML content and DOM structure using Cheerio and regex rules
 * to detect technologies used on the target website.
 */

const TECH_RULES = [
  // 1. CMS / Platforms
  {
    name: 'Shopify',
    category: 'CMS / E-Commerce',
    description: 'Cloud-based e-commerce platform for online stores and retail point-of-sale systems.',
    website: 'https://shopify.com',
    detect: ($, html) => {
      return (
        html.includes('cdn.shopify.com') ||
        html.includes('shopify-pay') ||
        html.includes('Shopify.shop') ||
        html.includes('shopify-checkout') ||
        $('script[src*="shopify"]').length > 0 ||
        $('link[href*="shopify"]').length > 0
      );
    }
  },
  {
    name: 'Wix',
    category: 'CMS / Page Builder',
    description: 'Cloud-based web development platform allowing users to create HTML5 websites.',
    website: 'https://wix.com',
    detect: ($, html) => {
      const generator = $('meta[name="generator"]').attr('content')?.toLowerCase() || '';
      return (
        generator.includes('wix') ||
        html.includes('wix-image') ||
        html.includes('wix-ads') ||
        html.includes('static.wixstatic.com') ||
        $('link[href*="wix"]').length > 0
      );
    }
  },
  {
    name: 'WordPress',
    category: 'CMS / Blog',
    description: 'Open-source publishing system and content management system powering over 40% of the web.',
    website: 'https://wordpress.org',
    detect: ($, html) => {
      const generator = $('meta[name="generator"]').attr('content')?.toLowerCase() || '';
      return (
        generator.includes('wordpress') ||
        html.includes('/wp-content/') ||
        html.includes('/wp-includes/')
      );
    }
  },
  {
    name: 'Squarespace',
    category: 'CMS / Page Builder',
    description: 'SaaS-based content management system, website builder, and blogging platform.',
    website: 'https://squarespace.com',
    detect: ($, html) => {
      const generator = $('meta[name="generator"]').attr('content')?.toLowerCase() || '';
      return (
        generator.includes('squarespace') ||
        html.includes('static1.squarespace.com') ||
        html.includes('squarespace-headers')
      );
    }
  },
  {
    name: 'Webflow',
    category: 'CMS / Page Builder',
    description: 'SaaS platform for website building that outputs production-ready HTML, CSS, and JS.',
    website: 'https://webflow.com',
    detect: ($, html) => {
      const generator = $('meta[name="generator"]').attr('content')?.toLowerCase() || '';
      return (
        generator.includes('webflow') ||
        $('html').attr('data-wf-page') !== undefined ||
        $('html').attr('data-wf-site') !== undefined
      );
    }
  },

  // 2. Frameworks & Libraries
  {
    name: 'Next.js',
    category: 'Framework',
    description: 'React-based production framework offering SSR, static generation, and routing.',
    website: 'https://nextjs.org',
    detect: ($, html) => {
      return (
        $('#__next').length > 0 ||
        html.includes('/_next/static/') ||
        $('script[id="__NEXT_DATA__"]').length > 0
      );
    }
  },
  {
    name: 'React',
    category: 'UI Library',
    description: 'Component-driven user interface library developed by Meta.',
    website: 'https://react.dev',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('react-dom') ||
        html.includes('react.production') ||
        html.includes('react.development') ||
        $('#__next').length > 0 || // Next.js implies React
        html.includes('data-reactroot') ||
        html.includes('_reactListeners') ||
        !!browserGlobals?.hasReactFiber
      );
    }
  },
  {
    name: 'Nuxt.js',
    category: 'Framework',
    description: 'Vue.js-based framework for server-side rendering and static web apps.',
    website: 'https://nuxt.com',
    detect: ($, html) => {
      return (
        $('#__nuxt').length > 0 ||
        html.includes('window.__NUXT__')
      );
    }
  },
  {
    name: 'Vue.js',
    category: 'UI Library',
    description: 'Progressive Javascript framework for building user interfaces.',
    website: 'https://vuejs.org',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('vue.global') ||
        html.includes('vue.runtime') ||
        html.includes('vue.production') ||
        $('#__nuxt').length > 0 || // Nuxt implies Vue
        html.includes('data-v-') ||
        !!browserGlobals?.hasVueApp
      );
    }
  },
  {
    name: 'Angular',
    category: 'Framework',
    description: 'TypeScript-based web application framework led by Google.',
    website: 'https://angular.dev',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('ng-version') ||
        html.includes('ng-reflect') ||
        $('[ng-version]').length > 0 ||
        !!browserGlobals?.hasAngularContext
      );
    }
  },
  {
    name: 'GSAP (GreenSock)',
    category: 'Animation Library',
    description: 'High-performance Javascript animation library for modern web design interactions.',
    website: 'https://greensock.com/gsap',
    detect: ($, html) => {
      return (
        html.includes('gsap') ||
        html.includes('ScrollTrigger') ||
        html.includes('TweenMax') ||
        html.includes('TweenLite') ||
        html.includes('TimelineMax') ||
        html.includes('TimelineLite') ||
        $('script[src*="gsap"]').length > 0
      );
    }
  },
  {
    name: 'Framer Motion',
    category: 'Animation Library',
    description: 'Production-ready motion library for React.',
    website: 'https://framer.com/motion',
    detect: ($, html) => {
      return (
        html.includes('framer-motion') ||
        html.includes('data-framer-')
      );
    }
  },

  // 3. Analytics & Pixels
  {
    name: 'Meta Pixel (Facebook Pixel)',
    category: 'Tracking & Ads',
    description: 'Analytics tool to measure advertising effectiveness by tracking actions taken on a site.',
    website: 'https://meta.com',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('connect.facebook.net') ||
        html.includes('fbq(') ||
        html.includes('fbevents.js') ||
        html.includes('facebook.com/tr?') ||
        !!browserGlobals?.hasFbq
      );
    }
  },
  {
    name: 'Google Analytics',
    category: 'Analytics',
    description: 'Web analytics service offered by Google to track and report website traffic.',
    website: 'https://analytics.google.com',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('google-analytics.com') ||
        html.includes('gtag(') ||
        html.includes('ga.js') ||
        html.includes('analytics.js') ||
        html.includes('googletagmanager.com/gtag/') ||
        !!browserGlobals?.hasGtag
      );
    }
  },
  {
    name: 'Google Tag Manager',
    category: 'Tag Management',
    description: 'Tag management system created by Google to easily update tracking scripts and pixels.',
    website: 'https://tagmanager.google.com',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('googletagmanager.com/gtm.js') ||
        html.includes('GTM-') ||
        !!browserGlobals?.hasGtm
      );
    }
  },
  {
    name: 'Hotjar',
    category: 'UX Analytics',
    description: 'Behavior analytics and user feedback service that visualizes click behavior via heatmaps.',
    website: 'https://hotjar.com',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('static.hotjar.com') ||
        html.includes('hj(') ||
        html.includes('hjSiteSettings') ||
        !!browserGlobals?.hasHj
      );
    }
  },
  {
    name: 'TikTok Pixel',
    category: 'Tracking & Ads',
    description: 'Tracking code block to monitor conversions and user paths for TikTok ad campaigns.',
    website: 'https://tiktok.com',
    detect: ($, html, browserGlobals) => {
      return (
        html.includes('analytics.tiktok.com') ||
        html.includes('ttq(') ||
        !!browserGlobals?.hasTtq
      );
    }
  },

  // 4. Common Client Libraries & Infrastructure
  {
    name: 'jQuery',
    category: 'JS Library',
    description: 'Fast, small, and feature-rich JavaScript library for DOM manipulation and event handling.',
    website: 'https://jquery.com',
    detect: ($, html, browserGlobals) => {
      return (
        $('script[src*="jquery"]').length > 0 ||
        !!browserGlobals?.versions?.jquery
      );
    }
  },
  {
    name: 'Bootstrap',
    category: 'CSS / UI Framework',
    description: 'Popular responsive front-end toolkit with prebuilt components and grid system.',
    website: 'https://getbootstrap.com',
    detect: ($, html, browserGlobals) => {
      return (
        $('link[href*="bootstrap"], script[src*="bootstrap"]').length > 0 ||
        !!browserGlobals?.versions?.bootstrap
      );
    }
  },
  {
    name: 'Lodash',
    category: 'JS Utility',
    description: 'Modern JavaScript utility library delivering modularity, performance, and helpers.',
    website: 'https://lodash.com',
    detect: ($, html, browserGlobals) => {
      return (
        $('script[src*="lodash"]').length > 0 ||
        !!browserGlobals?.versions?.lodash
      );
    }
  },
  {
    name: 'Moment.js',
    category: 'JS Utility',
    description: 'Legacy date and time parsing, validation, and formatting library (maintenance mode).',
    website: 'https://momentjs.com',
    detect: ($, html, browserGlobals) => {
      return (
        $('script[src*="moment"]').length > 0 ||
        !!browserGlobals?.versions?.moment
      );
    }
  },
  {
    name: 'Tailwind CSS',
    category: 'CSS / UI Framework',
    description: 'Utility-first CSS framework for rapidly building custom user interfaces.',
    website: 'https://tailwindcss.com',
    detect: ($, html) => {
      return (
        html.includes('cdn.tailwindcss.com') ||
        $('script[src*="tailwindcss"]').length > 0 ||
        /class="[^"]*\b(?:flex|grid|bg-[a-z]+-\d{2,3}|text-[a-z]+-\d{2,3})\b[^"]*"/.test(html)
      );
    }
  }
];

/**
 * Detects the technologies used on a web page.
 * @param {object} $ - Cheerio loaded document instance
 * @param {string} html - Raw HTML source code string
 * @param {object} browserGlobals - Optional object of browser environment globals (e.g. from Puppeteer)
 * @returns {Array<{name: string, category: string, description: string, website: string}>}
 */
function detectTechStack($, html, browserGlobals = {}) {
  if (!html || typeof html !== 'string') return [];
  
  const detected = [];
  
  for (const rule of TECH_RULES) {
    try {
      if (rule.detect($, html, browserGlobals)) {
        detected.push({
          name: rule.name,
          category: rule.category,
          description: rule.description,
          website: rule.website
        });
      }
    } catch (err) {
      console.error(`[TechStackDetector] Error running rule for ${rule.name}:`, err.message);
    }
  }
  
  return detected;
}

/**
 * Merges version & CVE audit results into detected tech stack items,
 * and appends any additional versioned packages detected (e.g. nginx, PHP, DOMPurify).
 * @param {Array} techStack
 * @param {Array} auditedPackages
 * @returns {Array}
 */
function enrichTechStackWithVersions(techStack = [], auditedPackages = []) {
  const pkgByName = new Map();
  auditedPackages.forEach(p => pkgByName.set(p.name.toLowerCase(), p));

  const enriched = techStack.map(tech => {
    const match = pkgByName.get(tech.name.toLowerCase());
    if (!match) return tech;
    return {
      ...tech,
      version: match.detectedVersion,
      latestVersion: match.latestVersion,
      updateStatus: match.updateStatus,
      advisoriesCount: match.advisories?.length || 0,
      advisories: match.advisories || [],
      deprecatedNote: match.deprecatedNote || null
    };
  });

  const existingNames = new Set(enriched.map(t => t.name.toLowerCase()));
  for (const pkg of auditedPackages) {
    if (!existingNames.has(pkg.name.toLowerCase())) {
      enriched.push({
        name: pkg.name,
        category: pkg.category || 'Dependency',
        description: `Detected via ${pkg.source}.`,
        website: pkg.key === 'nginx' ? 'https://nginx.org'
          : pkg.key === 'apache' ? 'https://httpd.apache.org'
          : pkg.key === 'php' ? 'https://www.php.net'
          : `https://www.npmjs.com/package/${pkg.key}`,
        version: pkg.detectedVersion,
        latestVersion: pkg.latestVersion,
        updateStatus: pkg.updateStatus,
        advisoriesCount: pkg.advisories?.length || 0,
        advisories: pkg.advisories || [],
        deprecatedNote: pkg.deprecatedNote || null
      });
    }
  }

  return enriched;
}

module.exports = {
  detectTechStack,
  enrichTechStackWithVersions
};
