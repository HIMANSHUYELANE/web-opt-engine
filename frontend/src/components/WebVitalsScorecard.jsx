import React, { useState, useEffect } from 'react';
import { 
  Gauge, 
  Activity, 
  Clock, 
  Sparkles, 
  Zap, 
  Layers, 
  HelpCircle, 
  Info, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle,
  MousePointerClick,
  Smartphone,
  MoveHorizontal,
  Target,
  BookOpen,
  Link2,
  Type,
  FileText,
  AlignLeft,
  Image as ImageIcon,
  Bot,
  Share2,
  ChevronRight,
  ShieldCheck,
  Lock,
  Package,
  KeyRound,
  GitBranch,
  Search
} from 'lucide-react';

/**
 * WebVitalsScorecard Component
 * Renders an interactive, unified diagnostic panel across 4 Pillars:
 * 1. Performance (LCP, CLS, TTFB, FCP, TBT, INP)
 * 2. UI / UX (TARGETS, VIEWPORT, OVERFLOW, CTA, READ, LINKS)
 * 3. SEO (TITLE, DESC, H1, ALT, ROBOT, SCHEMA)
 * 4. Security & Production (TLS, HEADERS, PACKAGES, AUTH, ROUTES, INDEX)
 */
export default function WebVitalsScorecard({ 
  webVitals, 
  seoVitals, 
  uxVitals, 
  securityVitals,
  onOpenSecurityModal,
  activeTab = 'all' 
}) {
  // Internal pillar tab: 'performance' | 'ux' | 'seo' | 'security'
  const [selectedPillar, setSelectedPillar] = useState('performance');
  const [selectedVital, setSelectedVital] = useState(null);

  // Sync internal pillar tab if dashboard tab changes
  useEffect(() => {
    if (activeTab === 'performance') setSelectedPillar('performance');
    else if (activeTab === 'ux') setSelectedPillar('ux');
    else if (activeTab === 'seo') setSelectedPillar('seo');
    else if (activeTab === 'security') setSelectedPillar('security');
  }, [activeTab]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'good':
        return {
          label: 'Good',
          icon: CheckCircle2,
          bg: 'bg-emerald-500/15',
          text: 'text-emerald-400',
          border: 'border-emerald-500/30',
          barColor: 'bg-emerald-500',
          ringGlow: 'hover:border-emerald-500/40 shadow-emerald-500/5'
        };
      case 'needs-improvement':
        return {
          label: 'Needs Work',
          icon: AlertTriangle,
          bg: 'bg-amber-500/15',
          text: 'text-amber-400',
          border: 'border-amber-500/30',
          barColor: 'bg-amber-500',
          ringGlow: 'hover:border-amber-500/40 shadow-amber-500/5'
        };
      case 'poor':
      default:
        return {
          label: 'Poor',
          icon: XCircle,
          bg: 'bg-red-500/15',
          text: 'text-red-400',
          border: 'border-red-500/30',
          barColor: 'bg-red-500',
          ringGlow: 'hover:border-red-500/40 shadow-red-500/5'
        };
    }
  };

  // Build the list of vitals for each pillar
  const getPillarData = () => {
    if (selectedPillar === 'ux' && uxVitals) {
      return {
        title: 'UI / UX Vitals & Ergonomics',
        subtitle: 'Evaluation of touch target accessibility, mobile scaling, and interaction health.',
        pillarTheme: 'text-brand-teal',
        badgeBg: 'bg-brand-teal/20 text-brand-teal border-brand-teal/30',
        list: [
          { key: 'targets', ...uxVitals.targets, icon: MousePointerClick },
          { key: 'viewport', ...uxVitals.viewport, icon: Smartphone },
          { key: 'overflow', ...uxVitals.overflow, icon: MoveHorizontal },
          { key: 'cta', ...uxVitals.cta, icon: Target },
          { key: 'read', ...uxVitals.read, icon: BookOpen },
          { key: 'links', ...uxVitals.links, icon: Link2 }
        ]
      };
    }

    if (selectedPillar === 'seo' && seoVitals) {
      return {
        title: 'SEO Vitals & Search Engine Visibility',
        subtitle: 'Evaluation of meta snippet bounds, heading semantics, indexing rules, and rich schema.',
        pillarTheme: 'text-brand-pink',
        badgeBg: 'bg-brand-pink/20 text-brand-pink border-brand-pink/30',
        list: [
          { key: 'title', ...seoVitals.title, icon: Type },
          { key: 'desc', ...seoVitals.desc, icon: FileText },
          { key: 'h1', ...seoVitals.h1, icon: AlignLeft },
          { key: 'alt', ...seoVitals.alt, icon: ImageIcon },
          { key: 'robots', ...seoVitals.robots, icon: Bot },
          { key: 'schema', ...seoVitals.schema, icon: Share2 }
        ]
      };
    }

    if (selectedPillar === 'security' && securityVitals) {
      return {
        title: 'Security & Production Readiness Vitals',
        subtitle: 'Evaluation of TLS, HTTP security headers, package CVEs, auth/cookies, protected routes, and indexation.',
        pillarTheme: 'text-sky-400',
        badgeBg: 'bg-sky-500/20 text-sky-400 border-sky-500/30',
        list: [
          { key: 'tls', ...securityVitals.tls, icon: Lock },
          { key: 'headers', ...securityVitals.headers, icon: ShieldCheck },
          { key: 'packages', ...securityVitals.packages, icon: Package },
          { key: 'auth', ...securityVitals.auth, icon: KeyRound },
          { key: 'routes', ...securityVitals.routes, icon: GitBranch },
          { key: 'index', ...securityVitals.index, icon: Search }
        ]
      };
    }

    // Default to Performance
    return {
      title: 'Core Web Vitals & Real-Time Performance',
      subtitle: 'Evaluation of user-centric page speed, visual stability, and interaction responsiveness.',
      pillarTheme: 'text-brand-purple',
      badgeBg: 'bg-brand-purple/20 text-brand-purple border-brand-purple/30',
      list: webVitals ? [
        { key: 'lcp', ...webVitals.lcp, icon: Gauge },
        { key: 'cls', ...webVitals.cls, icon: Layers },
        { key: 'ttfb', ...webVitals.ttfb, icon: Clock },
        { key: 'fcp', ...webVitals.fcp, icon: Zap },
        { key: 'tbt', ...webVitals.tbt, icon: Activity },
        { key: 'inp', ...webVitals.inp, icon: Sparkles }
      ] : []
    };
  };

  const activePillarData = getPillarData();
  const vitalsList = activePillarData.list;

  if (vitalsList.length === 0) return null;

  // Quick summary counts for active pillar
  const goodCount = vitalsList.filter(v => v.status === 'good').length;
  const improveCount = vitalsList.filter(v => v.status === 'needs-improvement').length;
  const poorCount = vitalsList.filter(v => v.status === 'poor').length;

  return (
    <div className="glass-panel p-6 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden space-y-6">
      {/* Background ambient lighting */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-brand-purple/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-brand-teal/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20"></div>

      {/* Pillar Selector Tabs (Shows all 3 pillars when in 'all' view) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-brand-purple/20 via-brand-teal/20 to-brand-pink/20 border border-white/10 text-white">
              <Gauge className="w-5 h-5 text-brand-teal" />
            </div>
            <div>
              <h3 className="font-extrabold text-base md:text-lg text-white flex items-center gap-2">
                {activePillarData.title}
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${activePillarData.badgeBg}`}>
                  Audited Standards
                </span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                {activePillarData.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* 4-Pillar Switcher Pills */}
        <div className="flex flex-wrap items-center bg-dark-900/90 p-1 rounded-2xl border border-white/5 self-start md:self-center">
          {[
            { id: 'performance', label: '⚡ Performance', color: 'text-brand-purple' },
            { id: 'ux', label: '🎨 UI / UX', color: 'text-brand-teal' },
            { id: 'seo', label: '🔍 SEO', color: 'text-brand-pink' },
            ...(securityVitals ? [{ id: 'security', label: '🛡️ Security', color: 'text-sky-400' }] : [])
          ].map(pillar => (
            <button
              key={pillar.id}
              onClick={() => {
                setSelectedPillar(pillar.id);
                setSelectedVital(null);
              }}
              className={`text-xs font-bold px-3.5 py-1.5 rounded-xl cursor-pointer transition-all ${
                selectedPillar === pillar.id 
                  ? 'bg-gradient-to-r from-brand-purple/30 to-brand-indigo/30 border border-brand-purple/40 text-white shadow-md' 
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {pillar.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Summary Metric Counters */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-400 font-semibold uppercase tracking-wider">Pillar Status:</span>
          <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            {goodCount} Passed
          </span>
          {improveCount > 0 && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {improveCount} Needs Work
            </span>
          )}
          {poorCount > 0 && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20">
              {poorCount} Critical
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {selectedPillar === 'security' && onOpenSecurityModal && (
            <button
              onClick={onOpenSecurityModal}
              className="text-[11px] font-bold px-3 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 border border-sky-500/30 transition-all cursor-pointer flex items-center gap-1"
            >
              <span>Inspect Full Security Report</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="text-[11px] text-gray-500 hidden sm:inline">
            Click any card to inspect diagnostic recommendations
          </span>
        </div>
      </div>

      {/* 6 Metrics Diagnostic Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {vitalsList.map((vital) => {
          const style = getStatusBadge(vital.status);
          const Icon = vital.icon || Activity;
          const isSelected = selectedVital === vital.key;

          return (
            <div
              key={vital.key}
              onClick={() => setSelectedVital(isSelected ? null : vital.key)}
              className={`p-4 rounded-2xl border transition-all duration-300 cursor-pointer flex flex-col justify-between relative group ${
                isSelected 
                  ? 'bg-dark-800/90 border-brand-purple shadow-lg shadow-brand-purple/10 ring-1 ring-brand-purple/50' 
                  : `bg-dark-900/60 border-white/5 ${style.ringGlow} hover:bg-dark-800/60 hover:shadow-lg`
              }`}
            >
              {/* Card Header: Acronym & Status badge */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-lg border ${style.bg} ${style.border} ${style.text}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-extrabold text-sm tracking-wider text-white">
                      {vital.acronym}
                    </span>
                    <span className="text-[10px] text-gray-500 block -mt-0.5">
                      {vital.category}
                    </span>
                  </div>
                </div>

                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${style.bg} ${style.text} ${style.border}`}>
                  <style.icon className="w-3 h-3" />
                  {style.label}
                </span>
              </div>

              {/* Card Center: Value & Unit */}
              <div className="my-3">
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className={`text-xl md:text-2xl font-black tracking-tight ${style.text} truncate max-w-full`}>
                    {vital.value}
                  </span>
                  {vital.unit && (
                    <span className="text-xs font-bold text-gray-400 uppercase">
                      {vital.unit}
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-gray-300 mt-0.5 line-clamp-1">
                  {vital.name}
                </p>
              </div>

              {/* Card Footer: Target benchmark & Micro-progress indicator */}
              <div className="pt-2 border-t border-white/5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-gray-500 font-medium">Target:</span>
                  <span className="text-gray-300 font-bold font-mono text-[11px] truncate max-w-[130px]">{vital.benchmark}</span>
                </div>

                {/* Status colored horizontal indicator */}
                <div className="w-full bg-dark-700/80 h-1.5 rounded-full overflow-hidden flex">
                  <div 
                    className={`h-full rounded-full transition-all duration-700 ${style.barColor}`} 
                    style={{ 
                      width: vital.status === 'good' ? '100%' : vital.status === 'needs-improvement' ? '60%' : '25%' 
                    }}
                  />
                </div>

                {/* Metric short summary */}
                <p className="text-[10px] text-gray-400 leading-tight pt-1 line-clamp-2">
                  {vital.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Metric Detail Spotlight / Expand Panel */}
      {selectedVital && (
        <div className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-brand-purple/10 via-brand-teal/10 to-brand-pink/10 border border-brand-purple/20 animate-fade-in flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-brand-purple/20 text-brand-purple shrink-0 mt-0.5">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs md:text-sm font-extrabold text-white flex items-center gap-2">
                <span>{vitalsList.find(v => v.key === selectedVital)?.acronym}</span>
                <span className="text-gray-400 font-normal">—</span>
                <span>{vitalsList.find(v => v.key === selectedVital)?.name}</span>
              </h4>
              <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                {vitalsList.find(v => v.key === selectedVital)?.description} Current status is rated{' '}
                <strong className={getStatusBadge(vitalsList.find(v => v.key === selectedVital)?.status).text}>
                  {getStatusBadge(vitalsList.find(v => v.key === selectedVital)?.status).label}
                </strong>{' '}
                against the benchmark standard of <strong>{vitalsList.find(v => v.key === selectedVital)?.benchmark}</strong>.
              </p>
            </div>
          </div>
          <button
            onClick={() => setSelectedVital(null)}
            className="text-[11px] font-bold text-gray-400 hover:text-white px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 transition-all self-end md:self-center cursor-pointer shrink-0"
          >
            Close Details
          </button>
        </div>
      )}
    </div>
  );
}
