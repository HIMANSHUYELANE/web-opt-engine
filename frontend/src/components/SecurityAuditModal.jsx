import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  Package,
  KeyRound,
  Search,
  Globe,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Server,
  Cookie,
  FileCode2,
  ExternalLink
} from 'lucide-react';

export default function SecurityAuditModal({
  isOpen,
  onClose,
  securityDetails = null,
  securityScore = null,
  targetUrl = ''
}) {
  const [activeSection, setActiveSection] = useState('headers'); // 'headers' | 'packages' | 'auth' | 'indexation'

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const tls = securityDetails?.tlsDetails || {};
  const headers = securityDetails?.headersAudit || [];
  const serverLeaks = securityDetails?.serverLeakHeaders || [];
  const packages = securityDetails?.packageUpdates || [];
  const packageSummary = securityDetails?.packageSummary || {};
  const authAudit = securityDetails?.authAudit || {};
  const protectedRoutes = securityDetails?.protectedRoutes || [];
  const indexation = securityDetails?.indexationAudit || {};
  const hygiene = securityDetails?.productionHygiene || {};

  const statusPill = (status) => {
    if (status === 'present' || status === 'pass' || status === 'protected' || status === 'up-to-date' || status === 'good' || status === 'safe') {
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    }
    if (status === 'weak' || status === 'warn' || status === 'soft-login-wall' || status === 'needs-update' || status === 'needs-improvement' || status === 'warning' || status === 'eol') {
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    }
    if (status === 'missing' || status === 'fail' || status === 'exposed-unauthenticated' || status === 'vulnerable' || status === 'poor' || status === 'critical') {
      return 'bg-red-500/15 text-red-400 border-red-500/30';
    }
    return 'bg-dark-800 text-gray-400 border-white/10';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-dark-950/85 backdrop-blur-md animate-fade-in">
      <div className="absolute inset-0" onClick={onClose}></div>

      <div className="glass-panel border-white/10 rounded-3xl max-w-4xl w-full p-6 md:p-8 shadow-2xl relative overflow-hidden animate-scale-up max-h-[90vh] flex flex-col">
        <div className="absolute -top-16 -right-16 w-40 h-40 bg-sky-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>

        {/* Header */}
        <div className="flex justify-between items-start border-b border-white/5 pb-4 mb-5 shrink-0 relative z-10">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-sky-400" />
                <span>Security & Production Audit</span>
              </h2>
              {typeof securityScore === 'number' && (
                <span className={`text-xs font-black px-2.5 py-1 rounded-lg border ${
                  securityScore >= 80
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : securityScore >= 50
                      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      : 'bg-red-500/15 text-red-400 border-red-500/30'
                }`}>
                  Score: {securityScore}/100
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-gray-400 bg-dark-900 border border-white/5 px-2.5 py-1 rounded-md max-w-max">
              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate font-semibold max-w-[360px]">{targetUrl}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-dark-800/80 border border-white/5 text-gray-400 hover:text-white hover:bg-dark-700/80 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 bg-dark-900/80 p-1.5 rounded-2xl border border-white/5 mb-5 shrink-0 relative z-10">
          {[
            { id: 'headers', label: 'TLS & Headers', icon: Lock },
            { id: 'packages', label: `Packages & CVEs (${packages.length})`, icon: Package },
            { id: 'auth', label: `Auth & Routes (${protectedRoutes.length})`, icon: KeyRound },
            { id: 'indexation', label: 'Index & Prod Hygiene', icon: Search }
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSection(tab.id)}
                className={`text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all ${
                  activeSection === tab.id
                    ? 'bg-gradient-to-r from-sky-500/25 to-brand-purple/25 border border-sky-500/40 text-white shadow'
                    : 'text-gray-400 hover:text-gray-200 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-5 relative z-10">
          {!securityDetails ? (
            <div className="glass-panel p-10 rounded-2xl text-center text-xs text-gray-400 border border-white/5">
              Security details were not captured for this legacy scan. Run a fresh scan to inspect TLS, headers, package updates, auth, protected routes, and indexation.
            </div>
          ) : (
            <>
              {/* TAB 1: TLS & HEADERS */}
              {activeSection === 'headers' && (
                <div className="space-y-5">
                  {/* TLS Summary Card */}
                  <div className="glass-panel p-4 rounded-2xl border border-white/5 space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                      {tls.isHttps ? <Lock className="w-4 h-4 text-emerald-400" /> : <Unlock className="w-4 h-4 text-red-400" />}
                      <span>Transport & TLS Certificate</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="bg-dark-900/70 p-3 rounded-xl border border-white/5">
                        <p className="text-[10px] text-gray-500 uppercase font-bold">Protocol</p>
                        <p className={`font-extrabold mt-1 ${tls.isHttps && !tls.isDeprecatedProtocol ? 'text-emerald-400' : 'text-red-400'}`}>
                          {tls.protocol || (tls.isHttps ? 'HTTPS' : 'HTTP')}
                        </p>
                      </div>
                      <div className="bg-dark-900/70 p-3 rounded-xl border border-white/5">
                        <p className="text-[10px] text-gray-500 uppercase font-bold">Trust Chain</p>
                        <p className={`font-extrabold mt-1 ${tls.authorized ? 'text-emerald-400' : 'text-red-400'}`}>
                          {tls.authorized ? 'Valid Trusted CA' : 'Untrusted / None'}
                        </p>
                      </div>
                      <div className="bg-dark-900/70 p-3 rounded-xl border border-white/5">
                        <p className="text-[10px] text-gray-500 uppercase font-bold">Cert Expiry</p>
                        <p className={`font-extrabold mt-1 ${tls.isExpired ? 'text-red-400' : tls.expiringSoon ? 'text-amber-400' : 'text-gray-200'}`}>
                          {tls.daysRemaining !== null && tls.daysRemaining !== undefined ? `${tls.daysRemaining} days left` : 'N/A'}
                        </p>
                      </div>
                      <div className="bg-dark-900/70 p-3 rounded-xl border border-white/5">
                        <p className="text-[10px] text-gray-500 uppercase font-bold">HTTP Redirect</p>
                        <p className={`font-extrabold mt-1 ${tls.redirectsHttpToHttps ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {tls.redirectsHttpToHttps ? 'Redirects to HTTPS' : 'Not Detected'}
                        </p>
                      </div>
                    </div>
                    {tls.issuer && (
                      <p className="text-[11px] text-gray-400">Issuer: <span className="text-gray-200 font-semibold">{tls.issuer}</span></p>
                    )}
                  </div>

                  {/* HTTP Security Headers */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-sky-400" />
                      <span>HTTP Security Headers Matrix</span>
                    </h3>
                    <div className="space-y-2">
                      {headers.map(h => (
                        <div key={h.header} className="bg-dark-900/70 border border-white/5 p-3.5 rounded-xl flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-white">{h.header}</span>
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${statusPill(h.status)}`}>
                              {h.status}
                            </span>
                          </div>
                          {h.value && (
                            <p className="text-[11px] font-mono text-sky-300/90 bg-dark-950/70 px-2.5 py-1.5 rounded-lg break-all">
                              {h.value}
                            </p>
                          )}
                          <p className="text-[11px] text-gray-400">{h.recommendation}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Server Info Leakage & CORS */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-dark-900/70 border border-white/5 p-4 rounded-2xl space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center gap-2">
                        <Server className="w-4 h-4 text-brand-purple" />
                        <span>Server Header Exposure</span>
                      </h4>
                      {serverLeaks.length === 0 ? (
                        <p className="text-xs text-emerald-400">No explicit runtime/version headers leaked (X-Powered-By / Server version hidden).</p>
                      ) : (
                        <div className="space-y-1.5">
                          {serverLeaks.map((leak, idx) => (
                            <div key={idx} className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg font-mono">
                              {leak.header}: {leak.value}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-dark-900/70 border border-white/5 p-4 rounded-2xl space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-sky-400" />
                        <span>CORS Policy Check</span>
                      </h4>
                      <span className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${statusPill(authAudit?.corsAudit?.status || 'safe')}`}>
                        {authAudit?.corsAudit?.status || 'safe'}
                      </span>
                      <p className="text-[11px] text-gray-300">{authAudit?.corsAudit?.summary || 'No permissive CORS issues detected.'}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: PACKAGES & VERSIONS */}
              {activeSection === 'packages' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="px-3 py-1 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 font-bold">
                      {packageSummary.vulnerableCount || 0} Vulnerable (CVE)
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                      {(packageSummary.needsUpdateCount || 0) + (packageSummary.eolCount || 0)} Needs Update / EOL
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
                      {packageSummary.upToDateCount || 0} Up-to-Date
                    </span>
                  </div>

                  {packages.length === 0 ? (
                    <div className="bg-dark-900/70 border border-white/5 p-8 rounded-2xl text-center space-y-2">
                      <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                      <p className="text-sm font-bold text-white">No Versioned Packages Publicly Exposed</p>
                      <p className="text-xs text-gray-400 max-w-md mx-auto">
                        Bundled production scripts and suppressed generator headers did not expose public library version numbers. Run Deep Scan to also inspect runtime browser globals.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {packages.map((pkg, idx) => (
                        <div key={idx} className="bg-dark-900/70 border border-white/5 p-4 rounded-2xl space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-extrabold text-sm text-white">{pkg.name}</span>
                              <span className="text-[10px] text-gray-500 ml-2 uppercase font-bold">{pkg.category}</span>
                            </div>
                            <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${statusPill(pkg.updateStatus)}`}>
                              {pkg.updateStatus === 'vulnerable'
                                ? `${pkg.advisories.length} Known CVE(s)`
                                : pkg.updateStatus === 'eol'
                                  ? 'End of Life'
                                  : pkg.updateStatus === 'needs-update'
                                    ? 'Update Needed'
                                    : pkg.updateStatus === 'up-to-date'
                                      ? 'Up to Date'
                                      : 'Version Detected'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-300">
                            <span>Detected: <code className="text-white font-bold bg-dark-950 px-1.5 py-0.5 rounded">v{pkg.detectedVersion}</code></span>
                            <span>Latest: <code className="text-emerald-400 font-bold bg-dark-950 px-1.5 py-0.5 rounded">{pkg.latestVersion}</code></span>
                            <span className="text-[11px] text-gray-500">Source: {pkg.source}</span>
                          </div>

                          {pkg.deprecatedNote && (
                            <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg">
                              {pkg.deprecatedNote}
                            </p>
                          )}

                          {pkg.advisories && pkg.advisories.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              {pkg.advisories.map((adv, aIdx) => (
                                <div key={aIdx} className="text-[11px] bg-red-950/40 border border-red-500/20 text-red-200 p-2.5 rounded-xl flex items-start gap-2">
                                  <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                                  <div>
                                    <span className="font-extrabold text-red-300">{adv.id}</span>{' '}
                                    <span className="uppercase text-[9px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 font-bold">{adv.severity}</span>
                                    <p className="text-gray-300 mt-0.5">{adv.summary}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: AUTH CHECKUP & PROTECTED ROUTES */}
              {activeSection === 'auth' && (
                <div className="space-y-5">
                  {/* Auth Posture Checks */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-brand-teal" />
                      <span>Authentication & Session Checkup</span>
                    </h3>
                    {(!authAudit.checks || authAudit.checks.length === 0) ? (
                      <p className="text-xs text-gray-400 bg-dark-900/70 p-4 rounded-xl border border-white/5">
                        No login forms, session cookies, or active auth indicators detected on the landing page.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {authAudit.checks.map((chk, idx) => (
                          <div key={idx} className="bg-dark-900/70 border border-white/5 p-3.5 rounded-xl flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-bold text-white">{chk.name}</p>
                              <p className="text-[11px] text-gray-400 mt-0.5">{chk.detail}</p>
                            </div>
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border shrink-0 ${statusPill(chk.status)}`}>
                              {chk.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Protected Routes Discovery & Unexpected Auth Bypass Verification */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-sky-400" />
                      <span>Protected Route Detection & Auth-Gate Verification</span>
                    </h3>
                    {protectedRoutes.length === 0 ? (
                      <p className="text-xs text-gray-400 bg-dark-900/70 p-4 rounded-xl border border-white/5">
                        No admin, dashboard, account, or private routes were referenced in HTML links, robots.txt, or sitemap.xml.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {protectedRoutes.map((route, idx) => (
                          <div key={idx} className="bg-dark-900/70 border border-white/5 p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <code className="text-xs font-bold text-white bg-dark-950 px-2 py-0.5 rounded">{route.path}</code>
                                <span className="text-[10px] text-gray-500">via {route.source}</span>
                                {route.statusCode && (
                                  <span className="text-[10px] font-mono text-gray-300 bg-dark-800 px-1.5 py-0.5 rounded">
                                    HTTP {route.statusCode}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-gray-400">{route.detail}</p>
                            </div>
                            <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-lg border shrink-0 self-start sm:self-center ${statusPill(route.classification)}`}>
                              {route.classification === 'exposed-unauthenticated'
                                ? 'Unauth Exposure Risk'
                                : route.classification === 'protected'
                                  ? 'Auth Protected'
                                  : route.classification === 'soft-login-wall'
                                    ? 'Login Gate (200)'
                                    : route.classification}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cookies Security Flags */}
                  {authAudit.cookies && authAudit.cookies.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                        <Cookie className="w-4 h-4 text-amber-400" />
                        <span>Cookie Security Attributes ({authAudit.cookies.length})</span>
                      </h3>
                      <div className="space-y-2">
                        {authAudit.cookies.map((cookie, idx) => (
                          <div key={idx} className="bg-dark-900/70 border border-white/5 p-3 rounded-xl flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <code className="text-xs font-bold text-white">{cookie.name}</code>
                                {cookie.isAuthLike && (
                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-brand-purple/20 text-brand-purple border border-brand-purple/30">
                                    Session / Auth
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] font-bold">
                                <span className={`px-1.5 py-0.5 rounded ${cookie.httpOnly ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                                  HttpOnly: {cookie.httpOnly ? 'Yes' : 'No'}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded ${cookie.secure ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                                  Secure: {cookie.secure ? 'Yes' : 'No'}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded ${cookie.sameSite ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
                                  SameSite: {cookie.sameSite || 'Unset'}
                                </span>
                              </div>
                            </div>
                            {cookie.issues?.length > 0 && (
                              <p className="text-[11px] text-amber-300">{cookie.issues.join(' · ')}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: INDEXATION & PRODUCTION HYGIENE */}
              {activeSection === 'indexation' && (
                <div className="space-y-5">
                  {/* Indexation Audit */}
                  <div className="bg-dark-900/70 border border-white/5 p-4 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                        <Search className="w-4 h-4 text-brand-pink" />
                        <span>Search Engine Indexation & Sitemap Check</span>
                      </h3>
                      <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${statusPill(indexation.status || 'good')}`}>
                        {indexation.isIndexable ? 'Indexable' : 'Blocked / Noindex'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-300">{indexation.summary}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="bg-dark-950/60 p-2.5 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 uppercase font-bold block">Meta Robots</span>
                        <span className="text-gray-200 font-semibold">{indexation.metaRobots || 'Default (index)'}</span>
                      </div>
                      <div className="bg-dark-950/60 p-2.5 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 uppercase font-bold block">X-Robots-Tag</span>
                        <span className="text-gray-200 font-semibold">{indexation.xRobotsTag || 'Not Set'}</span>
                      </div>
                      <div className="bg-dark-950/60 p-2.5 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 uppercase font-bold block">robots.txt</span>
                        <span className="text-gray-200 font-semibold">
                          {indexation.robotsTxtPresent ? `${indexation.disallowedPaths?.length || 0} Disallow rules` : 'Missing'}
                        </span>
                      </div>
                      <div className="bg-dark-950/60 p-2.5 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 uppercase font-bold block">sitemap.xml</span>
                        <span className="text-gray-200 font-semibold">
                          {indexation.sitemapPresent ? `${indexation.sitemapUrlCount || 0} URLs` : 'Missing'}
                        </span>
                      </div>
                    </div>

                    {indexation.sensitiveUrlsInSitemap?.length > 0 && (
                      <div className="bg-amber-950/30 border border-amber-500/20 p-3 rounded-xl space-y-1">
                        <p className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Sensitive / Auth Routes Found Inside sitemap.xml:</span>
                        </p>
                        <ul className="text-[11px] font-mono text-gray-300 list-disc pl-5 space-y-0.5">
                          {indexation.sensitiveUrlsInSitemap.map((u, i) => (
                            <li key={i} className="truncate">{u}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Production Hygiene Matrix */}
                  <div className="bg-dark-900/70 border border-white/5 p-4 rounded-2xl space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                      <FileCode2 className="w-4 h-4 text-brand-teal" />
                      <span>Production Readiness & Supply Chain Hygiene</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <div className="bg-dark-950/60 p-3 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 font-bold uppercase block">Mixed Content</span>
                        <span className={`font-extrabold ${hygiene.mixedContentCount > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                          {hygiene.mixedContentCount || 0} HTTP assets
                        </span>
                      </div>
                      <div className="bg-dark-950/60 p-3 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 font-bold uppercase block">Missing SRI Hashes</span>
                        <span className={`font-extrabold ${hygiene.missingSriCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {hygiene.missingSriCount || 0} CDN assets
                        </span>
                      </div>
                      <div className="bg-dark-950/60 p-3 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 font-bold uppercase block">Unsafe target="_blank"</span>
                        <span className={`font-extrabold ${hygiene.unsafeTargetBlankCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {hygiene.unsafeTargetBlankCount || 0} links
                        </span>
                      </div>
                      <div className="bg-dark-950/60 p-3 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 font-bold uppercase block">Dev Build / Maps</span>
                        <span className={`font-extrabold ${(hygiene.devBuildDetected || hygiene.sourceMapsExposed) ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {hygiene.devBuildDetected ? 'Dev Bundle Found' : hygiene.sourceMapsExposed ? 'Source Maps Exposed' : 'Production Clean'}
                        </span>
                      </div>
                      <div className="bg-dark-950/60 p-3 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 font-bold uppercase block">security.txt</span>
                        <span className={`font-extrabold ${hygiene.hasSecurityTxt ? 'text-emerald-400' : 'text-gray-400'}`}>
                          {hygiene.hasSecurityTxt ? 'Published (RFC 9116)' : 'Not Found'}
                        </span>
                      </div>
                      <div className="bg-dark-950/60 p-3 rounded-xl border border-white/5">
                        <span className="text-[10px] text-gray-500 font-bold uppercase block">DNS Auth (SPF/DMARC/CAA)</span>
                        <span className="font-bold text-gray-200">
                          {hygiene.dns?.spf ? 'SPF ✓' : 'SPF ✗'} · {hygiene.dns?.dmarc ? 'DMARC ✓' : 'DMARC ✗'} · {hygiene.dns?.caa ? 'CAA ✓' : 'CAA ✗'}
                        </span>
                      </div>
                    </div>

                    {hygiene.thirdPartyScriptOrigins?.length > 0 && (
                      <div className="pt-2">
                        <p className="text-[11px] font-bold text-gray-400 mb-1.5 flex items-center gap-1.5">
                          <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                          <span>Third-Party Script Origins ({hygiene.thirdPartyScriptOrigins.length}):</span>
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {hygiene.thirdPartyScriptOrigins.map(origin => (
                            <span key={origin} className="text-[10px] font-mono bg-dark-950 border border-white/10 text-gray-300 px-2 py-0.5 rounded-md">
                              {origin}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="mt-5 border-t border-white/5 pt-4 shrink-0 flex justify-end relative z-10">
          <button
            onClick={onClose}
            className="bg-dark-800 hover:bg-dark-700 text-gray-300 hover:text-white font-bold text-xs px-6 py-2.5 rounded-xl border border-white/5 cursor-pointer transition-all"
          >
            Close Report
          </button>
        </div>
      </div>
    </div>
  );
}
