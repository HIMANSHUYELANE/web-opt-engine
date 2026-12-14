const axios = require('axios');

/**
 * Curated catalog of common web libraries, frameworks, CMS platforms, and server runtimes
 * with latest recommended versions, EOL baselines, and well-known CVE advisories.
 * Live OSV.dev batch queries enrich npm packages when network access is available.
 */
const PACKAGE_CATALOG = {
  jquery: {
    displayName: 'jQuery',
    category: 'JS Library',
    npmPackage: 'jquery',
    latestVersion: '3.7.1',
    minRecommendedVersion: '3.7.0',
    advisories: [
      {
        belowVersion: '3.5.0',
        id: 'CVE-2020-11022',
        severity: 'high',
        summary: 'XSS vulnerability in jQuery htmlPrefilter when processing untrusted HTML.'
      },
      {
        belowVersion: '3.4.0',
        id: 'CVE-2019-11358',
        severity: 'medium',
        summary: 'Prototype pollution in jQuery.extend(true, ...).'
      },
      {
        belowVersion: '3.0.0',
        id: 'CVE-2015-9251',
        severity: 'medium',
        summary: 'Cross-domain Ajax execution XSS when Content-Type is text/javascript.'
      }
    ]
  },
  'jquery-ui': {
    displayName: 'jQuery UI',
    category: 'UI Library',
    npmPackage: 'jquery-ui',
    latestVersion: '1.14.1',
    minRecommendedVersion: '1.13.2',
    advisories: [
      {
        belowVersion: '1.13.0',
        id: 'CVE-2021-41184',
        severity: 'medium',
        summary: 'XSS in .position() `of` option and Datepicker altField/text options (CVE-2021-41182/41183/41184).'
      }
    ]
  },
  bootstrap: {
    displayName: 'Bootstrap',
    category: 'CSS / UI Framework',
    npmPackage: 'bootstrap',
    latestVersion: '5.3.3',
    minRecommendedVersion: '5.3.0',
    eolBelow: '5.0.0',
    advisories: [
      {
        belowVersion: '3.4.1',
        id: 'CVE-2019-8331',
        severity: 'medium',
        summary: 'XSS in Bootstrap 3.x tooltip and popover data-template attribute.'
      },
      {
        minVersion: '4.0.0',
        belowVersion: '4.3.1',
        id: 'CVE-2019-8331',
        severity: 'medium',
        summary: 'XSS in Bootstrap 4.x tooltip and popover data-template attribute.'
      }
    ]
  },
  lodash: {
    displayName: 'Lodash',
    category: 'JS Utility',
    npmPackage: 'lodash',
    latestVersion: '4.17.21',
    minRecommendedVersion: '4.17.21',
    advisories: [
      {
        belowVersion: '4.17.21',
        id: 'CVE-2021-23337',
        severity: 'high',
        summary: 'Command injection in _.template and ReDoS / prototype pollution in older 4.17.x builds.'
      }
    ]
  },
  moment: {
    displayName: 'Moment.js',
    category: 'JS Utility',
    npmPackage: 'moment',
    latestVersion: '2.30.1',
    minRecommendedVersion: '2.30.1',
    deprecatedNote: 'Moment.js is in legacy maintenance mode; consider date-fns, Day.js, or Luxon for new builds.',
    advisories: [
      {
        belowVersion: '2.29.4',
        id: 'CVE-2022-31129',
        severity: 'high',
        summary: 'ReDoS in RFC2822 string parsing and path traversal in locale resolution (CVE-2022-24785).'
      }
    ]
  },
  react: {
    displayName: 'React',
    category: 'UI Library',
    npmPackage: 'react',
    latestVersion: '19.0.0',
    minRecommendedVersion: '18.2.0',
    eolBelow: '17.0.0',
    advisories: [
      {
        belowVersion: '16.5.2',
        id: 'CVE-2018-6341',
        severity: 'medium',
        summary: 'Potential attribute XSS in server-side rendering in older React 16 releases.'
      }
    ]
  },
  nextjs: {
    displayName: 'Next.js',
    category: 'Framework',
    npmPackage: 'next',
    latestVersion: '15.2.3',
    minRecommendedVersion: '14.2.25',
    eolBelow: '13.0.0',
    advisories: [
      {
        belowVersion: '14.2.25',
        id: 'CVE-2025-29927',
        severity: 'critical',
        summary: 'Next.js middleware authorization bypass risk via x-middleware-subrequest header (patch >= 14.2.25 or >= 15.2.3).'
      },
      {
        minVersion: '15.0.0',
        belowVersion: '15.2.3',
        id: 'CVE-2025-29927',
        severity: 'critical',
        summary: 'Next.js 15.x middleware authorization bypass risk via x-middleware-subrequest header (patch >= 15.2.3).'
      },
      {
        belowVersion: '14.1.1',
        id: 'CVE-2024-34351',
        severity: 'high',
        summary: 'SSRF vulnerability in Next.js Server Actions Host header handling.'
      }
    ]
  },
  vuejs: {
    displayName: 'Vue.js',
    category: 'UI Library',
    npmPackage: 'vue',
    latestVersion: '3.5.13',
    minRecommendedVersion: '3.4.0',
    eolBelow: '3.0.0',
    deprecatedNote: 'Vue 2.x reached End-of-Life on Dec 31, 2023; upgrade to Vue 3.x.',
    advisories: []
  },
  angular: {
    displayName: 'Angular',
    category: 'Framework',
    npmPackage: '@angular/core',
    latestVersion: '19.2.0',
    minRecommendedVersion: '18.0.0',
    eolBelow: '17.0.0',
    advisories: []
  },
  gsap: {
    displayName: 'GSAP (GreenSock)',
    category: 'Animation Library',
    npmPackage: 'gsap',
    latestVersion: '3.12.7',
    minRecommendedVersion: '3.12.0',
    advisories: []
  },
  dompurify: {
    displayName: 'DOMPurify',
    category: 'Security Utility',
    npmPackage: 'dompurify',
    latestVersion: '3.2.4',
    minRecommendedVersion: '3.1.3',
    advisories: [
      {
        belowVersion: '2.5.0',
        id: 'CVE-2024-45801',
        severity: 'high',
        summary: 'Mutation XSS (mXSS) bypass in older DOMPurify releases.'
      },
      {
        minVersion: '3.0.0',
        belowVersion: '3.1.3',
        id: 'CVE-2024-45801',
        severity: 'high',
        summary: 'Mutation XSS (mXSS) bypass in DOMPurify 3.0.x–3.1.2.'
      }
    ]
  },
  axios: {
    displayName: 'Axios',
    category: 'HTTP Client',
    npmPackage: 'axios',
    latestVersion: '1.8.3',
    minRecommendedVersion: '1.7.4',
    advisories: [
      {
        belowVersion: '1.6.0',
        id: 'CVE-2023-45857',
        severity: 'medium',
        summary: 'Potential exposure of confidential XSRF-TOKEN cookie to third-party origins.'
      }
    ]
  },
  wordpress: {
    displayName: 'WordPress',
    category: 'CMS / Blog',
    npmPackage: null,
    latestVersion: '6.7.2',
    minRecommendedVersion: '6.6.0',
    eolBelow: '6.2.0',
    advisories: []
  },
  php: {
    displayName: 'PHP',
    category: 'Server Runtime',
    npmPackage: null,
    latestVersion: '8.4.4',
    minRecommendedVersion: '8.2.0',
    eolBelow: '8.1.0',
    advisories: []
  },
  nginx: {
    displayName: 'nginx',
    category: 'Web Server',
    npmPackage: null,
    latestVersion: '1.27.4',
    minRecommendedVersion: '1.26.0',
    eolBelow: '1.24.0',
    advisories: []
  },
  apache: {
    displayName: 'Apache HTTP Server',
    category: 'Web Server',
    npmPackage: null,
    latestVersion: '2.4.63',
    minRecommendedVersion: '2.4.59',
    advisories: []
  }
};

/**
 * Parses a semantic version string into numeric components.
 * @param {string} versionStr
 * @returns {{ raw: string, normalized: string, major: number, minor: number, patch: number } | null}
 */
function parseSemver(versionStr) {
  if (!versionStr || typeof versionStr !== 'string') return null;
  const cleaned = versionStr.trim().replace(/^v/i, '');
  const match = cleaned.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = match[3] !== undefined ? Number(match[3]) : 0;

  if ([major, minor, patch].some(n => Number.isNaN(n))) return null;

  return {
    raw: versionStr.trim(),
    normalized: `${major}.${minor}.${patch}`,
    major,
    minor,
    patch
  };
}

/**
 * Compares two version strings. Returns -1 if a < b, 0 if equal, 1 if a > b, or null if invalid.
 */
function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;

  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
  return 0;
}

/**
 * Normalizes a library slug into a PACKAGE_CATALOG key.
 */
function normalizeCatalogKey(rawName) {
  if (!rawName) return null;
  const lower = rawName.toLowerCase().trim();
  const aliasMap = {
    'jquery': 'jquery',
    'jquery.js': 'jquery',
    'jquery-ui': 'jquery-ui',
    'jqueryui': 'jquery-ui',
    'bootstrap': 'bootstrap',
    'twitter-bootstrap': 'bootstrap',
    'lodash': 'lodash',
    'lodash.js': 'lodash',
    'moment': 'moment',
    'moment.js': 'moment',
    'react': 'react',
    'react-dom': 'react',
    'next': 'nextjs',
    'next.js': 'nextjs',
    'nextjs': 'nextjs',
    'vue': 'vuejs',
    'vue.js': 'vuejs',
    'vuejs': 'vuejs',
    'angular': 'angular',
    '@angular/core': 'angular',
    'gsap': 'gsap',
    'dompurify': 'dompurify',
    'purify': 'dompurify',
    'axios': 'axios',
    'wordpress': 'wordpress',
    'php': 'php',
    'nginx': 'nginx',
    'apache': 'apache'
  };
  return aliasMap[lower] || lower;
}

/**
 * Extracts exposed library, framework, CMS, and server versions from HTML, headers, and Puppeteer globals.
 * @param {object} $ - Cheerio instance
 * @param {string} html - HTML body
 * @param {object} headers - HTTP response headers (lowercased keys)
 * @param {object} browserGlobals - Runtime browser globals from Puppeteer
 * @returns {Array<{ key: string, name: string, version: string, source: string, category: string }>}
 */
function extractDetectedVersions($, html = '', headers = {}, browserGlobals = {}) {
  const foundMap = new Map();

  const recordVersion = (rawKey, version, source, fallbackCategory = 'JS Library') => {
    const parsed = parseSemver(version);
    if (!parsed) return;
    const key = normalizeCatalogKey(rawKey);
    const catalogEntry = PACKAGE_CATALOG[key];
    const name = catalogEntry?.displayName || rawKey;
    const category = catalogEntry?.category || fallbackCategory;

    // Prefer runtime/explicit versions over heuristic regex matches
    const existing = foundMap.get(key);
    if (!existing || (source.includes('Runtime') && !existing.source.includes('Runtime'))) {
      foundMap.set(key, {
        key,
        name,
        version: parsed.normalized,
        rawVersion: parsed.raw,
        source,
        category
      });
    }
  };

  // 1. Runtime browser globals (highest accuracy when Puppeteer ran)
  if (browserGlobals?.versions && typeof browserGlobals.versions === 'object') {
    const gv = browserGlobals.versions;
    if (gv.jquery) recordVersion('jquery', gv.jquery, 'Browser Runtime ($.fn.jquery)');
    if (gv.react) recordVersion('react', gv.react, 'Browser Runtime (React.version)');
    if (gv.vue) recordVersion('vuejs', gv.vue, 'Browser Runtime (Vue.version)');
    if (gv.bootstrap) recordVersion('bootstrap', gv.bootstrap, 'Browser Runtime (bootstrap.VERSION)');
    if (gv.lodash) recordVersion('lodash', gv.lodash, 'Browser Runtime (_.VERSION)');
    if (gv.moment) recordVersion('moment', gv.moment, 'Browser Runtime (moment.version)');
    if (gv.gsap) recordVersion('gsap', gv.gsap, 'Browser Runtime (gsap.version)');
    if (gv.next) recordVersion('nextjs', gv.next, 'Browser Runtime (next.version)');
  }

  // 2. DOM attributes & Meta generator
  if ($) {
    const generator = $('meta[name="generator"]').attr('content') || '';
    const wpGen = generator.match(/WordPress\s+([\d.]+)/i);
    if (wpGen) recordVersion('wordpress', wpGen[1], 'Meta Generator Tag', 'CMS / Blog');

    const drupalGen = generator.match(/Drupal\s+([\d.]+)/i);
    if (drupalGen) recordVersion('drupal', drupalGen[1], 'Meta Generator Tag', 'CMS / Blog');

    const ngVer = $('[ng-version]').attr('ng-version');
    if (ngVer) recordVersion('angular', ngVer, 'DOM [ng-version] Attribute', 'Framework');

    // WordPress wp-includes ver= query parameter
    $('script[src*="/wp-includes/"], link[href*="/wp-includes/"]').each((_, el) => {
      const ref = $(el).attr('src') || $(el).attr('href') || '';
      const verMatch = ref.match(/[?&]ver=(\d+\.\d+(?:\.\d+)?)/);
      if (verMatch && !foundMap.has('wordpress')) {
        recordVersion('wordpress', verMatch[1], 'WordPress Asset ?ver= Query', 'CMS / Blog');
      }
    });

    // 3. Scan <script src> and <link href> CDN URLs
    const assetUrls = [];
    $('script[src]').each((_, el) => assetUrls.push($(el).attr('src')));
    $('link[rel="stylesheet"][href]').each((_, el) => assetUrls.push($(el).attr('href')));

    const knownCdnPatterns = [
      { key: 'jquery', regex: /jquery(?:\.min)?[-/](\d+\.\d+(?:\.\d+)?)(?:\.min)?\.js/i },
      { key: 'jquery-ui', regex: /jquery-ui[-/](\d+\.\d+(?:\.\d+)?)/i },
      { key: 'bootstrap', regex: /bootstrap[-/@](\d+\.\d+(?:\.\d+)?)/i },
      { key: 'lodash', regex: /lodash(?:\.min)?[-/@](\d+\.\d+(?:\.\d+)?)/i },
      { key: 'moment', regex: /moment(?:\.min)?[-/@](\d+\.\d+(?:\.\d+)?)/i },
      { key: 'react', regex: /react(?:-dom)?(?:@|\/)(\d+\.\d+(?:\.\d+)?)/i },
      { key: 'vuejs', regex: /vue(?:@|\/)(\d+\.\d+(?:\.\d+)?)/i },
      { key: 'gsap', regex: /gsap(?:@|\/)(\d+\.\d+(?:\.\d+)?)/i },
      { key: 'dompurify', regex: /(?:dom)?purify(?:@|\/)(\d+\.\d+(?:\.\d+)?)/i },
      { key: 'axios', regex: /axios(?:@|\/)(\d+\.\d+(?:\.\d+)?)/i }
    ];

    for (const assetUrl of assetUrls) {
      if (!assetUrl) continue;

      // Generic cdnjs / jsdelivr / unpkg pattern matching
      const cdnjsMatch = assetUrl.match(/cdnjs\.cloudflare\.com\/ajax\/libs\/([a-z0-9_.-]+)\/(\d+\.\d+(?:\.\d+)?)\//i);
      if (cdnjsMatch) {
        recordVersion(cdnjsMatch[1], cdnjsMatch[2], 'CDN URL (cdnjs)');
      }

      const npmCdnMatch = assetUrl.match(/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/(@?[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)?)@(\d+\.\d+(?:\.\d+)?)/i);
      if (npmCdnMatch) {
        recordVersion(npmCdnMatch[1], npmCdnMatch[2], 'CDN URL (npm)');
      }

      for (const pat of knownCdnPatterns) {
        const m = assetUrl.match(pat.regex);
        if (m) {
          recordVersion(pat.key, m[1], 'Asset Filename / Path');
        }
      }
    }
  }

  // 4. HTTP Response Headers (Server, X-Powered-By)
  const serverHeader = headers['server'] || '';
  if (serverHeader) {
    const nginxMatch = serverHeader.match(/nginx\/(\d+\.\d+(?:\.\d+)?)/i);
    if (nginxMatch) recordVersion('nginx', nginxMatch[1], 'HTTP Server Header', 'Web Server');

    const apacheMatch = serverHeader.match(/Apache\/(\d+\.\d+(?:\.\d+)?)/i);
    if (apacheMatch) recordVersion('apache', apacheMatch[1], 'HTTP Server Header', 'Web Server');
  }

  const poweredBy = headers['x-powered-by'] || '';
  if (poweredBy) {
    const phpMatch = poweredBy.match(/PHP\/(\d+\.\d+(?:\.\d+)?)/i);
    if (phpMatch) recordVersion('php', phpMatch[1], 'HTTP X-Powered-By Header', 'Server Runtime');

    const nextMatch = poweredBy.match(/Next\.js\s*(\d+\.\d+(?:\.\d+)?)?/i);
    if (nextMatch && nextMatch[1]) recordVersion('nextjs', nextMatch[1], 'HTTP X-Powered-By Header', 'Framework');
  }

  // 5. Next.js build metadata check inside HTML if present
  if (html && !foundMap.has('nextjs')) {
    const nextInlineVer = html.match(/"nextVersion"\s*:\s*"(\d+\.\d+\.\d+)"/);
    if (nextInlineVer) {
      recordVersion('nextjs', nextInlineVer[1], 'HTML Next.js Metadata', 'Framework');
    }
  }

  return Array.from(foundMap.values());
}

/**
 * Queries OSV.dev batch endpoint (best-effort, fast 2500ms timeout) for npm package vulnerabilities.
 * @param {Array<{ key: string, npmPackage: string, version: string }>} npmTargets
 * @returns {Promise<Map<string, Array>>}
 */
async function queryOsvBatch(npmTargets) {
  const results = new Map();
  if (!npmTargets || npmTargets.length === 0) return results;

  try {
    const queries = npmTargets.map(item => ({
      package: { name: item.npmPackage, ecosystem: 'npm' },
      version: item.version
    }));

    const resp = await axios.post(
      'https://api.osv.dev/v1/querybatch',
      { queries },
      { timeout: 2500, headers: { 'Content-Type': 'application/json' } }
    );

    const batchResults = resp.data?.results || [];
    batchResults.forEach((entry, idx) => {
      const target = npmTargets[idx];
      if (entry?.vulns && entry.vulns.length > 0) {
        const mapped = entry.vulns.slice(0, 5).map(v => ({
          id: (v.aliases && v.aliases.find(a => a.startsWith('CVE-'))) || v.id,
          severity: 'high',
          summary: v.summary || `Known vulnerability (${v.id}) affecting ${target.npmPackage}@${target.version}.`
        }));
        results.set(target.key, mapped);
      }
    });
  } catch (_) {
    // Graceful fallback: local catalog remains authoritative if offline or OSV times out
  }

  return results;
}

/**
 * Evaluates detected versions against curated advisories, latest versions, and optional live OSV data.
 * @param {Array} detectedVersions
 * @param {object} options
 * @returns {Promise<{ packages: Array, summary: object }>}
 */
async function auditPackages(detectedVersions = [], options = { fetchLiveOsv: true }) {
  const npmTargets = [];

  for (const item of detectedVersions) {
    const catalog = PACKAGE_CATALOG[item.key];
    const npmPkg = catalog?.npmPackage || (!item.source.includes('Server') && !item.source.includes('CMS') ? item.key : null);
    if (npmPkg && item.version) {
      npmTargets.push({ key: item.key, npmPackage: npmPkg, version: item.version });
    }
  }

  const liveOsvMap = options.fetchLiveOsv ? await queryOsvBatch(npmTargets) : new Map();

  const packages = detectedVersions.map(item => {
    const catalog = PACKAGE_CATALOG[item.key];
    const advisories = [];
    const seenIds = new Set();

    // 1. Local curated advisories
    if (catalog?.advisories) {
      for (const adv of catalog.advisories) {
        const belowCheck = compareSemver(item.version, adv.belowVersion);
        const minCheck = adv.minVersion ? compareSemver(item.version, adv.minVersion) : 1;
        if (belowCheck === -1 && (minCheck === 0 || minCheck === 1)) {
          seenIds.add(adv.id);
          advisories.push({
            id: adv.id,
            severity: adv.severity,
            summary: adv.summary
          });
        }
      }
    }

    // 2. Live OSV enrichment
    const osvVulns = liveOsvMap.get(item.key) || [];
    for (const v of osvVulns) {
      if (!seenIds.has(v.id)) {
        seenIds.add(v.id);
        advisories.push(v);
      }
    }

    const latestVersion = catalog?.latestVersion || null;
    const isEol = !!(catalog?.eolBelow && compareSemver(item.version, catalog.eolBelow) === -1);
    const isBehindLatest = !!(latestVersion && compareSemver(item.version, latestVersion) === -1);
    const isBelowMinRec = !!(catalog?.minRecommendedVersion && compareSemver(item.version, catalog.minRecommendedVersion) === -1);

    let updateStatus = 'up-to-date';
    if (advisories.length > 0) {
      updateStatus = 'vulnerable';
    } else if (isEol) {
      updateStatus = 'eol';
    } else if (isBehindLatest || isBelowMinRec || catalog?.deprecatedNote) {
      updateStatus = 'needs-update';
    } else if (!latestVersion) {
      updateStatus = 'detected';
    }

    return {
      key: item.key,
      name: item.name,
      category: item.category,
      detectedVersion: item.version,
      latestVersion: latestVersion || 'Check registry',
      updateStatus,
      isEol,
      deprecatedNote: catalog?.deprecatedNote || null,
      advisories,
      source: item.source
    };
  });

  const summary = {
    totalWithVersions: packages.length,
    vulnerableCount: packages.filter(p => p.updateStatus === 'vulnerable').length,
    eolCount: packages.filter(p => p.updateStatus === 'eol').length,
    needsUpdateCount: packages.filter(p => p.updateStatus === 'needs-update').length,
    upToDateCount: packages.filter(p => p.updateStatus === 'up-to-date').length
  };

  return { packages, summary };
}

module.exports = {
  PACKAGE_CATALOG,
  parseSemver,
  compareSemver,
  extractDetectedVersions,
  auditPackages
};
