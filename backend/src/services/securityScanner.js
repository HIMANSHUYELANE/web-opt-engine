const tls = require('tls');
const dns = require('dns').promises;
const axios = require('axios');
const cheerio = require('cheerio');
const { isSafeUrl } = require('../utils/ssrfValidator');
const { extractDetectedVersions, auditPackages } = require('../utils/packageAuditRegistry');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 WebOptEngine/1.0';

const PROTECTED_PATH_REGEX = /^\/(?:admin|wp-admin|wp-login\.php|dashboard|console|portal|account|profile|settings|billing|checkout|orders|users|staff|moderator|internal|private|staging|graphql|manage|cms|api\/(?:admin|private|users|internal)|auth\/admin)(?:\/|$|\?)/i;
const SENSITIVE_SITEMAP_REGEX = /\/(?:admin|wp-admin|login|signin|sign-in|register|dashboard|console|internal|staging|private|reset-password|forgot-password|checkout|cart|account|billing)\b|[?&](?:token|key|secret|auth|session)=/i;
const LOGIN_WALL_PATH_REGEX = /\/(?:login|signin|sign-in|auth|sso|oauth|log-in|session)\b/i;

/**
 * Normalizes HTTP header names to lowercase while preserving Set-Cookie arrays.
 */
function normalizeHeaders(rawHeaders = {}) {
  const normalized = {};
  for (const [k, v] of Object.entries(rawHeaders || {})) {
    const key = k.toLowerCase();
    if (key === 'set-cookie') {
      normalized[key] = Array.isArray(v) ? v : [String(v)];
    } else {
      normalized[key] = Array.isArray(v) ? v.join(', ') : String(v);
    }
  }
  return normalized;
}

/**
 * Helper to race a promise against a timeout.
 */
function withTimeout(promise, ms, fallbackValue) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(() => resolve(fallbackValue), ms))
  ]);
}

/**
 * Redacts sensitive token/secret values before storing or displaying findings.
 */
function redactSecret(secret) {
  if (!secret || secret.length <= 8) return '****';
  return `${secret.slice(0, 4)}****${secret.slice(-4)}`;
}

/**
 * Checks HTTPS enforcement, HTTP->HTTPS redirect, and passive TLS certificate metadata.
 */
async function auditTransportAndTls(targetUrl) {
  const parsed = new URL(targetUrl);
  const isHttps = parsed.protocol === 'https:';
  const hostname = parsed.hostname;
  const port = parsed.port ? Number(parsed.port) : 443;

  let redirectsHttpToHttps = false;
  try {
    const httpUrl = `http://${hostname}${parsed.pathname}${parsed.search}`;
    const safety = await isSafeUrl(httpUrl);
    if (safety.safe) {
      const httpResp = await axios.head(httpUrl, {
        maxRedirects: 0,
        timeout: 3500,
        headers: { 'User-Agent': USER_AGENT },
        validateStatus: () => true
      });
      const loc = httpResp.headers?.location || '';
      if (httpResp.status >= 300 && httpResp.status < 400 && loc.toLowerCase().startsWith('https://')) {
        redirectsHttpToHttps = true;
      }
    }
  } catch (_) {
    // HTTP port closed or unreachable; not necessarily an error if HTTPS-only
  }

  if (!isHttps) {
    return {
      isHttps: false,
      redirectsHttpToHttps,
      protocol: 'HTTP (Unencrypted)',
      authorized: false,
      authorizationError: 'Target URL is not served over HTTPS.',
      validFrom: null,
      validTo: null,
      daysRemaining: 0,
      isExpired: true,
      expiringSoon: false,
      isDeprecatedProtocol: true,
      issuer: null
    };
  }

  // Passive TLS handshake inspection
  const tlsInfo = await new Promise((resolve) => {
    let settled = false;
    const finish = (data) => {
      if (!settled) {
        settled = true;
        resolve(data);
      }
    };

    const timer = setTimeout(() => {
      finish({
        protocol: 'Unknown',
        authorized: false,
        authorizationError: 'TLS handshake timed out',
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        isExpired: false,
        expiringSoon: false,
        isDeprecatedProtocol: false,
        issuer: null
      });
    }, 4000);

    try {
      const socket = tls.connect(
        {
          host: hostname,
          port,
          servername: hostname,
          rejectUnauthorized: false
        },
        () => {
          clearTimeout(timer);
          try {
            const protocol = socket.getProtocol() || 'Unknown';
            const authorized = socket.authorized;
            const authorizationError = socket.authorizationError || null;
            const cert = socket.getPeerCertificate();

            let validFrom = null;
            let validTo = null;
            let daysRemaining = null;
            let isExpired = false;
            let expiringSoon = false;
            let issuer = null;

            if (cert && cert.valid_to) {
              validFrom = cert.valid_from || null;
              validTo = cert.valid_to;
              const expDate = new Date(cert.valid_to);
              if (!Number.isNaN(expDate.getTime())) {
                daysRemaining = Math.floor((expDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                isExpired = daysRemaining < 0;
                expiringSoon = daysRemaining >= 0 && daysRemaining <= 30;
              }
              if (cert.issuer) {
                issuer = cert.issuer.O || cert.issuer.CN || null;
              }
            }

            const isDeprecatedProtocol = protocol === 'TLSv1' || protocol === 'TLSv1.1' || protocol === 'SSLv3';
            socket.end();

            finish({
              protocol,
              authorized,
              authorizationError,
              validFrom,
              validTo,
              daysRemaining,
              isExpired,
              expiringSoon,
              isDeprecatedProtocol,
              issuer
            });
          } catch (err) {
            socket.destroy();
            finish({
              protocol: 'Unknown',
              authorized: false,
              authorizationError: err.message,
              validFrom: null,
              validTo: null,
              daysRemaining: null,
              isExpired: false,
              expiringSoon: false,
              isDeprecatedProtocol: false,
              issuer: null
            });
          }
        }
      );

      socket.on('error', (err) => {
        clearTimeout(timer);
        finish({
          protocol: 'Unknown',
          authorized: false,
          authorizationError: err.message,
          validFrom: null,
          validTo: null,
          daysRemaining: null,
          isExpired: false,
          expiringSoon: false,
          isDeprecatedProtocol: false,
          issuer: null
        });
      });
    } catch (err) {
      clearTimeout(timer);
      finish({
        protocol: 'Unknown',
        authorized: false,
        authorizationError: err.message,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        isExpired: false,
        expiringSoon: false,
        isDeprecatedProtocol: false,
        issuer: null
      });
    }
  });

  return {
    isHttps: true,
    redirectsHttpToHttps,
    ...tlsInfo
  };
}

/**
 * Audits standard HTTP security response headers and server information leakage.
 */
function auditSecurityHeaders(headers = {}, isHttps = true) {
  const csp = headers['content-security-policy'] || '';
  const hsts = headers['strict-transport-security'] || '';
  const xcto = headers['x-content-type-options'] || '';
  const xfo = headers['x-frame-options'] || '';
  const referrer = headers['referrer-policy'] || '';
  const permissions = headers['permissions-policy'] || headers['feature-policy'] || '';
  const coop = headers['cross-origin-opener-policy'] || '';
  const cacheControl = headers['cache-control'] || '';

  const checks = [];

  // 1. HSTS
  if (!isHttps) {
    checks.push({
      header: 'Strict-Transport-Security',
      status: 'missing',
      value: null,
      recommendation: 'Serve site over HTTPS and enable HSTS (max-age=31536000; includeSubDomains).'
    });
  } else if (!hsts) {
    checks.push({
      header: 'Strict-Transport-Security',
      status: 'missing',
      value: null,
      recommendation: 'Add Strict-Transport-Security: max-age=31536000; includeSubDomains; preload.'
    });
  } else {
    const maxAgeMatch = hsts.match(/max-age=(\d+)/i);
    const maxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : 0;
    const isStrong = maxAge >= 31536000;
    checks.push({
      header: 'Strict-Transport-Security',
      status: isStrong ? 'present' : 'weak',
      value: hsts,
      recommendation: isStrong
        ? 'HSTS is properly configured with >= 1 year max-age.'
        : `Increase HSTS max-age (${maxAge}s) to at least 31536000 (1 year).`
    });
  }

  // 2. Content-Security-Policy
  if (!csp) {
    checks.push({
      header: 'Content-Security-Policy',
      status: 'missing',
      value: null,
      recommendation: "Define a strict Content-Security-Policy to mitigate XSS and unauthorized script execution."
    });
  } else {
    const weaknesses = [];
    if (csp.includes("'unsafe-inline'")) weaknesses.push("'unsafe-inline'");
    if (csp.includes("'unsafe-eval'")) weaknesses.push("'unsafe-eval'");
    if (/(?:default-src|script-src)[^;]*\*/i.test(csp)) weaknesses.push('wildcard (*)');
    if (/\bhttp:\/\//i.test(csp)) weaknesses.push('insecure http:// source');

    checks.push({
      header: 'Content-Security-Policy',
      status: weaknesses.length > 0 ? 'weak' : 'present',
      value: csp.length > 180 ? `${csp.slice(0, 177)}...` : csp,
      recommendation: weaknesses.length > 0
        ? `CSP is active but contains permissive directives (${weaknesses.join(', ')}). Replace with nonces or hashes.`
        : 'CSP is present without unsafe-inline/unsafe-eval directives.'
    });
  }

  // 3. X-Content-Type-Options
  const xctoOk = xcto.toLowerCase().includes('nosniff');
  checks.push({
    header: 'X-Content-Type-Options',
    status: xctoOk ? 'present' : 'missing',
    value: xcto || null,
    recommendation: xctoOk
      ? 'MIME sniffing protection (nosniff) is enabled.'
      : 'Add X-Content-Type-Options: nosniff to prevent MIME-type confusion attacks.'
  });

  // 4. Clickjacking protection (X-Frame-Options or CSP frame-ancestors)
  const hasCspFrameAncestors = /frame-ancestors\s+/i.test(csp);
  const xfoUpper = xfo.toUpperCase();
  const xfoOk = xfoUpper.includes('DENY') || xfoUpper.includes('SAMEORIGIN') || hasCspFrameAncestors;
  checks.push({
    header: 'X-Frame-Options',
    status: xfoOk ? 'present' : (xfo ? 'weak' : 'missing'),
    value: xfo || (hasCspFrameAncestors ? 'Covered via CSP frame-ancestors' : null),
    recommendation: xfoOk
      ? 'Clickjacking protection is configured.'
      : 'Set X-Frame-Options: DENY (or SAMEORIGIN) and CSP frame-ancestors to block clickjacking.'
  });

  // 5. Referrer-Policy
  const strongReferrer = /(no-referrer|strict-origin|same-origin)/i.test(referrer);
  checks.push({
    header: 'Referrer-Policy',
    status: strongReferrer ? 'present' : (referrer ? 'weak' : 'missing'),
    value: referrer || null,
    recommendation: strongReferrer
      ? 'Referrer-Policy protects sensitive URL paths from leaking to third parties.'
      : 'Set Referrer-Policy: strict-origin-when-cross-origin or no-referrer.'
  });

  // 6. Permissions-Policy
  checks.push({
    header: 'Permissions-Policy',
    status: permissions ? 'present' : 'missing',
    value: permissions ? (permissions.length > 140 ? `${permissions.slice(0, 137)}...` : permissions) : null,
    recommendation: permissions
      ? 'Browser feature permissions are restricted.'
      : 'Add Permissions-Policy to disable unused browser APIs (camera=(), microphone=(), geolocation=()).'
  });

  // 7. Cross-Origin-Opener-Policy
  const coopOk = /same-origin/i.test(coop);
  checks.push({
    header: 'Cross-Origin-Opener-Policy',
    status: coopOk ? 'present' : (coop ? 'weak' : 'missing'),
    value: coop || null,
    recommendation: coopOk
      ? 'Cross-origin window isolation is enabled.'
      : 'Consider setting Cross-Origin-Opener-Policy: same-origin to isolate browsing context.'
  });

  // Server & Runtime Information Leakage
  const serverLeakHeaders = [];
  if (headers['x-powered-by']) {
    serverLeakHeaders.push({ header: 'X-Powered-By', value: headers['x-powered-by'] });
  }
  if (headers['x-aspnet-version']) {
    serverLeakHeaders.push({ header: 'X-AspNet-Version', value: headers['x-aspnet-version'] });
  }
  if (headers['x-aspnetmvc-version']) {
    serverLeakHeaders.push({ header: 'X-AspNetMvc-Version', value: headers['x-aspnetmvc-version'] });
  }
  if (headers['server'] && /\d+\.\d+/.test(headers['server'])) {
    serverLeakHeaders.push({ header: 'Server', value: headers['server'] });
  }

  const presentCount = checks.filter(c => c.status === 'present').length;
  const weakCount = checks.filter(c => c.status === 'weak').length;
  const weightedPoints = presentCount + (weakCount * 0.5);
  const scorePercent = Math.round((weightedPoints / checks.length) * 100);

  return {
    headersAudit: checks,
    presentCount,
    weakCount,
    missingCount: checks.filter(c => c.status === 'missing').length,
    totalChecked: checks.length,
    scorePercent,
    serverLeakHeaders,
    cacheControl
  };
}

/**
 * Passive CORS header audit: inspects base headers and performs one safe Origin reflection check.
 */
async function auditCorsPosture(targetUrl, baseHeaders = {}) {
  const baseAcao = baseHeaders['access-control-allow-origin'] || null;
  const baseAcac = (baseHeaders['access-control-allow-credentials'] || '').toLowerCase() === 'true';

  let reflectedUntrustedOrigin = false;
  let allowsCredentialsWithWildcardOrReflection = false;
  let testAcao = baseAcao;
  let testAcac = baseAcac;

  try {
    const safety = await isSafeUrl(targetUrl);
    if (safety.safe) {
      const probeOrigin = 'https://audit-origin-check.example';
      const resp = await axios.head(targetUrl, {
        maxRedirects: 0,
        timeout: 3000,
        headers: {
          'User-Agent': USER_AGENT,
          'Origin': probeOrigin
        },
        validateStatus: () => true
      });
      const respHeaders = normalizeHeaders(resp.headers);
      testAcao = respHeaders['access-control-allow-origin'] || baseAcao;
      testAcac = (respHeaders['access-control-allow-credentials'] || '').toLowerCase() === 'true' || baseAcac;

      if (testAcao === probeOrigin) {
        reflectedUntrustedOrigin = true;
      }
      if (testAcac && (testAcao === '*' || reflectedUntrustedOrigin)) {
        allowsCredentialsWithWildcardOrReflection = true;
      }
    }
  } catch (_) {}

  let status = 'safe';
  let summary = 'No overly permissive CORS policy detected.';
  if (allowsCredentialsWithWildcardOrReflection) {
    status = 'critical';
    summary = 'Server reflects untrusted Origin or uses wildcard with Access-Control-Allow-Credentials: true.';
  } else if (reflectedUntrustedOrigin) {
    status = 'warning';
    summary = 'Server blindly reflects arbitrary Origin headers in Access-Control-Allow-Origin.';
  } else if (testAcao === '*') {
    status = 'info';
    summary = 'Public wildcard CORS (Access-Control-Allow-Origin: *) without credentials.';
  }

  return {
    status,
    allowOrigin: testAcao,
    allowCredentials: testAcac,
    reflectedUntrustedOrigin,
    allowsCredentialsWithWildcardOrReflection,
    summary
  };
}

/**
 * Audits Set-Cookie headers and runtime browser cookies for HttpOnly, Secure, and SameSite flags.
 */
function auditCookies(setCookieHeaders = [], puppeteerCookies = [], isHttps = true) {
  const cookieMap = new Map();

  // Parse raw Set-Cookie headers
  for (const raw of setCookieHeaders) {
    if (!raw || typeof raw !== 'string') continue;
    const parts = raw.split(';').map(p => p.trim());
    const nameVal = parts[0] || '';
    const eqIdx = nameVal.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = nameVal.slice(0, eqIdx).trim();

    let httpOnly = false;
    let secure = false;
    let sameSite = null;

    for (let i = 1; i < parts.length; i++) {
      const attr = parts[i].toLowerCase();
      if (attr === 'httponly') httpOnly = true;
      else if (attr === 'secure') secure = true;
      else if (attr.startsWith('samesite=')) sameSite = parts[i].split('=')[1]?.trim() || null;
    }

    cookieMap.set(name, { name, httpOnly, secure, sameSite, source: 'Set-Cookie' });
  }

  // Merge Puppeteer runtime cookies (never storing cookie values)
  for (const c of puppeteerCookies || []) {
    if (!c?.name) continue;
    if (!cookieMap.has(c.name)) {
      cookieMap.set(c.name, {
        name: c.name,
        httpOnly: !!c.httpOnly,
        secure: !!c.secure,
        sameSite: c.sameSite || null,
        source: 'Browser Runtime'
      });
    }
  }

  const authPattern = /(sess|sid|auth|token|jwt|login|user|account|xsrf|csrf|__secure-|__host-|phpsessid|jsessionid|connect\.sid)/i;
  const audited = [];

  for (const cookie of cookieMap.values()) {
    const isAuthLike = authPattern.test(cookie.name);
    const isCsrfCookie = /(xsrf|csrf)/i.test(cookie.name);
    const issues = [];

    if (isAuthLike && !isCsrfCookie && !cookie.httpOnly) {
      issues.push('Missing HttpOnly (accessible via document.cookie / XSS)');
    }
    if (isHttps && !cookie.secure) {
      issues.push('Missing Secure flag on HTTPS origin');
    }
    if (!cookie.sameSite) {
      issues.push('Missing SameSite attribute (CSRF risk)');
    } else if (cookie.sameSite.toLowerCase() === 'none' && !cookie.secure) {
      issues.push('SameSite=None requires Secure flag');
    }
    if (cookie.name.startsWith('__Host-') && !cookie.secure) {
      issues.push('__Host- prefix requires Secure flag');
    }

    audited.push({
      ...cookie,
      isAuthLike,
      issues
    });
  }

  const authCookies = audited.filter(c => c.isAuthLike);
  const cookiesWithIssues = audited.filter(c => c.issues.length > 0);
  const authCookiesWithIssues = authCookies.filter(c => c.issues.length > 0);

  return {
    totalCookies: audited.length,
    authCookiesCount: authCookies.length,
    cookiesWithIssuesCount: cookiesWithIssues.length,
    authCookiesWithIssuesCount: authCookiesWithIssues.length,
    cookies: audited.slice(0, 25)
  };
}

/**
 * Audits HTML and client-side assets for mixed content, missing SRI, tabnabbing, debug leaks, and secret patterns.
 */
function auditHtmlAndClientSecurity($, html = '', targetUrl, puppeteerSecurityData = {}) {
  const parsedTarget = new URL(targetUrl);
  const isHttps = parsedTarget.protocol === 'https:';
  const targetHost = parsedTarget.hostname.toLowerCase();

  const mixedContent = [];
  const missingSri = [];
  const unsafeTargetBlank = [];
  const thirdPartyOrigins = new Set();

  if ($) {
    // Mixed content & third-party origins on scripts/styles/images/iframes/forms
    $('script[src]').each((_, el) => {
      const src = $(el).attr('src')?.trim();
      if (!src) return;
      try {
        const resolved = new URL(src, targetUrl);
        if (isHttps && resolved.protocol === 'http:') {
          mixedContent.push({ tag: 'SCRIPT', url: resolved.href });
        }
        if (resolved.hostname.toLowerCase() !== targetHost) {
          thirdPartyOrigins.add(resolved.hostname.toLowerCase());
          const integrity = $(el).attr('integrity');
          if (!integrity && resolved.protocol === 'https:') {
            missingSri.push({ tag: 'SCRIPT', url: resolved.href });
          }
        }
      } catch (_) {}
    });

    $('link[rel="stylesheet"][href]').each((_, el) => {
      const href = $(el).attr('href')?.trim();
      if (!href) return;
      try {
        const resolved = new URL(href, targetUrl);
        if (isHttps && resolved.protocol === 'http:') {
          mixedContent.push({ tag: 'STYLESHEET', url: resolved.href });
        }
        if (resolved.hostname.toLowerCase() !== targetHost) {
          const integrity = $(el).attr('integrity');
          if (!integrity && resolved.protocol === 'https:') {
            missingSri.push({ tag: 'STYLESHEET', url: resolved.href });
          }
        }
      } catch (_) {}
    });

    $('img[src], iframe[src]').each((_, el) => {
      const src = $(el).attr('src')?.trim();
      if (!src) return;
      try {
        const resolved = new URL(src, targetUrl);
        if (isHttps && resolved.protocol === 'http:') {
          mixedContent.push({ tag: (el.name || 'ASSET').toUpperCase(), url: resolved.href });
        }
      } catch (_) {}
    });

    // Reverse tabnabbing
    $('a[target="_blank"]').each((_, el) => {
      const rel = ($(el).attr('rel') || '').toLowerCase();
      if (!rel.includes('noopener') && !rel.includes('noreferrer')) {
        unsafeTargetBlank.push($(el).attr('href') || '#');
      }
    });
  }

  // Dev builds, source maps, stack traces
  const devSignals = [];
  if (/react\.development\.js/i.test(html)) devSignals.push('React development build detected');
  if (/vue\.global\.js|vue\.js["']/i.test(html) && !/vue\.min\.js|vue\.global\.prod\.js/i.test(html)) {
    devSignals.push('Non-production Vue build referenced');
  }
  if (/__webpack_hmr|webpack-dev-server/i.test(html)) devSignals.push('Webpack HMR/dev server bundle signature');

  const sourceMapsExposed = /\/\/[#@]\s*sourceMappingURL\s*=/i.test(html);
  const stackTraceDetected = /(SQLSTATE\[\w+\]|Fatal error:\s+Uncaught|Traceback \(most recent call last\)|at\s+Object\.<anonymous>\s+\()/i.test(html);

  // Passive redacted secret / token exposure scan
  const exposedSecrets = [];
  const secretPatterns = [
    { label: 'AWS Access Key ID', regex: /\b(AKIA[0-9A-Z]{16})\b/ },
    { label: 'Stripe Live Secret Key', regex: /\b(sk_live_[0-9a-zA-Z]{16,})\b/ },
    { label: 'GitHub Personal Access Token', regex: /\b(ghp_[0-9a-zA-Z]{30,})\b/ },
    { label: 'Private Key Block', regex: /(-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/ },
    { label: 'Token in URL Query', regex: /[?&](?:access_token|id_token|auth_token|api_key)=([A-Za-z0-9._-]{16,})/i }
  ];

  for (const pat of secretPatterns) {
    const match = pat.regex.exec(html);
    if (match && match[1]) {
      exposedSecrets.push({
        type: pat.label,
        preview: redactSecret(match[1])
      });
    }
  }

  // Sensitive client-side Web Storage keys captured by Puppeteer
  const storageSensitiveKeys = puppeteerSecurityData?.storageSensitiveKeys || [];

  return {
    mixedContentCount: mixedContent.length,
    mixedContentSamples: mixedContent.slice(0, 5),
    missingSriCount: missingSri.length,
    missingSriSamples: missingSri.slice(0, 5),
    unsafeTargetBlankCount: unsafeTargetBlank.length,
    thirdPartyScriptOrigins: Array.from(thirdPartyOrigins).slice(0, 20),
    devBuildDetected: devSignals.length > 0,
    devSignals,
    sourceMapsExposed,
    stackTraceDetected,
    exposedSecretsCount: exposedSecrets.length,
    exposedSecrets,
    storageSensitiveKeys
  };
}

/**
 * Extracts discovered same-origin routes from HTML links, forms, robots.txt, and sitemap.xml,
 * then safely verifies auth gating on discovered protected routes (no brute-forcing).
 */
async function auditAuthAndProtectedRoutes(
  $,
  html = '',
  targetUrl,
  headers = {},
  robotsTxtContent = '',
  sitemapXmlContent = '',
  cookiesAudit,
  corsAudit,
  htmlSecurity
) {
  const parsedTarget = new URL(targetUrl);
  const origin = parsedTarget.origin;

  // 1. Login & Auth Form Posture
  const passwordInputs = $ ? $('input[type="password"]').length : 0;
  const forms = $ ? $('form') : [];
  let insecurePasswordForms = 0;
  let formsMissingCsrfHint = 0;

  if ($ && forms.length > 0) {
    forms.each((_, form) => {
      const $form = $(form);
      const action = $form.attr('action') || '';
      const method = ($form.attr('method') || 'get').toUpperCase();
      const hasPassword = $form.find('input[type="password"]').length > 0;

      if (hasPassword) {
        if (parsedTarget.protocol !== 'https:' || action.toLowerCase().startsWith('http://')) {
          insecurePasswordForms++;
        }
      }

      if (method === 'POST' || hasPassword) {
        const hasHiddenCsrf = $form.find('input[type="hidden"]').toArray().some(inp => {
          const n = ($(inp).attr('name') || '').toLowerCase();
          return /csrf|xsrf|_token|authenticity_token|nonce/.test(n);
        });
        const hasMetaCsrf = $('meta[name*="csrf" i], meta[name*="xsrf" i]').length > 0;
        if (!hasHiddenCsrf && !hasMetaCsrf) {
          formsMissingCsrfHint++;
        }
      }
    });
  }

  // 2. SSR / Hydration Auth Data Leak Check
  const hydrationLeakSignals = [];
  const nextDataText = $ ? ($('script#__NEXT_DATA__').text() || '') : '';
  const hydrationCorpus = `${nextDataText}\n${html.slice(0, 150000)}`;
  const leakPatterns = [
    { label: 'Admin flag serialized in SSR payload', regex: /"(?:isAdmin|is_admin|isSuperUser)"\s*:\s*true/i },
    { label: 'Password hash field serialized in HTML', regex: /"(?:passwordHash|password_hash|hashedPassword)"\s*:\s*"[^"]+"/i },
    { label: 'Private secret/JWT key in SSR payload', regex: /"(?:jwtSecret|sessionSecret|privateKey|secretKey)"\s*:\s*"[^"]+"/i }
  ];
  for (const pat of leakPatterns) {
    if (pat.regex.test(hydrationCorpus)) {
      hydrationLeakSignals.push(pat.label);
    }
  }

  // Check if the currently scanned URL itself is a protected path returning 200 without a login wall
  const currentPathIsProtected = PROTECTED_PATH_REGEX.test(parsedTarget.pathname);
  const pageLooksLikeLoginWall = passwordInputs > 0 || /(sign\s*in|log\s*in|unauthorized|access\s*denied|authentication\s*required)/i.test($ ? $('body').text().slice(0, 2000) : '');

  // 3. Discover same-origin protected routes from page HTML, robots.txt, and sitemap.xml
  const discoveredMap = new Map();

  const addCandidate = (rawPathOrUrl, source) => {
    try {
      const resolved = new URL(rawPathOrUrl, origin);
      if (resolved.origin !== origin) return;
      const normalizedPath = resolved.pathname;
      if (normalizedPath === parsedTarget.pathname) return;
      if (!PROTECTED_PATH_REGEX.test(normalizedPath)) return;

      if (!discoveredMap.has(normalizedPath)) {
        discoveredMap.set(normalizedPath, {
          path: normalizedPath,
          url: `${origin}${normalizedPath}`,
          source
        });
      }
    } catch (_) {}
  };

  if ($) {
    $('a[href], form[action]').each((_, el) => {
      const ref = $(el).attr('href') || $(el).attr('action') || '';
      if (ref && !ref.startsWith('#') && !ref.startsWith('javascript:')) {
        addCandidate(ref, 'Page HTML Link');
      }
    });
  }

  // Extract from robots.txt Disallow / Allow entries
  if (robotsTxtContent) {
    const lines = robotsTxtContent.split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s*(?:Disallow|Allow)\s*:\s*(\/\S*)/i);
      if (m && m[1] && m[1] !== '/') {
        const cleanPath = m[1].replace(/\*.*$/, '');
        if (cleanPath.length > 1) {
          addCandidate(cleanPath, 'robots.txt Directive');
        }
      }
    }
  }

  // Extract from sitemap.xml <loc> entries
  if (sitemapXmlContent) {
    const locMatches = sitemapXmlContent.match(/<loc>\s*([^<\s]+)\s*<\/loc>/gi) || [];
    for (const locTag of locMatches.slice(0, 200)) {
      const urlText = locTag.replace(/<\/?loc>/gi, '').trim();
      addCandidate(urlText, 'sitemap.xml');
    }
  }

  // Safely check up to 5 discovered same-origin protected routes (strict SSRF validation, no redirect following)
  const candidatesToVerify = Array.from(discoveredMap.values()).slice(0, 5);
  const protectedRoutes = [];

  if (currentPathIsProtected) {
    protectedRoutes.push({
      path: parsedTarget.pathname,
      source: 'Target Scan URL',
      statusCode: 200,
      classification: pageLooksLikeLoginWall ? 'soft-login-wall' : 'exposed-unauthenticated',
      detail: pageLooksLikeLoginWall
        ? 'Target protected URL serves a login prompt at HTTP 200.'
        : 'Protected route path returned HTTP 200 without a visible login gate (verify server-side auth).'
    });
  }

  await Promise.all(candidatesToVerify.map(async (candidate) => {
    try {
      const safety = await isSafeUrl(candidate.url);
      if (!safety.safe) {
        protectedRoutes.push({
          path: candidate.path,
          source: candidate.source,
          statusCode: null,
          classification: 'not-checked',
          detail: 'Skipped due to SSRF safety boundary.'
        });
        return;
      }

      const resp = await axios.get(candidate.url, {
        maxRedirects: 0,
        timeout: 3500,
        headers: {
          'User-Agent': USER_AGENT,
          'Accept': 'text/html,application/json;q=0.9,*/*;q=0.8'
        },
        validateStatus: () => true
      });

      const status = resp.status;
      const location = resp.headers?.location || '';
      const contentType = (resp.headers?.['content-type'] || '').toLowerCase();
      const bodyStr = typeof resp.data === 'string'
        ? resp.data
        : (resp.data && typeof resp.data === 'object' ? JSON.stringify(resp.data) : '');

      if (status === 401 || status === 403) {
        protectedRoutes.push({
          path: candidate.path,
          source: candidate.source,
          statusCode: status,
          classification: 'protected',
          detail: `Enforces server-side authentication (${status === 401 ? '401 Unauthorized' : '403 Forbidden'}).`
        });
      } else if (status >= 300 && status < 400) {
        const redirectsToLogin = LOGIN_WALL_PATH_REGEX.test(location);
        protectedRoutes.push({
          path: candidate.path,
          source: candidate.source,
          statusCode: status,
          classification: redirectsToLogin ? 'protected' : 'redirect',
          detail: redirectsToLogin
            ? `Redirects unauthenticated requests to auth gate (${location}).`
            : `Redirects (${status}) to ${location || 'another route'}.`
        });
      } else if (status === 404) {
        protectedRoutes.push({
          path: candidate.path,
          source: candidate.source,
          statusCode: 404,
          classification: 'not-found',
          detail: 'Route returned 404 Not Found.'
        });
      } else if (status >= 200 && status < 300) {
        if (contentType.includes('application/json')) {
          const looksError = /"(?:error|message)"\s*:\s*"[^"]*(?:unauth|forbidden|login|token)/i.test(bodyStr);
          protectedRoutes.push({
            path: candidate.path,
            source: candidate.source,
            statusCode: status,
            classification: looksError ? 'protected' : 'exposed-unauthenticated',
            detail: looksError
              ? 'API route returned JSON auth error at HTTP 200.'
              : 'Discovered API/protected path returned HTTP 200 JSON payload without authentication!'
          });
        } else {
          const $sub = cheerio.load(bodyStr.slice(0, 80000));
          const hasPwInput = $sub('input[type="password"]').length > 0;
          const bodySample = $sub('body').text().slice(0, 1500);
          const hasAuthWallText = /(sign\s*in|log\s*in|forgot\s*password|unauthorized|access\s*denied)/i.test(bodySample);

          if (hasPwInput || hasAuthWallText) {
            protectedRoutes.push({
              path: candidate.path,
              source: candidate.source,
              statusCode: status,
              classification: 'soft-login-wall',
              detail: 'Returns HTTP 200 with a login/auth prompt (verify no protected data leaks in initial HTML).'
            });
          } else {
            protectedRoutes.push({
              path: candidate.path,
              source: candidate.source,
              statusCode: status,
              classification: 'exposed-unauthenticated',
              detail: 'Discovered protected path returned HTTP 200 without redirecting or presenting a login gate!'
            });
          }
        }
      } else {
        protectedRoutes.push({
          path: candidate.path,
          source: candidate.source,
          statusCode: status,
          classification: 'other',
          detail: `Returned HTTP ${status}.`
        });
      }
    } catch (_) {
      protectedRoutes.push({
        path: candidate.path,
        source: candidate.source,
        statusCode: null,
        classification: 'not-checked',
        detail: 'Request timed out or failed.'
      });
    }
  }));

  // Any remaining discovered routes beyond the 5 verified
  for (const extra of Array.from(discoveredMap.values()).slice(5, 15)) {
    protectedRoutes.push({
      path: extra.path,
      source: extra.source,
      statusCode: null,
      classification: 'discovered-only',
      detail: 'Discovered protected route signature (beyond 5-route verification cap).'
    });
  }

  // Auth Checkup Checks List
  const checks = [];
  const hasLoginSurface = passwordInputs > 0 || currentPathIsProtected || cookiesAudit.authCookiesCount > 0;

  if (passwordInputs > 0) {
    checks.push({
      name: 'Login Form Transport',
      status: insecurePasswordForms === 0 ? 'pass' : 'fail',
      detail: insecurePasswordForms === 0
        ? 'Password form submits over HTTPS.'
        : `${insecurePasswordForms} password form(s) submit over insecure HTTP.`
    });
    checks.push({
      name: 'Login Form CSRF & Anti-Clickjacking',
      status: (formsMissingCsrfHint === 0 || cookiesAudit.authCookiesWithIssuesCount === 0) ? 'pass' : 'warn',
      detail: formsMissingCsrfHint > 0
        ? 'No explicit hidden CSRF token input detected in POST/login form (relying on SameSite/custom headers).'
        : 'Explicit CSRF token field/meta detected.'
    });
  }

  if (hasLoginSurface) {
    const cacheVal = (headers['cache-control'] || '').toLowerCase();
    const hasNoStore = cacheVal.includes('no-store') || cacheVal.includes('private');
    checks.push({
      name: 'Auth Response Caching',
      status: hasNoStore ? 'pass' : 'warn',
      detail: hasNoStore
        ? `Cache-Control (${headers['cache-control']}) prevents shared proxy caching.`
        : 'Auth/session page lacks Cache-Control: no-store, private (risk of CDN/proxy caching).'
    });
  }

  if (cookiesAudit.totalCookies > 0) {
    checks.push({
      name: 'Session & Cookie Flags',
      status: cookiesAudit.authCookiesWithIssuesCount > 0 ? 'fail' : (cookiesAudit.cookiesWithIssuesCount > 0 ? 'warn' : 'pass'),
      detail: cookiesAudit.cookiesWithIssuesCount === 0
        ? `All ${cookiesAudit.totalCookies} cookies enforce HttpOnly/Secure/SameSite cleanly.`
        : `${cookiesAudit.cookiesWithIssuesCount} of ${cookiesAudit.totalCookies} cookie(s) have missing HttpOnly, Secure, or SameSite flags.`
    });
  }

  if (htmlSecurity.storageSensitiveKeys.length > 0) {
    checks.push({
      name: 'Web Storage Token Exposure',
      status: 'warn',
      detail: `Auth-like keys found in localStorage/sessionStorage (${htmlSecurity.storageSensitiveKeys.join(', ')}) — readable by XSS compared to HttpOnly cookies.`
    });
  }

  if (hydrationLeakSignals.length > 0) {
    checks.push({
      name: 'SSR Auth Payload Leakage',
      status: 'fail',
      detail: hydrationLeakSignals.join('; ')
    });
  }

  if (corsAudit.allowsCredentialsWithWildcardOrReflection) {
    checks.push({
      name: 'Cross-Origin Credential Bypass (CORS)',
      status: 'fail',
      detail: corsAudit.summary
    });
  }

  const exposedCount = protectedRoutes.filter(r => r.classification === 'exposed-unauthenticated').length;
  const protectedCount = protectedRoutes.filter(r => r.classification === 'protected' || r.classification === 'soft-login-wall').length;

  return {
    loginFormsCount: passwordInputs,
    insecurePasswordForms,
    formsMissingCsrfHint,
    hydrationLeakSignals,
    cookiesAudit,
    corsAudit,
    protectedRoutes,
    discoveredProtectedCount: discoveredMap.size + (currentPathIsProtected ? 1 : 0),
    protectedVerifiedCount: protectedCount,
    exposedRoutesCount: exposedCount,
    checks
  };
}

/**
 * Audits search engine indexation status, robots.txt directives, sitemap.xml contents, and canonical consistency.
 */
function auditIndexation($, targetUrl, headers = {}, robotsTxtContent = '', sitemapXmlContent = '') {
  const parsed = new URL(targetUrl);
  const hostLower = parsed.hostname.toLowerCase();
  const isStagingDomain = /(^|\.)(staging|dev|test|qa|uat|preview|sandbox)\./i.test(hostLower);
  const pathIsSensitive = PROTECTED_PATH_REGEX.test(parsed.pathname) || LOGIN_WALL_PATH_REGEX.test(parsed.pathname);

  const metaRobots = $ ? ($('meta[name="robots"]').attr('content') || $('meta[name="googlebot"]').attr('content') || '').trim() : '';
  const xRobotsTag = headers['x-robots-tag'] || '';
  const combinedRobotsDirective = `${metaRobots} ${xRobotsTag}`.toLowerCase();
  const hasNoindex = combinedRobotsDirective.includes('noindex');
  const hasNofollow = combinedRobotsDirective.includes('nofollow');

  // Parse robots.txt
  const disallowedPaths = [];
  let robotsBlocksRoot = false;
  let inWildcardAgent = false;
  const sitemapLinksInRobots = [];

  if (robotsTxtContent) {
    const lines = robotsTxtContent.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim();
      if (!line) continue;

      const uaMatch = line.match(/^User-agent\s*:\s*(.+)$/i);
      if (uaMatch) {
        inWildcardAgent = uaMatch[1].trim() === '*';
        continue;
      }

      const disallowMatch = line.match(/^Disallow\s*:\s*(.*)$/i);
      if (disallowMatch) {
        const disPath = disallowMatch[1].trim();
        if (disPath) {
          disallowedPaths.push(disPath);
          if (inWildcardAgent && disPath === '/') {
            robotsBlocksRoot = true;
          }
        }
        continue;
      }

      const smMatch = line.match(/^Sitemap\s*:\s*(.+)$/i);
      if (smMatch) {
        sitemapLinksInRobots.push(smMatch[1].trim());
      }
    }
  }

  // Parse sitemap.xml
  const sitemapUrls = [];
  const sensitiveUrlsInSitemap = [];
  if (sitemapXmlContent) {
    const locMatches = sitemapXmlContent.match(/<loc>\s*([^<\s]+)\s*<\/loc>/gi) || [];
    for (const locTag of locMatches.slice(0, 500)) {
      const u = locTag.replace(/<\/?loc>/gi, '').trim();
      sitemapUrls.push(u);
      if (SENSITIVE_SITEMAP_REGEX.test(u) && sensitiveUrlsInSitemap.length < 10) {
        sensitiveUrlsInSitemap.push(u);
      }
    }
  }

  // Canonical check
  const canonicalUrl = $ ? ($('link[rel="canonical"]').attr('href') || '').trim() : '';
  const canonicalIssues = [];
  if (canonicalUrl) {
    try {
      const canonParsed = new URL(canonicalUrl, targetUrl);
      if (parsed.protocol === 'https:' && canonParsed.protocol === 'http:') {
        canonicalIssues.push('Canonical URL uses insecure http:// instead of https://');
      }
      if (/(^|\.)(staging|dev|test|localhost)\./i.test(canonParsed.hostname)) {
        canonicalIssues.push(`Canonical points to non-production domain (${canonParsed.hostname})`);
      }
    } catch (_) {
      canonicalIssues.push('Canonical URL is malformed');
    }
  }

  // Verdict
  let status = 'good';
  let summary = 'Production page is cleanly indexable with no sensitive sitemap leaks.';
  const issues = [];

  if ((isStagingDomain || pathIsSensitive) && !hasNoindex) {
    status = 'poor';
    issues.push(
      isStagingDomain
        ? 'Non-production/staging domain is missing noindex directive — risk of search engine indexing.'
        : 'Sensitive/auth path lacks noindex / X-Robots-Tag: noindex.'
    );
  } else if (!isStagingDomain && !pathIsSensitive && (hasNoindex || robotsBlocksRoot)) {
    status = 'poor';
    issues.push(
      robotsBlocksRoot
        ? 'robots.txt contains "Disallow: /" for User-agent: *, blocking the entire production site from search engines.'
        : 'Production page has active noindex directive blocking search indexation.'
    );
  }

  if (sensitiveUrlsInSitemap.length > 0) {
    status = status === 'poor' ? 'poor' : 'needs-improvement';
    issues.push(`${sensitiveUrlsInSitemap.length} sensitive/auth/admin URL(s) exposed inside sitemap.xml.`);
  }

  if (canonicalIssues.length > 0) {
    status = status === 'poor' ? 'poor' : 'needs-improvement';
    issues.push(...canonicalIssues);
  }

  if (issues.length > 0) {
    summary = issues[0];
  }

  return {
    isIndexable: !hasNoindex && !robotsBlocksRoot,
    hasNoindex,
    hasNofollow,
    metaRobots: metaRobots || null,
    xRobotsTag: xRobotsTag || null,
    isStagingDomain,
    robotsTxtPresent: !!robotsTxtContent,
    robotsBlocksRoot,
    disallowedPaths: disallowedPaths.slice(0, 20),
    sitemapLinksInRobots,
    sitemapPresent: !!sitemapXmlContent,
    sitemapUrlCount: sitemapUrls.length,
    sensitiveUrlsInSitemap,
    canonicalUrl: canonicalUrl || null,
    canonicalIssues,
    issues,
    status,
    summary
  };
}

/**
 * Checks /.well-known/security.txt and passive DNS hygiene (SPF, DMARC, CAA).
 */
async function auditProductionHygiene(targetUrl) {
  const parsed = new URL(targetUrl);
  const hostname = parsed.hostname;
  const rootDomain = hostname.replace(/^www\./i, '');

  // 1. Check /.well-known/security.txt
  let hasSecurityTxt = false;
  try {
    const secTxtUrl = new URL('/.well-known/security.txt', parsed.origin).href;
    const safety = await isSafeUrl(secTxtUrl);
    if (safety.safe) {
      const resp = await axios.get(secTxtUrl, {
        maxRedirects: 1,
        timeout: 2500,
        headers: { 'User-Agent': USER_AGENT },
        validateStatus: (s) => s === 200
      });
      if (typeof resp.data === 'string' && /contact:/i.test(resp.data)) {
        hasSecurityTxt = true;
      }
    }
  } catch (_) {}

  // 2. Passive DNS records (SPF, DMARC, CAA) with tight 2s timeout
  const dnsAudit = {
    spf: false,
    dmarc: false,
    caa: false
  };

  try {
    const [txtRecords, dmarcRecords, caaRecords] = await Promise.all([
      withTimeout(dns.resolveTxt(rootDomain).catch(() => []), 2000, []),
      withTimeout(dns.resolveTxt(`_dmarc.${rootDomain}`).catch(() => []), 2000, []),
      withTimeout(dns.resolveCaa(rootDomain).catch(() => []), 2000, [])
    ]);

    dnsAudit.spf = Array.isArray(txtRecords) && txtRecords.some(chunks => chunks.join('').toLowerCase().includes('v=spf1'));
    dnsAudit.dmarc = Array.isArray(dmarcRecords) && dmarcRecords.some(chunks => chunks.join('').toLowerCase().includes('v=dmarc1'));
    dnsAudit.caa = Array.isArray(caaRecords) && caaRecords.length > 0;
  } catch (_) {}

  return {
    hasSecurityTxt,
    dns: dnsAudit
  };
}

/**
 * Evaluates the 6 standardized Security & Production Readiness Vitals cards.
 */
function evaluateSecurityVitals({
  tlsDetails,
  headersAuditSummary,
  packageAudit,
  authAudit,
  indexationAudit,
  htmlSecurity
}) {
  // 1. TLS
  let tlsStatus = 'good';
  let tlsValue = `${tlsDetails.protocol || 'TLS'}`;
  if (!tlsDetails.isHttps || tlsDetails.isExpired || tlsDetails.isDeprecatedProtocol) {
    tlsStatus = 'poor';
    tlsValue = !tlsDetails.isHttps ? 'HTTP Only' : (tlsDetails.isExpired ? 'Cert Expired' : tlsDetails.protocol);
  } else if (!tlsDetails.authorized || tlsDetails.expiringSoon || !tlsDetails.redirectsHttpToHttps) {
    tlsStatus = 'needs-improvement';
    tlsValue = tlsDetails.daysRemaining !== null ? `${tlsDetails.protocol} · ${tlsDetails.daysRemaining}d` : tlsDetails.protocol;
  } else if (tlsDetails.daysRemaining !== null) {
    tlsValue = `${tlsDetails.protocol} · ${tlsDetails.daysRemaining}d`;
  }

  // 2. HEADERS
  let headersStatus = 'good';
  if (headersAuditSummary.scorePercent < 50) headersStatus = 'poor';
  else if (headersAuditSummary.scorePercent < 80) headersStatus = 'needs-improvement';

  // 3. PACKAGES
  const pkgSum = packageAudit.summary;
  let pkgStatus = 'good';
  let pkgValue = pkgSum.totalWithVersions === 0 ? 'None Exposed' : `${pkgSum.totalWithVersions} Current`;
  if (pkgSum.vulnerableCount > 0) {
    pkgStatus = 'poor';
    pkgValue = `${pkgSum.vulnerableCount} CVE Risk`;
  } else if (pkgSum.eolCount > 0 || pkgSum.needsUpdateCount > 0) {
    pkgStatus = 'needs-improvement';
    const outdatedTotal = pkgSum.eolCount + pkgSum.needsUpdateCount;
    pkgValue = `${outdatedTotal} Update${outdatedTotal > 1 ? 's' : ''} Needed`;
  }

  // 4. AUTH
  let authStatus = 'good';
  let authValue = 'Hardened';
  const hasAuthFailure = authAudit.checks.some(c => c.status === 'fail') || htmlSecurity.exposedSecretsCount > 0;
  const hasAuthWarning = authAudit.checks.some(c => c.status === 'warn') || authAudit.corsAudit.status === 'warning';
  if (hasAuthFailure) {
    authStatus = 'poor';
    authValue = htmlSecurity.exposedSecretsCount > 0 ? 'Secret Leak' : 'Auth Risk';
  } else if (hasAuthWarning) {
    authStatus = 'needs-improvement';
    authValue = `${authAudit.cookiesAudit.cookiesWithIssuesCount || 1} Hardening Gap`;
  } else if (authAudit.cookiesAudit.totalCookies === 0 && authAudit.loginFormsCount === 0) {
    authValue = 'No Active Auth';
  }

  // 5. ROUTES
  let routesStatus = 'good';
  let routesValue = authAudit.discoveredProtectedCount === 0
    ? '0 Discovered'
    : `${authAudit.protectedVerifiedCount} Auth-Gated`;
  if (authAudit.exposedRoutesCount > 0) {
    routesStatus = 'poor';
    routesValue = `${authAudit.exposedRoutesCount} Exposed`;
  } else if (authAudit.protectedRoutes.some(r => r.classification === 'soft-login-wall')) {
    routesStatus = 'needs-improvement';
    routesValue = `${authAudit.protectedVerifiedCount} Soft Gate`;
  }

  // 6. INDEX
  let indexStatus = indexationAudit.status || 'good';
  let indexValue = indexationAudit.isIndexable ? 'Indexable' : 'Noindex Active';
  if (indexStatus === 'poor') {
    indexValue = indexationAudit.robotsBlocksRoot ? 'Blocked (/)' : (indexationAudit.hasNoindex ? 'Noindex Risk' : 'Expose Risk');
  } else if (indexStatus === 'needs-improvement') {
    indexValue = indexationAudit.sensitiveUrlsInSitemap.length > 0
      ? `${indexationAudit.sensitiveUrlsInSitemap.length} Sitemap Leak`
      : 'Canonical Issue';
  }

  return {
    tls: {
      name: 'HTTPS & TLS Certificate',
      acronym: 'TLS',
      value: tlsValue,
      unit: '',
      raw: tlsDetails.daysRemaining || 0,
      status: tlsStatus,
      benchmark: 'HTTPS + Valid TLS ≥ 1.2',
      category: 'Transport',
      description: 'Verifies HTTPS encryption, HTTP->HTTPS redirection, protocol strength, and certificate expiry.'
    },
    headers: {
      name: 'Security Headers Posture',
      acronym: 'HEADERS',
      value: `${headersAuditSummary.presentCount}/${headersAuditSummary.totalChecked}`,
      unit: 'headers',
      raw: headersAuditSummary.scorePercent,
      status: headersStatus,
      benchmark: 'HSTS + CSP + Frame + Nosniff',
      category: 'Defense',
      description: 'Audits HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, and COOP.'
    },
    packages: {
      name: 'Dependencies & Versions',
      acronym: 'PACKAGES',
      value: pkgValue,
      unit: '',
      raw: pkgSum.vulnerableCount + pkgSum.eolCount + pkgSum.needsUpdateCount,
      status: pkgStatus,
      benchmark: '0 Known CVEs / Current',
      category: 'Patching',
      description: 'Detects exposed JS libraries, CMS versions, and server headers against latest releases & CVE advisories.'
    },
    auth: {
      name: 'Auth, Cookies & Secrets',
      acronym: 'AUTH',
      value: authValue,
      unit: '',
      raw: authAudit.cookiesAudit.cookiesWithIssuesCount + htmlSecurity.exposedSecretsCount,
      status: authStatus,
      benchmark: 'HttpOnly + Secure + SameSite',
      category: 'Identity',
      description: 'Inspects session cookie flags, login HTTPS/CSRF posture, CORS credential policy, and exposed secrets.'
    },
    routes: {
      name: 'Protected Route Gating',
      acronym: 'ROUTES',
      value: routesValue,
      unit: '',
      raw: authAudit.exposedRoutesCount,
      status: routesStatus,
      benchmark: '0 Unauthenticated Routes',
      category: 'Access Control',
      description: 'Detects admin/dashboard/private links from HTML, robots.txt, and sitemap and verifies unauthenticated gating.'
    },
    index: {
      name: 'Indexation & Exposure Check',
      acronym: 'INDEX',
      value: indexValue,
      unit: '',
      raw: indexationAudit.sensitiveUrlsInSitemap.length,
      status: indexStatus,
      benchmark: 'Prod Indexable, Admin Noindex',
      category: 'Visibility',
      description: 'Validates meta robots, X-Robots-Tag, robots.txt Disallow rules, and sitemap.xml for sensitive URL leaks.'
    }
  };
}

/**
 * Generates actionable Security & Production recommendations.
 */
function buildSecurityRecommendations({
  tlsDetails,
  headersAuditSummary,
  packageAudit,
  authAudit,
  indexationAudit,
  htmlSecurity,
  hygiene
}) {
  const recs = [];

  // 1. HTTPS & TLS
  if (!tlsDetails.isHttps) {
    recs.push({
      severity: 'critical',
      issue: 'Site Not Served Over HTTPS',
      description: 'The target URL operates over unencrypted HTTP, exposing traffic, credentials, and cookies to interception.',
      fix: 'Provision a TLS certificate (e.g. Let\'s Encrypt or Cloudflare SSL), enforce HTTPS on port 443, and redirect all HTTP traffic.'
    });
  } else if (tlsDetails.isExpired || !tlsDetails.authorized) {
    recs.push({
      severity: 'critical',
      issue: tlsDetails.isExpired ? 'Expired TLS Certificate' : 'Untrusted TLS Certificate Chain',
      description: `TLS validation failed (${tlsDetails.authorizationError || 'certificate expired'}). Browsers will block users with security warnings.`,
      fix: 'Renew and install a valid full-chain SSL/TLS certificate from a trusted Certificate Authority immediately.'
    });
  } else if (tlsDetails.expiringSoon || tlsDetails.isDeprecatedProtocol || !tlsDetails.redirectsHttpToHttps) {
    recs.push({
      severity: 'improve',
      issue: tlsDetails.expiringSoon ? 'TLS Certificate Expiring Soon' : 'TLS / Redirect Hardening Recommended',
      description: tlsDetails.expiringSoon
        ? `TLS certificate expires in ${tlsDetails.daysRemaining} days (${tlsDetails.validTo}).`
        : !tlsDetails.redirectsHttpToHttps
          ? 'Plain HTTP requests did not return an immediate redirect to HTTPS.'
          : `Deprecated TLS protocol (${tlsDetails.protocol}) is negotiated.`,
      fix: 'Automate certificate renewal (ACME/Certbot), disable TLS 1.0/1.1, and configure 301 HTTP->HTTPS redirects.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Strong HTTPS & TLS Configuration',
      description: `Valid ${tlsDetails.protocol} certificate active (${tlsDetails.daysRemaining ?? 'valid'} days remaining${tlsDetails.issuer ? `, issued by ${tlsDetails.issuer}` : ''}).`,
      fix: 'Keep automated certificate renewal enabled.'
    });
  }

  // 2. Security Headers
  const missingHeaders = headersAuditSummary.headersAudit.filter(h => h.status === 'missing').map(h => h.header);
  const weakHeaders = headersAuditSummary.headersAudit.filter(h => h.status === 'weak').map(h => h.header);
  if (missingHeaders.includes('Content-Security-Policy') || missingHeaders.includes('Strict-Transport-Security') || headersAuditSummary.scorePercent < 50) {
    recs.push({
      severity: headersAuditSummary.scorePercent < 45 ? 'critical' : 'improve',
      issue: 'Missing Essential HTTP Security Headers',
      description: `Security header coverage is ${headersAuditSummary.scorePercent}% (${headersAuditSummary.presentCount}/${headersAuditSummary.totalChecked} strict). Missing: ${missingHeaders.join(', ') || 'none'}${weakHeaders.length ? `; Weak: ${weakHeaders.join(', ')}` : ''}.`,
      fix: 'Configure Helmet / reverse-proxy headers to emit Strict-Transport-Security, Content-Security-Policy, X-Content-Type-Options: nosniff, X-Frame-Options, and Referrer-Policy.'
    });
  } else if (weakHeaders.length > 0 || missingHeaders.length > 0) {
    recs.push({
      severity: 'improve',
      issue: 'Security Headers Can Be Tightened',
      description: `Header coverage is ${headersAuditSummary.scorePercent}%. Remaining gaps: ${[...missingHeaders, ...weakHeaders].join(', ')}.`,
      fix: 'Tighten CSP directives to remove unsafe-inline/unsafe-eval and add Permissions-Policy and COOP headers.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Comprehensive Security Headers Active',
      description: `All ${headersAuditSummary.totalChecked} audited HTTP security headers (HSTS, CSP, Frame, Nosniff, Referrer, Permissions, COOP) are strictly enforced.`,
      fix: 'Monitor CSP violation reports periodically.'
    });
  }

  // 3. Package Updates & CVEs
  const vulnPkgs = packageAudit.packages.filter(p => p.updateStatus === 'vulnerable');
  const updatePkgs = packageAudit.packages.filter(p => p.updateStatus === 'needs-update' || p.updateStatus === 'eol');
  if (vulnPkgs.length > 0) {
    const names = vulnPkgs.map(p => `${p.name} v${p.detectedVersion} (${p.advisories.map(a => a.id).join(', ')})`).join('; ');
    recs.push({
      severity: 'critical',
      issue: 'Vulnerable Package Versions Detected (CVEs)',
      description: `Detected libraries with known security vulnerabilities: ${names}.`,
      fix: `Upgrade affected packages immediately: ${vulnPkgs.map(p => `${p.name} -> ${p.latestVersion}`).join(', ')}.`
    });
  } else if (updatePkgs.length > 0) {
    const names = updatePkgs.map(p => `${p.name} v${p.detectedVersion} (latest: ${p.latestVersion}${p.isEol ? ', EOL' : ''})`).join('; ');
    recs.push({
      severity: 'improve',
      issue: 'Packages & Dependencies Need Version Update',
      description: `Outdated or End-of-Life software versions detected: ${names}.`,
      fix: 'Update frontend dependencies and server/CMS versions to supported LTS releases and run npm audit.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Dependencies & Runtime Versions Healthy',
      description: packageAudit.summary.totalWithVersions > 0
        ? `All ${packageAudit.summary.totalWithVersions} versioned libraries detected match current non-vulnerable releases.`
        : 'No outdated or vulnerable library versions were publicly exposed in client assets or server headers.',
      fix: 'Continue running automated dependency updates (Dependabot/Renovate) in CI.'
    });
  }

  // 4. Unexpected Auth Bypass & Protected Route Exposure
  if (authAudit.exposedRoutesCount > 0 || authAudit.hydrationLeakSignals.length > 0 || authAudit.corsAudit.allowsCredentialsWithWildcardOrReflection) {
    const details = [];
    if (authAudit.exposedRoutesCount > 0) {
      const paths = authAudit.protectedRoutes.filter(r => r.classification === 'exposed-unauthenticated').map(r => r.path).join(', ');
      details.push(`Unauthenticated HTTP 200 response on discovered protected route(s): ${paths}`);
    }
    if (authAudit.hydrationLeakSignals.length > 0) {
      details.push(authAudit.hydrationLeakSignals.join('; '));
    }
    if (authAudit.corsAudit.allowsCredentialsWithWildcardOrReflection) {
      details.push(authAudit.corsAudit.summary);
    }
    recs.push({
      severity: 'critical',
      issue: 'Potential Auth Bypass / Protected Route Exposure',
      description: details.join(' | '),
      fix: 'Enforce authentication and RBAC checks inside server-side route handlers/API endpoints (never rely solely on client-side redirects), return 401/302 before rendering data, and restrict CORS Allow-Origin to an explicit allowlist.'
    });
  } else if (authAudit.protectedVerifiedCount > 0) {
    recs.push({
      severity: 'good',
      issue: 'Protected Routes Properly Auth-Gated',
      description: `Verified ${authAudit.protectedVerifiedCount} discovered protected route(s) return 401/403, login redirects, or login gates for unauthenticated requests.`,
      fix: 'Ensure backend API endpoints behind these routes validate session/JWT tokens on every request.'
    });
  }

  // 5. Auth Checkup: Cookies, Secrets & Login Hygiene
  if (htmlSecurity.exposedSecretsCount > 0 || authAudit.insecurePasswordForms > 0) {
    recs.push({
      severity: 'critical',
      issue: htmlSecurity.exposedSecretsCount > 0 ? 'Exposed Secret / Token Pattern in HTML' : 'Insecure Login Form Submission',
      description: htmlSecurity.exposedSecretsCount > 0
        ? `Detected ${htmlSecurity.exposedSecretsCount} credential/token pattern(s): ${htmlSecurity.exposedSecrets.map(s => `${s.type} (${s.preview})`).join(', ')}.`
        : `${authAudit.insecurePasswordForms} password form(s) submit over unencrypted HTTP.`,
      fix: 'Rotate any exposed API keys/secrets immediately, move secrets exclusively to server environment variables, and serve all authentication forms over HTTPS.'
    });
  } else if (authAudit.cookiesAudit.cookiesWithIssuesCount > 0 || htmlSecurity.storageSensitiveKeys.length > 0 || authAudit.formsMissingCsrfHint > 0) {
    const items = [];
    if (authAudit.cookiesAudit.cookiesWithIssuesCount > 0) {
      items.push(`${authAudit.cookiesAudit.cookiesWithIssuesCount} cookie(s) missing HttpOnly/Secure/SameSite attributes`);
    }
    if (htmlSecurity.storageSensitiveKeys.length > 0) {
      items.push(`auth-like Web Storage keys (${htmlSecurity.storageSensitiveKeys.join(', ')})`);
    }
    if (authAudit.formsMissingCsrfHint > 0) {
      items.push('POST/login form lacks explicit CSRF token field');
    }
    recs.push({
      severity: 'improve',
      issue: 'Authentication & Session Hardening Opportunities',
      description: items.join('; ') + '.',
      fix: 'Set HttpOnly, Secure, and SameSite=Lax/Strict on session cookies, include anti-CSRF tokens on state-changing forms, and avoid storing bearer tokens in localStorage.'
    });
  } else if (authAudit.cookiesAudit.totalCookies > 0 || authAudit.loginFormsCount > 0) {
    recs.push({
      severity: 'good',
      issue: 'Authentication & Cookie Posture Hardened',
      description: 'Session cookies, login transport, and token boundaries follow production security best practices.',
      fix: 'Maintain strict session expiration and CSRF verification.'
    });
  }

  // 6. Indexed Check
  if (indexationAudit.status === 'poor') {
    recs.push({
      severity: 'critical',
      issue: 'Critical Indexation Configuration Issue',
      description: indexationAudit.issues.join(' '),
      fix: indexationAudit.isStagingDomain || !indexationAudit.isIndexable
        ? 'Review meta robots / X-Robots-Tag and robots.txt Disallow rules: ensure production pages are indexable while staging/admin routes emit X-Robots-Tag: noindex.'
        : 'Add <meta name="robots" content="noindex, nofollow"> and X-Robots-Tag: noindex on sensitive/non-production routes.'
    });
  } else if (indexationAudit.status === 'needs-improvement') {
    recs.push({
      severity: 'improve',
      issue: 'Indexation & Sitemap Hygiene Warning',
      description: indexationAudit.issues.join(' '),
      fix: 'Exclude admin, login, checkout, and parameterized URLs from sitemap.xml and ensure canonical links point to HTTPS production URLs.'
    });
  } else {
    recs.push({
      severity: 'good',
      issue: 'Production Indexation Hygiene Verified',
      description: indexationAudit.summary,
      fix: 'Continue auditing sitemap.xml and robots.txt on releases.'
    });
  }

  // 7. Mixed Content, SRI, Dev Artifacts & Production Hygiene
  if (htmlSecurity.mixedContentCount > 0 || htmlSecurity.stackTraceDetected || htmlSecurity.devBuildDetected) {
    recs.push({
      severity: htmlSecurity.stackTraceDetected ? 'critical' : 'improve',
      issue: 'Production Build / Client Asset Security Issues',
      description: [
        htmlSecurity.mixedContentCount > 0 ? `${htmlSecurity.mixedContentCount} insecure HTTP mixed-content resource(s)` : null,
        htmlSecurity.devBuildDetected ? htmlSecurity.devSignals.join(', ') : null,
        htmlSecurity.stackTraceDetected ? 'Server stack trace/error dump detected in HTML' : null
      ].filter(Boolean).join('; ') + '.',
      fix: 'Migrate all asset URLs to HTTPS, deploy minified production builds without stack traces, and disable source map exposure in public builds.'
    });
  }

  if (htmlSecurity.missingSriCount > 0 || htmlSecurity.unsafeTargetBlankCount > 0 || !hygiene.hasSecurityTxt || (!hygiene.dns.spf && !hygiene.dns.dmarc)) {
    const hygieneItems = [];
    if (htmlSecurity.missingSriCount > 0) hygieneItems.push(`${htmlSecurity.missingSriCount} third-party script/stylesheet(s) missing Subresource Integrity (SRI)`);
    if (htmlSecurity.unsafeTargetBlankCount > 0) hygieneItems.push(`${htmlSecurity.unsafeTargetBlankCount} target="_blank" link(s) missing rel="noopener noreferrer"`);
    if (!hygiene.hasSecurityTxt) hygieneItems.push('no /.well-known/security.txt');
    if (!hygiene.dns.dmarc) hygieneItems.push('no DMARC DNS policy');

    recs.push({
      severity: 'improve',
      issue: 'Production Security & Domain Hygiene Gaps',
      description: `Found hardening items: ${hygieneItems.join(', ')}.`,
      fix: 'Add integrity="..." hashes to external CDN scripts, add rel="noopener noreferrer" to external tabs, publish /.well-known/security.txt, and configure SPF/DMARC/CAA DNS records.'
    });
  }

  return recs;
}

/**
 * Orchestrates the complete passive Security & Production Readiness Audit.
 */
async function runSecurityScan({
  url,
  html = '',
  responseHeaders = {},
  robotsTxtContent = '',
  sitemapXmlContent = '',
  puppeteerResult = null
}) {
  const normalizedHeaders = normalizeHeaders(responseHeaders);
  const $ = cheerio.load(html || '');
  const browserGlobals = puppeteerResult?.browserGlobals || {};
  const puppeteerCookies = puppeteerResult?.securityData?.cookies || [];
  const puppeteerSecurityData = puppeteerResult?.securityData || {};

  // Extract versions & run passive checks in parallel where possible
  const detectedVersions = extractDetectedVersions($, html, normalizedHeaders, browserGlobals);

  const [tlsDetails, corsAudit, packageAudit, hygiene] = await Promise.all([
    auditTransportAndTls(url),
    auditCorsPosture(url, normalizedHeaders),
    auditPackages(detectedVersions, { fetchLiveOsv: true }),
    auditProductionHygiene(url)
  ]);

  const headersAuditSummary = auditSecurityHeaders(normalizedHeaders, tlsDetails.isHttps);
  const cookiesAudit = auditCookies(normalizedHeaders['set-cookie'] || [], puppeteerCookies, tlsDetails.isHttps);
  const htmlSecurity = auditHtmlAndClientSecurity($, html, url, puppeteerSecurityData);

  const authAudit = await auditAuthAndProtectedRoutes(
    $,
    html,
    url,
    normalizedHeaders,
    robotsTxtContent,
    sitemapXmlContent,
    cookiesAudit,
    corsAudit,
    htmlSecurity
  );

  const indexationAudit = auditIndexation($, url, normalizedHeaders, robotsTxtContent, sitemapXmlContent);

  const securityVitals = evaluateSecurityVitals({
    tlsDetails,
    headersAuditSummary,
    packageAudit,
    authAudit,
    indexationAudit,
    htmlSecurity
  });

  const recommendations = buildSecurityRecommendations({
    tlsDetails,
    headersAuditSummary,
    packageAudit,
    authAudit,
    indexationAudit,
    htmlSecurity,
    hygiene
  });

  return {
    metrics: {
      isHttps: tlsDetails.isHttps,
      tlsValid: tlsDetails.authorized && !tlsDetails.isExpired,
      tlsProtocol: tlsDetails.protocol,
      tlsDaysRemaining: tlsDetails.daysRemaining,
      redirectsHttpToHttps: tlsDetails.redirectsHttpToHttps,
      headersScorePercent: headersAuditSummary.scorePercent,
      headersPresentCount: headersAuditSummary.presentCount,
      headersTotalCount: headersAuditSummary.totalChecked,
      serverLeakCount: headersAuditSummary.serverLeakHeaders.length,
      corsStatus: corsAudit.status,
      vulnerablePackagesCount: packageAudit.summary.vulnerableCount,
      outdatedPackagesCount: packageAudit.summary.eolCount + packageAudit.summary.needsUpdateCount,
      authCookiesCount: cookiesAudit.authCookiesCount,
      cookiesWithIssuesCount: cookiesAudit.cookiesWithIssuesCount,
      exposedSecretsCount: htmlSecurity.exposedSecretsCount,
      insecurePasswordForms: authAudit.insecurePasswordForms,
      exposedRoutesCount: authAudit.exposedRoutesCount,
      protectedVerifiedCount: authAudit.protectedVerifiedCount,
      isIndexable: indexationAudit.isIndexable,
      indexationStatus: indexationAudit.status,
      sensitiveSitemapCount: indexationAudit.sensitiveUrlsInSitemap.length,
      mixedContentCount: htmlSecurity.mixedContentCount,
      missingSriCount: htmlSecurity.missingSriCount,
      unsafeTargetBlankCount: htmlSecurity.unsafeTargetBlankCount,
      sourceMapsExposed: htmlSecurity.sourceMapsExposed,
      devBuildDetected: htmlSecurity.devBuildDetected,
      stackTraceDetected: htmlSecurity.stackTraceDetected,
      hasSecurityTxt: hygiene.hasSecurityTxt,
      dnsHydrated: hygiene.dns
    },
    securityVitals,
    tlsDetails,
    headersAudit: headersAuditSummary.headersAudit,
    serverLeakHeaders: headersAuditSummary.serverLeakHeaders,
    packageUpdates: packageAudit.packages,
    packageSummary: packageAudit.summary,
    authAudit: {
      loginFormsCount: authAudit.loginFormsCount,
      insecurePasswordForms: authAudit.insecurePasswordForms,
      formsMissingCsrfHint: authAudit.formsMissingCsrfHint,
      hydrationLeakSignals: authAudit.hydrationLeakSignals,
      cookies: cookiesAudit.cookies,
      cookiesSummary: {
        totalCookies: cookiesAudit.totalCookies,
        authCookiesCount: cookiesAudit.authCookiesCount,
        cookiesWithIssuesCount: cookiesAudit.cookiesWithIssuesCount
      },
      corsAudit,
      checks: authAudit.checks
    },
    protectedRoutes: authAudit.protectedRoutes,
    indexationAudit,
    productionHygiene: {
      ...htmlSecurity,
      hasSecurityTxt: hygiene.hasSecurityTxt,
      dns: hygiene.dns
    },
    recommendations
  };
}

module.exports = {
  runSecurityScan,
  auditSecurityHeaders,
  auditCookies,
  auditIndexation
};
