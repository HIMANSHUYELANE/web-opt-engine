import React, { useState, useEffect, useRef } from 'react';
import Navbar from './components/Navbar';
import ScoreGauge from './components/ScoreGauge';
import ScoringExplanation from './components/ScoringExplanation';
import TargetTechStackModal from './components/TargetTechStackModal';
import InteractiveElementsModal from './components/InteractiveElementsModal';
import SecurityAuditModal from './components/SecurityAuditModal';
import WebVitalsScorecard from './components/WebVitalsScorecard';
import { 
  queueScan, 
  getScanStatus, 
  getPastScans, 
  getAiEnhancement 
} from './services/api';
import { 
  Globe, 
  Search, 
  Sparkles, 
  Zap, 
  Eye, 
  Smartphone, 
  Compass, 
  Flame, 
  AlertTriangle, 
  CheckCircle2, 
  History, 
  Loader2, 
  ArrowRight,
  ShieldCheck,
  Check,
  Cpu,
  MousePointerClick
} from 'lucide-react';

export default function App() {
  const [url, setUrl] = useState('');
  const [deepScan, setDeepScan] = useState(false);
  const [activeJobId, setActiveJobId] = useState(null);
  const [jobData, setJobData] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  
  // Polling state
  const [scanState, setScanState] = useState('idle'); // 'idle' | 'pending' | 'processing' | 'completed' | 'failed'
  const [progressMsg, setProgressMsg] = useState('');
  const pollingIntervalRef = useRef(null);

  // Past logs
  const [pastScans, setPastScans] = useState([]);
  
  // Dashboard Tabs
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'performance' | 'ux' | 'seo' | 'security'
  const [severityFilter, setSeverityFilter] = useState('all'); // 'all' | 'critical' | 'improve' | 'good'

  // AI suggestions state
  const [aiLoaders, setAiLoaders] = useState({}); // { [issueKey]: boolean }
  const [aiSuggestions, setAiSuggestions] = useState({}); // { [issueKey]: string }
  const [showTargetTechStack, setShowTargetTechStack] = useState(false);
  const [showInteractiveElements, setShowInteractiveElements] = useState(false);
  const [showSecurityAudit, setShowSecurityAudit] = useState(false);

  // Load history on mount
  useEffect(() => {
    loadHistory();
    return () => {
      if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
    };
  }, []);

  const loadHistory = async () => {
    try {
      const scans = await getPastScans();
      setPastScans(scans);
    } catch (_) {}
  };

  // SSRF basic client validation warning
  const checkClientSideSsrfWarning = (inputUrl) => {
    try {
      const lower = inputUrl.toLowerCase().trim();
      if (
        lower.includes('localhost') || 
        lower.includes('127.0.0.1') || 
        lower.includes('[::1]') ||
        lower.includes('192.168.') ||
        lower.includes('10.') ||
        lower.includes('169.254.')
      ) {
        return "⚠️ Local/Private IPs are restricted to protect internal resources.";
      }
    } catch (_) {}
    return null;
  };

  const handleScanSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setJobData(null);

    const clientSsrfErr = checkClientSideSsrfWarning(url);
    if (clientSsrfErr) {
      setErrorMsg(clientSsrfErr);
      return;
    }

    try {
      setScanState('pending');
      setProgressMsg('Acquiring queue slot...');
      
      const res = await queueScan(url, deepScan);
      setActiveJobId(res.jobId);
      setScanState('pending');
      
      // Start polling
      startPolling(res.jobId);
    } catch (err) {
      setScanState('idle');
      setErrorMsg(err.message || 'Failed to submit URL.');
    }
  };

  const startPolling = (jobId) => {
    if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);

    let tick = 0;
    pollingIntervalRef.current = setInterval(async () => {
      try {
        tick++;
        const statusData = await getScanStatus(jobId);
        
        // Dynamically alter status messages for positive UX
        if (statusData.status === 'pending') {
          setScanState('pending');
          setProgressMsg('Job in queue: waiting for scanning threads...');
        } else if (statusData.status === 'processing') {
          setScanState('processing');
          if (tick % 4 === 0) {
            setProgressMsg('Running Google PageSpeed performance checks...');
          } else if (tick % 4 === 1) {
            setProgressMsg(deepScan ? 'Launching Puppeteer headless browser to render dynamic layout...' : 'Downloading page HTML and parsing static node trees...');
          } else if (tick % 4 === 2) {
            setProgressMsg('Running security, package CVE, auth & indexation audits...');
          } else {
            setProgressMsg('Running readability formulas and hierarchy assertions...');
          }
        } else if (statusData.status === 'completed') {
          clearInterval(pollingIntervalRef.current);
          setScanState('completed');
          setJobData(statusData);
          setAiSuggestions(statusData.aiSuggestions || {});
          loadHistory(); // refresh logs
        } else if (statusData.status === 'failed') {
          clearInterval(pollingIntervalRef.current);
          setScanState('failed');
          setErrorMsg(statusData.error || 'The audit process failed unexpectedly.');
        }
      } catch (err) {
        clearInterval(pollingIntervalRef.current);
        setScanState('idle');
        setErrorMsg('Lost connection to queue worker.');
      }
    }, 2000);
  };

  const selectHistoryScan = (scanId) => {
    setErrorMsg(null);
    setScanState('completed');
    setActiveJobId(scanId);
    const item = pastScans.find(s => s.id === scanId || s._id === scanId);
    if (item) {
      setJobData(item);
      setAiSuggestions(item.aiSuggestions || {});
    } else {
      // If not fully populated, trigger polling lookup
      startPolling(scanId);
    }
  };

  const triggerAiImprovement = async (moduleName, issue, description, currentScore) => {
    const issueKey = `${moduleName.toLowerCase()}_${issue.replace(/\s+/g, '_')}`;
    
    setAiLoaders(prev => ({ ...prev, [issueKey]: true }));
    try {
      const result = await getAiEnhancement(
        jobData.id || jobData._id,
        moduleName,
        issue,
        description,
        currentScore
      );
      setAiSuggestions(prev => ({ ...prev, [issueKey]: result.enhancedText }));
    } catch (err) {
      setAiSuggestions(prev => ({ ...prev, [issueKey]: `AI Error: ${err.message}` }));
    } finally {
      setAiLoaders(prev => ({ ...prev, [issueKey]: false }));
    }
  };

  // Compile recommendations list for easy filtering
  const getCompiledRecommendations = () => {
    if (!jobData) return [];
    
    const list = [];
    
    // Add performance recs
    if (jobData.performanceDetails?.recommendations && (activeTab === 'all' || activeTab === 'performance')) {
      jobData.performanceDetails.recommendations.forEach(r => {
        list.push({ ...r, category: 'Performance', score: jobData.scores?.performance });
      });
    }

    // Add UX recs
    if (jobData.uxDetails?.recommendations && (activeTab === 'all' || activeTab === 'ux')) {
      jobData.uxDetails.recommendations.forEach(r => {
        list.push({ ...r, category: 'UX', score: jobData.scores?.ux });
      });
    }

    // Add SEO recs
    if (jobData.seoDetails?.recommendations && (activeTab === 'all' || activeTab === 'seo')) {
      jobData.seoDetails.recommendations.forEach(r => {
        list.push({ ...r, category: 'SEO', score: jobData.scores?.seo });
      });
    }

    // Add Security recs
    if (jobData.securityDetails?.recommendations && (activeTab === 'all' || activeTab === 'security')) {
      jobData.securityDetails.recommendations.forEach(r => {
        list.push({ ...r, category: 'Security', score: jobData.scores?.security });
      });
    }

    // Filter by severity if needed
    if (severityFilter === 'all') return list;
    return list.filter(item => item.severity === severityFilter);
  };

  const recsList = getCompiledRecommendations();

  return (
    <div className="min-h-screen bg-dark-950 flex flex-col antialiased text-gray-200">
      <Navbar />

      {/* Hero Scanner Panel */}
      <header className="py-12 px-6 md:px-12 max-w-7xl mx-auto w-full flex flex-col items-center text-center">
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight">
          Audit Your Website{' '}
          <span className="bg-gradient-to-r from-brand-teal via-brand-purple to-brand-pink bg-clip-text text-transparent">
            In Real-Time
          </span>
        </h1>
        <p className="mt-4 text-sm md:text-base text-gray-400 max-w-2xl">
          Get transparent audit scores, dynamic layout checks, and actionable cross-module insights. 
          Optionally request Gemini AI to build direct developer instructions.
        </p>

        {/* Input Bar */}
        <form onSubmit={handleScanSubmit} className="mt-10 w-full max-w-3xl relative">
          <div className="glass-panel flex flex-col md:flex-row p-2 rounded-2xl md:rounded-full gap-2 border border-white/10 shadow-2xl focus-within:border-brand-purple/40 transition-colors">
            <div className="flex items-center gap-3 px-4 flex-1">
              <Globe className="w-5 h-5 text-brand-purple" />
              <input
                type="text"
                placeholder="Enter domain or website URL (e.g. google.com)"
                className="bg-transparent border-0 outline-none w-full text-white placeholder-gray-500 font-medium text-sm md:text-base"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={scanState === 'pending' || scanState === 'processing'}
              />
            </div>
            <div className="flex items-center justify-between gap-4 px-4 md:px-0">
              {/* Deep Scan Toggle */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deepScan}
                  onChange={(e) => setDeepScan(e.target.checked)}
                  className="rounded border-gray-700 bg-dark-800 text-brand-purple focus:ring-brand-purple"
                  disabled={scanState === 'pending' || scanState === 'processing'}
                />
                <span className="text-xs text-gray-400 font-semibold hover:text-gray-300">Deep Scan</span>
              </label>

              <button
                type="submit"
                disabled={scanState === 'pending' || scanState === 'processing' || !url}
                className="bg-gradient-to-r from-brand-violet to-brand-indigo hover:from-brand-purple hover:to-brand-violet text-white font-bold text-sm px-6 py-3 rounded-full flex items-center gap-2 shadow-lg shadow-brand-violet/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-40 disabled:scale-100 disabled:pointer-events-none"
              >
                <Search className="w-4 h-4" />
                <span>Analyze</span>
              </button>
            </div>
          </div>

          {/* Client/Server Validation Errors */}
          {errorMsg && (
            <div className="mt-4 p-3 bg-red-950/40 border border-red-500/20 text-red-400 rounded-xl text-xs flex items-center gap-2 justify-center max-w-xl mx-auto shadow-md">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </form>
      </header>

      {/* Main Workspace Body */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 md:px-12 pb-20">
        
        {/* Loading / Processing Queue State */}
        {(scanState === 'pending' || scanState === 'processing') && (
          <div className="glass-panel max-w-2xl mx-auto p-10 rounded-3xl border border-white/5 flex flex-col items-center justify-center text-center shadow-xl">
            <div className="relative flex items-center justify-center">
              <div className="absolute w-20 h-20 rounded-full border-4 border-brand-violet/10"></div>
              <div className="w-20 h-20 rounded-full border-4 border-t-brand-purple border-r-brand-teal loader-spin"></div>
              <Loader2 className="w-7 h-7 text-white absolute animate-pulse" />
            </div>
            <h3 className="mt-6 text-xl font-bold tracking-tight text-white">Analyzing Website</h3>
            <p className="mt-2 text-sm text-brand-teal font-extrabold animate-pulse tracking-wide">{progressMsg}</p>
            <p className="mt-4 text-xs text-gray-500">Scanning tasks operate asynchronously. Do not reload this browser window.</p>
          </div>
        )}

        {/* Dashboard Area */}
        {scanState === 'completed' && jobData && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fade-in">
            
            {/* LEFT COLUMN: Summary / Scores / Combined Insights */}
            <div className="lg:col-span-4 space-y-6">
              
              {/* Overall Score Glass Card */}
              <div className="glass-panel p-6 rounded-3xl border border-white/5 flex flex-col items-center justify-center shadow-xl">
                <h3 className="font-bold text-sm tracking-widest text-gray-400 uppercase mb-4">Overall Score</h3>
                <ScoreGauge score={jobData.scores?.overall} size="large" />
                
                {/* Granular scores list */}
                <div className="w-full border-t border-white/5 mt-6 pt-5 grid grid-cols-4 gap-2">
                  <div className="flex flex-col items-center">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Perf</span>
                    <span className={`text-base font-extrabold ${jobData.scores?.performance >= 80 ? 'text-emerald-400' : jobData.scores?.performance >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                      {jobData.scores?.performance}
                    </span>
                  </div>
                  <div className="flex flex-col items-center border-l border-white/5">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">UX</span>
                    <span className={`text-base font-extrabold ${jobData.scores?.ux >= 80 ? 'text-emerald-400' : jobData.scores?.ux >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                      {jobData.scores?.ux}
                    </span>
                  </div>
                  <div className="flex flex-col items-center border-l border-white/5">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">SEO</span>
                    <span className={`text-base font-extrabold ${jobData.scores?.seo >= 80 ? 'text-emerald-400' : jobData.scores?.seo >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                      {jobData.scores?.seo}
                    </span>
                  </div>
                  <div className="flex flex-col items-center border-l border-white/5">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Sec</span>
                    <span className={`text-base font-extrabold ${
                      typeof jobData.scores?.security !== 'number'
                        ? 'text-gray-500'
                        : jobData.scores.security >= 80
                          ? 'text-emerald-400'
                          : jobData.scores.security >= 50
                            ? 'text-amber-400'
                            : 'text-red-400'
                    }`}>
                      {typeof jobData.scores?.security === 'number' ? jobData.scores.security : '—'}
                    </span>
                  </div>
                </div>

                {/* Subtext info */}
                <div className="mt-4 flex items-center gap-1.5 text-[10px] text-gray-500 bg-dark-900 border border-white/5 px-2.5 py-1 rounded-md">
                  <Globe className="w-3 h-3 text-brand-teal" />
                  <span className="truncate max-w-[200px]">{jobData.url}</span>
                </div>

                {/* Tech Stack Quick Preview */}
                {jobData.techStack && jobData.techStack.length > 0 && (
                  <div className="mt-4 w-full border-t border-white/5 pt-4">
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-2 text-center">Detected Tech Stack</p>
                    <div className="flex flex-wrap gap-1.5 justify-center">
                      {jobData.techStack.map((tech) => (
                        <button
                          key={tech.name}
                          onClick={() => setShowTargetTechStack(true)}
                          className="text-[10px] bg-brand-purple/10 hover:bg-brand-purple/20 border border-brand-purple/20 hover:border-brand-purple/40 text-brand-purple hover:text-white px-2.5 py-1 rounded-full font-bold transition-all cursor-pointer"
                        >
                          {tech.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tech Stack Detector Button */}
                <button
                  onClick={() => setShowTargetTechStack(true)}
                  className="w-full mt-4 bg-brand-purple/10 hover:bg-brand-purple/20 border border-brand-purple/20 hover:border-brand-purple/40 text-brand-purple hover:text-white text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-brand-purple/[0.02] active:scale-98"
                >
                  <Cpu className="w-4 h-4" />
                  <span>Detailed Tech Stack</span>
                </button>

                {/* Clickable Elements Detector Button */}
                <button
                  onClick={() => setShowInteractiveElements(true)}
                  className="w-full mt-3 bg-brand-teal/10 hover:bg-brand-teal/20 border border-brand-teal/20 hover:border-brand-teal/40 text-brand-teal hover:text-white text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-brand-teal/[0.02] active:scale-98"
                >
                  <MousePointerClick className="w-4 h-4" />
                  <span>Clickable Elements Detector</span>
                </button>

                {/* Security & Production Audit Button */}
                <button
                  onClick={() => setShowSecurityAudit(true)}
                  className="w-full mt-3 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 hover:border-sky-500/40 text-sky-400 hover:text-white text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-sky-500/[0.02] active:scale-98"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Security & Production Audit</span>
                </button>
              </div>

              {/* Combined Insights Card */}
              <div className="glass-panel p-6 rounded-3xl border border-white/5 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-brand-violet/5 rounded-full blur-2xl pointer-events-none"></div>
                <h3 className="font-extrabold text-sm tracking-wide text-white flex items-center gap-2 mb-4">
                  <Sparkles className="w-4 h-4 text-brand-teal" />
                  <span>Combined Insight Engine</span>
                </h3>
                
                <div className="space-y-4">
                  {jobData.combinedInsights?.map((insight, idx) => (
                    <div key={idx} className="p-3.5 bg-gradient-to-tr from-brand-violet/[0.04] to-brand-pink/[0.04] border border-brand-purple/10 rounded-2xl text-xs leading-relaxed text-gray-300">
                      {insight}
                    </div>
                  ))}
                  {(!jobData.combinedInsights || jobData.combinedInsights.length === 0) && (
                    <p className="text-xs text-gray-500">No cross-module warnings detected.</p>
                  )}
                </div>
              </div>

              {/* Scoring breakdown explanation accordion */}
              <ScoringExplanation />

            </div>

            {/* RIGHT COLUMN: Detailed Insights & Filter Panels */}
            <div className="lg:col-span-8 space-y-6">
              
              {/* Comprehensive Diagnostic Vitals Scorecard (Performance, UI/UX, SEO, Security) */}
              {(jobData.webVitals || jobData.performanceDetails?.webVitals || jobData.uxVitals || jobData.seoVitals || jobData.securityDetails?.securityVitals || jobData.securityVitals) && (
                <WebVitalsScorecard 
                  webVitals={jobData.performanceDetails?.webVitals || jobData.webVitals}
                  uxVitals={jobData.uxDetails?.uxVitals || jobData.uxVitals}
                  seoVitals={jobData.seoDetails?.seoVitals || jobData.seoVitals}
                  securityVitals={jobData.securityDetails?.securityVitals || jobData.securityVitals}
                  onOpenSecurityModal={() => setShowSecurityAudit(true)}
                  activeTab={activeTab}
                />
              )}

              {/* Filter Tabs Panel */}
              <div className="glass-panel p-4 rounded-3xl border border-white/5 flex flex-col md:flex-row gap-4 items-center justify-between shadow-xl">
                {/* Modules Tabs */}
                <div className="flex flex-wrap bg-dark-900 p-1.5 rounded-2xl md:rounded-full border border-white/5 w-full md:w-auto">
                  {[
                    { id: 'all', label: 'All Modules' },
                    { id: 'performance', label: 'Performance' },
                    { id: 'ux', label: 'UX' },
                    { id: 'seo', label: 'SEO' },
                    { id: 'security', label: 'Security' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`text-xs font-bold px-4 py-2 rounded-full cursor-pointer transition-all ${activeTab === tab.id ? 'bg-gradient-to-r from-brand-purple to-brand-indigo text-white shadow-md' : 'text-gray-400 hover:text-gray-200'}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Severity Filters */}
                <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                  <span className="text-xs text-gray-500 font-bold uppercase tracking-wider mr-1">Severity:</span>
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'critical', label: '🔴 Critical' },
                    { id: 'improve', label: '🟡 Improve' },
                    { id: 'good', label: '🟢 Good' }
                  ].map(filter => (
                    <button
                      key={filter.id}
                      onClick={() => setSeverityFilter(filter.id)}
                      className={`text-[11px] font-bold px-3 py-1.5 rounded-md cursor-pointer border transition-all ${severityFilter === filter.id ? 'bg-dark-700 border-brand-teal text-brand-teal' : 'border-white/5 text-gray-400 hover:text-gray-200'}`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Recommendations list */}
              <div className="space-y-4">
                {recsList.map((rec, idx) => {
                  const issueKey = `${rec.category.toLowerCase()}_${rec.issue.replace(/\s+/g, '_')}`;
                  const isAiLoading = !!aiLoaders[issueKey];
                  const hasAiText = !!aiSuggestions[issueKey];
                  
                  return (
                    <div 
                      key={idx} 
                      className={`glass-panel p-5 rounded-2xl border flex flex-col md:flex-row gap-5 items-start justify-between shadow-lg transition-all ${
                        rec.severity === 'critical' 
                          ? 'border-red-500/10 badge-glow-red hover:border-red-500/20' 
                          : rec.severity === 'improve' 
                            ? 'border-amber-500/10 badge-glow-yellow hover:border-amber-500/20' 
                            : 'border-emerald-500/10 badge-glow-green hover:border-emerald-500/20'
                      }`}
                    >
                      <div className="flex-1 space-y-2">
                        {/* Title and Category tag */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                            rec.category === 'Performance' 
                              ? 'bg-brand-purple/10 border-brand-purple/20 text-brand-purple' 
                              : rec.category === 'UX' 
                                ? 'bg-brand-teal/10 border-brand-teal/20 text-brand-teal' 
                                : rec.category === 'Security'
                                  ? 'bg-sky-500/10 border-sky-500/20 text-sky-400'
                                  : 'bg-brand-pink/10 border-brand-pink/20 text-brand-pink'
                          }`}>
                            {rec.category}
                          </span>
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                            rec.severity === 'critical' 
                              ? 'bg-red-500/15 text-red-400' 
                              : rec.severity === 'improve' 
                                ? 'bg-amber-500/15 text-amber-400' 
                                : 'bg-emerald-500/15 text-emerald-400'
                          }`}>
                            {rec.severity === 'critical' ? '🔴 Critical' : rec.severity === 'improve' ? '🟡 Improve' : '🟢 Good'}
                          </span>
                          <h4 className="font-extrabold text-sm text-white ml-1">{rec.issue}</h4>
                        </div>

                        {/* Description */}
                        <p className="text-xs text-gray-400 leading-relaxed">{rec.description}</p>
                        
                        {/* Fix Suggestion */}
                        {rec.fix && (
                          <div className="bg-dark-900 border border-white/5 p-3 rounded-xl flex gap-2 items-start text-xs">
                            <span className="text-brand-teal font-extrabold uppercase tracking-wide text-[9px] mt-0.5 shrink-0 bg-brand-teal/15 px-1.5 py-0.5 rounded">Action</span>
                            <p className="text-gray-300">{rec.fix}</p>
                          </div>
                        )}

                        {/* Gemini AI recommendations panel */}
                        {hasAiText && (
                          <div className="bg-gradient-to-r from-brand-violet/[0.06] to-brand-pink/[0.06] border border-brand-purple/20 p-4 rounded-xl space-y-2 relative animate-fade-in shadow-inner">
                            <div className="flex items-center gap-1.5 text-xs text-white font-extrabold">
                              <Sparkles className="w-3.5 h-3.5 text-brand-pink animate-pulse" />
                              <span>Gemini AI Action Plan:</span>
                            </div>
                            <p className="text-[11px] leading-relaxed text-gray-200 whitespace-pre-line">{aiSuggestions[issueKey]}</p>
                          </div>
                        )}
                      </div>

                      {/* On-Demand AI Enhancement Actions */}
                      {rec.severity !== 'good' && (
                        <div className="shrink-0 w-full md:w-auto">
                          <button
                            onClick={() => triggerAiImprovement(rec.category, rec.issue, rec.description, rec.score)}
                            disabled={isAiLoading}
                            className={`w-full md:w-auto py-2 px-4 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md border ${
                              hasAiText
                                ? 'bg-dark-800 border-white/10 text-gray-400'
                                : 'bg-gradient-to-r from-brand-purple to-brand-pink border-transparent text-white hover:opacity-90 active:scale-95 transition-all'
                            }`}
                          >
                            {isAiLoading ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Enhancing...</span>
                              </>
                            ) : hasAiText ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-brand-teal" />
                                <span>Refreshed with AI</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Improve with AI</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                    </div>
                  );
                })}

                {recsList.length === 0 && (
                  <div className="glass-panel text-center p-8 rounded-2xl border border-white/5 text-xs text-gray-500">
                    No recommendations match your selected filters.
                  </div>
                )}
              </div>

            </div>

          </div>
        )}

        {/* Audit Log / History Logs */}
        {pastScans.length > 0 && (
          <div className="mt-20 border-t border-white/5 pt-12">
            <h3 className="font-extrabold text-lg text-white flex items-center gap-2.5 mb-6">
              <History className="w-5 h-5 text-brand-purple" />
              <span>Recent Audits Log</span>
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pastScans.map((scan, index) => {
                const sId = scan.id || scan._id;
                const isSelected = activeJobId === sId;
                
                return (
                  <div
                    key={index}
                    onClick={() => selectHistoryScan(sId)}
                    className={`glass-panel p-4 rounded-2xl border glass-panel-hover cursor-pointer flex items-center justify-between transition-all ${
                      isSelected ? 'border-brand-purple/40 bg-brand-purple/[0.04]' : 'border-white/5'
                    }`}
                  >
                    <div className="truncate flex-1 pr-4">
                      <p className="text-xs font-bold text-white truncate">{scan.url}</p>
                      <p className="text-[10px] text-gray-500 mt-1">
                        {new Date(scan.createdAt).toLocaleDateString()} · {scan.status}
                      </p>
                    </div>
                    {scan.status === 'completed' ? (
                      <div className="shrink-0 flex items-center gap-1 bg-dark-900 border border-white/5 px-2 py-1 rounded-lg">
                        <span className="text-[10px] text-gray-500 font-bold">Score:</span>
                        <span className={`text-xs font-black ${scan.scores?.overall >= 80 ? 'text-emerald-400' : scan.scores?.overall >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                          {scan.scores?.overall}
                        </span>
                      </div>
                    ) : (
                      <span className={`text-[10px] font-extrabold uppercase ${scan.status === 'failed' ? 'text-red-400' : 'text-brand-teal'}`}>
                        {scan.status}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </main>

      {/* Footer copyright */}
      <footer className="border-t border-white/5 py-6 text-center text-xs text-gray-600 mt-auto">
        <p>© {new Date().getFullYear()} Website Optimization Engine. Built with React, BullMQ and Gemini API.</p>
      </footer>

      <TargetTechStackModal
        isOpen={showTargetTechStack}
        onClose={() => setShowTargetTechStack(false)}
        techStack={jobData?.techStack || []}
        targetUrl={jobData?.url || ''}
      />

      <InteractiveElementsModal
        isOpen={showInteractiveElements}
        onClose={() => setShowInteractiveElements(false)}
        elements={jobData?.uxDetails?.interactiveElements || []}
        targetUrl={jobData?.url || ''}
      />

      <SecurityAuditModal
        isOpen={showSecurityAudit}
        onClose={() => setShowSecurityAudit(false)}
        securityDetails={jobData?.securityDetails || null}
        securityScore={jobData?.scores?.security ?? null}
        targetUrl={jobData?.url || ''}
      />
    </div>
  );
}
