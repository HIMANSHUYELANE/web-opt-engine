import React, { useState, useEffect } from 'react';
import { 
  X, 
  MousePointerClick, 
  Sparkles, 
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Link2,
  Layers,
  Globe,
  Search,
  Eye,
  EyeOff
} from 'lucide-react';

const scanSteps = [
  'Initializing accessibility tree parser...',
  'Extracting anchor elements and navigation paths...',
  'Compiling button states and form submit elements...',
  'Checking for pointer-cursor style overrides...',
  'Measuring element bounding boxes for dynamic visibility...',
  'Constructing interactive elements profile map...'
];

export default function InteractiveElementsModal({ isOpen, onClose, elements = [], targetUrl = '' }) {
  const [scanning, setScanning] = useState(true);
  const [scanStep, setScanStep] = useState(0);
  const [filterType, setFilterType] = useState('all'); // 'all' | 'links' | 'buttons' | 'warnings'
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedIndex, setExpandedIndex] = useState(null);

  // Simulated scan animation
  useEffect(() => {
    if (!isOpen) return;
    
    setScanning(true);
    setScanStep(0);
    
    const stepInterval = setInterval(() => {
      setScanStep(prev => {
        if (prev < scanSteps.length - 1) {
          return prev + 1;
        } else {
          clearInterval(stepInterval);
          return prev;
        }
      });
    }, 200);

    const finishTimeout = setTimeout(() => {
      setScanning(false);
    }, 1200);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearInterval(stepInterval);
      clearTimeout(finishTimeout);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Filter elements
  const filteredElements = elements.filter(el => {
    // Category match
    if (filterType === 'links' && el.category !== 'Navigation Link') return false;
    if (filterType === 'buttons' && el.category !== 'Interactive Button') return false;
    if (filterType === 'warnings' && !el.isEmptyLabel && !el.isBrokenPlaceholder) return false;

    // Search match
    if (searchTerm.trim() !== '') {
      const term = searchTerm.toLowerCase();
      const labelMatch = (el.label || '').toLowerCase().includes(term);
      const targetMatch = (el.target || '').toLowerCase().includes(term);
      const tagMatch = (el.tag || '').toLowerCase().includes(term);
      return labelMatch || targetMatch || tagMatch;
    }

    return true;
  });

  // Category Counts
  const linkCount = elements.filter(el => el.category === 'Navigation Link').length;
  const buttonCount = elements.filter(el => el.category === 'Interactive Button').length;
  const warningCount = elements.filter(el => el.isEmptyLabel || el.isBrokenPlaceholder).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-dark-950/80 backdrop-blur-md animate-fade-in">
      <div className="absolute inset-0" onClick={onClose}></div>
      
      {/* Modal Container */}
      <div className="glass-panel border-white/10 rounded-3xl max-w-3xl w-full p-8 shadow-2xl relative overflow-hidden animate-scale-up max-h-[90vh] flex flex-col font-sans">
        {/* Glow Effects */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-brand-teal/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-brand-purple/10 rounded-full blur-3xl pointer-events-none"></div>
        
        {/* Header */}
        <div className="flex justify-between items-start border-b border-white/5 pb-4 mb-6 shrink-0 relative z-10">
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
              <MousePointerClick className="w-5.5 h-5.5 text-brand-teal animate-pulse" />
              <span>Clickable Elements Detector</span>
            </h2>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-400 bg-dark-900 border border-white/5 px-2.5 py-1 rounded-md max-w-max">
              <Globe className="w-3.5 h-3.5 text-brand-teal shrink-0" />
              <span className="truncate font-semibold max-w-[320px]">{targetUrl}</span>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 rounded-xl bg-dark-800/80 border border-white/5 text-gray-400 hover:text-white hover:bg-dark-700/80 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto pr-1 relative z-10 min-h-[350px] flex flex-col">
          
          {scanning ? (
            /* SCANNING CHEVRON SCREEN */
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-6 my-auto">
              <div className="relative flex items-center justify-center">
                <div className="absolute w-24 h-24 rounded-full border-2 border-dashed border-brand-teal/30 animate-[spin_12s_linear_infinite]"></div>
                <div className="w-20 h-20 rounded-full border-4 border-brand-teal border-t-transparent loader-spin"></div>
                <MousePointerClick className="w-7 h-7 text-white absolute animate-bounce" />
              </div>
              <div className="space-y-2">
                <h4 className="text-base font-bold text-white tracking-wide">Scanning Interactive Hierarchy</h4>
                <p className="text-xs text-brand-teal font-extrabold animate-pulse h-4">
                  {scanSteps[scanStep]}
                </p>
              </div>
              
              <div className="w-full max-w-sm bg-dark-900 border border-white/5 p-4 rounded-2xl text-[11px] text-gray-500 text-left space-y-2.5">
                {scanSteps.map((step, idx) => {
                  const isDone = scanStep > idx;
                  const isCurrent = scanStep === idx;
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      {isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-brand-teal" />
                      ) : isCurrent ? (
                        <Loader2 className="w-3.5 h-3.5 text-brand-purple animate-spin" />
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-gray-700"></div>
                      )}
                      <span className={`${isDone ? 'text-gray-300 font-medium' : isCurrent ? 'text-brand-purple font-bold' : 'text-gray-600'}`}>
                        {step.replace('...', '')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* COMPLETED LIST DISPLAY */
            <div className="space-y-5 flex-1 flex flex-col">
              
              {/* Filter controls and Search bar */}
              <div className="flex flex-col md:flex-row gap-3 items-center justify-between shrink-0 bg-dark-900/60 border border-white/5 p-3 rounded-2xl">
                {/* Tabs */}
                <div className="flex gap-1.5 p-1 bg-dark-950 border border-white/5 rounded-xl w-full md:w-auto">
                  {[
                    { id: 'all', label: 'All', count: elements.length },
                    { id: 'links', label: 'Links', count: linkCount },
                    { id: 'buttons', label: 'Buttons', count: buttonCount },
                    { id: 'warnings', label: 'Warnings', count: warningCount }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setFilterType(tab.id)}
                      className={`text-[10px] font-extrabold px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                        filterType === tab.id 
                          ? 'bg-dark-700 text-brand-teal border border-brand-teal/20' 
                          : 'text-gray-400 hover:text-gray-200 border border-transparent'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className={`px-1.5 py-0.5 rounded-md text-[8px] font-black ${
                        filterType === tab.id 
                          ? 'bg-brand-teal/20 text-brand-teal' 
                          : 'bg-dark-900 text-gray-500'
                      }`}>
                        {tab.count}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Search Bar */}
                <div className="relative w-full md:w-64">
                  <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by label or target..."
                    className="w-full bg-dark-950 border border-white/5 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-gray-500 outline-none focus:border-brand-teal/40 transition-colors"
                  />
                </div>
              </div>

              {/* Elements List */}
              <div className="flex-1 overflow-y-auto min-h-[250px] space-y-2.5 max-h-[45vh] pr-1.5">
                {filteredElements.length > 0 ? (
                  filteredElements.map((el, index) => {
                    const isWarning = el.isEmptyLabel || el.isBrokenPlaceholder;
                    const isExpanded = expandedIndex === index;
                    
                    return (
                      <div 
                        key={index} 
                        onClick={() => setExpandedIndex(isExpanded ? null : index)}
                        className={`glass-panel p-3.5 rounded-xl border border-white/5 flex flex-col gap-3 transition-all cursor-pointer select-none ${
                          isWarning 
                            ? 'border-amber-500/10 hover:border-amber-500/20 bg-amber-500/[0.01]' 
                            : 'hover:border-brand-teal/20 hover:bg-brand-teal/[0.01]'
                        }`}
                      >
                        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            {/* Element Category Icon */}
                            <div className={`mt-0.5 shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
                              el.category === 'Navigation Link'
                                ? 'bg-sky-500/10 text-sky-400 border border-sky-500/15'
                                : el.category === 'Interactive Button'
                                  ? 'bg-brand-purple/10 text-brand-purple border border-brand-purple/15'
                                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/15'
                            }`}>
                              {el.category === 'Navigation Link' ? (
                                <Link2 className="w-4 h-4" />
                              ) : el.category === 'Interactive Button' ? (
                                <MousePointerClick className="w-4 h-4" />
                              ) : (
                                <AlertTriangle className="w-4 h-4" />
                              )}
                            </div>

                            {/* Text info */}
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center flex-wrap gap-2">
                                <span className={`font-bold text-xs ${el.isEmptyLabel ? 'text-gray-500 italic' : 'text-white'}`}>
                                  {el.label}
                                </span>
                                <span className="text-[8px] bg-dark-900 border border-white/5 text-gray-400 px-1.5 py-0.5 rounded font-mono uppercase">
                                  {el.tag}
                                </span>
                                <span className="text-[8px] text-gray-500 font-mono font-semibold select-all">
                                  {el.selector}
                                </span>
                              </div>
                              
                              {/* Target address */}
                              <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-medium">
                                <span className="text-[9px] uppercase font-black text-gray-500 tracking-wider">Target:</span>
                                <span className="truncate font-mono bg-dark-950 border border-white/5 px-2 py-0.5 rounded max-w-[280px] md:max-w-[420px] select-all">
                                  {el.target}
                                </span>
                                {el.category === 'Navigation Link' && el.target !== 'none' && !el.target.startsWith('/') && !el.target.startsWith('#') && (
                                  <a 
                                    href={el.target} 
                                    target="_blank" 
                                    rel="noreferrer" 
                                    className="text-brand-teal hover:text-white transition-colors"
                                    title="Open link in new tab"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Badges / Status */}
                          <div className="flex md:flex-col items-center md:items-end gap-2 shrink-0 w-full md:w-auto border-t md:border-t-0 border-white/5 pt-2 md:pt-0">
                            {/* Live Visibility Status */}
                            <div className={`flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 rounded-full ${
                              el.isVisible 
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                                : 'bg-dark-900 text-gray-500 border border-white/5'
                            }`}>
                              {el.isVisible ? (
                                <>
                                  <Eye className="w-3 h-3" />
                                  <span>Visible</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  <span>Static Only</span>
                                </>
                              )}
                            </div>

                            {/* Warning Badges */}
                            <div className="flex gap-1">
                              {el.isEmptyLabel && (
                                <span className="text-[8px] font-black uppercase tracking-wide bg-red-500/15 text-red-400 border border-red-500/20 px-2 py-0.5 rounded">
                                  Empty Label
                                </span>
                              )}
                              {el.isBrokenPlaceholder && (
                                <span className="text-[8px] font-black uppercase tracking-wide bg-amber-500/15 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded">
                                  Broken/Placeholder
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Code snippet expanded drawer */}
                        {isExpanded && el.codeSnippet && (
                          <div 
                            onClick={(e) => e.stopPropagation()}
                            className="mt-1 bg-dark-950/80 border border-white/5 p-3 rounded-xl font-mono text-[10px] text-brand-teal/80 break-all select-all whitespace-pre-wrap overflow-x-auto relative animate-fade-in"
                          >
                            <span className="absolute top-2 right-2 text-[8px] uppercase tracking-wider font-extrabold text-gray-500 bg-dark-900 border border-white/5 px-1.5 py-0.5 rounded pointer-events-none">
                              HTML Snippet
                            </span>
                            <code>{el.codeSnippet}</code>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="glass-panel text-center p-12 rounded-2xl border border-white/5 space-y-4">
                    <div className="mx-auto w-12 h-12 rounded-full bg-dark-900 border border-white/5 flex items-center justify-center text-gray-500">
                      <Layers className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-extrabold text-sm text-white">No Matching Elements Found</h4>
                      <p className="text-xs text-gray-400 max-w-sm mx-auto leading-relaxed">
                        No interactive elements match your current filter selection or search query.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Warnings Summary Card */}
              {warningCount > 0 && filterType === 'warnings' && (
                <div className="p-4 bg-amber-500/[0.03] border border-amber-500/20 rounded-2xl space-y-2 shrink-0">
                  <h4 className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Interactive Accessibility Analysis</span>
                  </h4>
                  <p className="text-[11px] text-gray-300 leading-relaxed">
                    Found **{warningCount}** issues. Using hashes (`href="#"`) or empty text labels inside interactive elements degrades page SEO and fails standard web accessibility guidelines (WCAG). Convert placeholder anchors into native buttons and assign descriptive content or `aria-label` tags.
                  </p>
                </div>
              )}

            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="mt-6 border-t border-white/5 pt-4 shrink-0 flex justify-end relative z-10">
          <button
            onClick={onClose}
            className="bg-dark-800 hover:bg-dark-700 text-gray-300 hover:text-white font-bold text-xs px-6 py-2.5 rounded-xl border border-white/5 cursor-pointer hover:scale-102 active:scale-98 transition-all"
          >
            Close Detector
          </button>
        </div>
      </div>
    </div>
  );
}
