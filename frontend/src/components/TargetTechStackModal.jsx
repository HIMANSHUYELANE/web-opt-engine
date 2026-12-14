import React, { useState, useEffect } from 'react';
import { 
  X, 
  Cpu, 
  Sparkles, 
  ExternalLink,
  Loader2,
  CheckCircle2,
  ShoppingBag,
  Activity,
  Layers,
  Flame,
  Globe
} from 'lucide-react';

const scanSteps = [
  'Initializing HTML structure engine...',
  'Scanning global metadata and generator attributes...',
  'Analyzing external scripts and CDN stylesheet patterns...',
  'Querying advertising pixels and tracking handlers...',
  'Validating framework fingerprints and DOM layouts...',
  'Structuring technology signature map...'
];

export default function TargetTechStackModal({ isOpen, onClose, techStack = [], targetUrl = '' }) {
  const [scanning, setScanning] = useState(true);
  const [scanStep, setScanStep] = useState(0);

  // Trigger simulated scanning on modal open
  useEffect(() => {
    if (!isOpen) return;
    
    setScanning(true);
    setScanStep(0);
    
    // Cycle through steps
    const stepInterval = setInterval(() => {
      setScanStep(prev => {
        if (prev < scanSteps.length - 1) {
          return prev + 1;
        } else {
          clearInterval(stepInterval);
          return prev;
        }
      });
    }, 250);

    const finishTimeout = setTimeout(() => {
      setScanning(false);
    }, 1500);

    // Escape key listener to close modal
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

  // Group tech stack by category
  const categories = techStack.reduce((acc, tech) => {
    const cat = tech.category || 'Other';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(tech);
    return acc;
  }, {});

  // Category Icon Map
  const getCategoryIcon = (category) => {
    const cat = category.toLowerCase();
    if (cat.includes('cms') || cat.includes('commerce') || cat.includes('builder')) {
      return <ShoppingBag className="w-4 h-4 text-brand-teal" />;
    }
    if (cat.includes('framework') || cat.includes('ui')) {
      return <Cpu className="w-4 h-4 text-brand-purple" />;
    }
    if (cat.includes('tracking') || cat.includes('analytics') || cat.includes('pixel') || cat.includes('ads')) {
      return <Activity className="w-4 h-4 text-brand-pink" />;
    }
    if (cat.includes('animation') || cat.includes('motion')) {
      return <Flame className="w-4 h-4 text-amber-400" />;
    }
    return <Layers className="w-4 h-4 text-gray-400" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-dark-950/80 backdrop-blur-md animate-fade-in">
      {/* Backdrop overlay click */}
      <div className="absolute inset-0" onClick={onClose}></div>
      
      {/* Modal Container */}
      <div className="glass-panel border-white/10 rounded-3xl max-w-2xl w-full p-8 shadow-2xl relative overflow-hidden animate-scale-up max-h-[90vh] flex flex-col">
        {/* Decorative corner glows */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-brand-purple/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-brand-teal/10 rounded-full blur-3xl pointer-events-none"></div>
        
        {/* Header */}
        <div className="flex justify-between items-start border-b border-white/5 pb-4 mb-6 shrink-0 relative z-10">
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-brand-teal animate-pulse" />
              <span>Technology Stack Detector</span>
            </h2>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-400 bg-dark-900 border border-white/5 px-2.5 py-1 rounded-md max-w-max">
              <Globe className="w-3.5 h-3.5 text-brand-purple shrink-0" />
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
        <div className="flex-1 overflow-y-auto pr-1 relative z-10 min-h-[300px] flex flex-col justify-center">
          
          {scanning ? (
            /* SCANNING SCREEN */
            <div className="flex flex-col items-center justify-center py-10 text-center space-y-6">
              <div className="relative flex items-center justify-center">
                {/* Outer spinning ring */}
                <div className="absolute w-24 h-24 rounded-full border-2 border-dashed border-brand-teal/30 animate-[spin_10s_linear_infinite]"></div>
                {/* Inner active spin loader */}
                <div className="w-20 h-20 rounded-full border-4 border-brand-purple border-t-transparent loader-spin"></div>
                <Cpu className="w-7 h-7 text-white absolute animate-pulse" />
              </div>
              <div className="space-y-2">
                <h4 className="text-base font-bold text-white tracking-wide">Executing Fingerprint Scan</h4>
                <p className="text-xs text-brand-teal font-extrabold animate-pulse h-4">
                  {scanSteps[scanStep]}
                </p>
              </div>
              
              {/* Checklist progress */}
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
            /* DETECTED TECH STACK RESULTS */
            <div className="space-y-6 py-2">
              {techStack.length > 0 ? (
                Object.keys(categories).map((catName) => (
                  <div key={catName} className="space-y-3">
                    {/* Category Title Header */}
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                      {getCategoryIcon(catName)}
                      <span>{catName}</span>
                    </h3>
                    
                    {/* Grid of technologies */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {categories[catName].map((tech) => (
                        <div 
                          key={tech.name} 
                          className="glass-panel p-4 rounded-2xl border border-white/5 hover:border-brand-purple/30 hover:bg-brand-purple/[0.02] group transition-all duration-300 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex justify-between items-center gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-sm text-white group-hover:text-brand-teal transition-colors">
                                  {tech.name}
                                </span>
                                {tech.version && (
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-dark-900 border border-white/10 text-gray-300">
                                    v{tech.version}
                                  </span>
                                )}
                                {tech.updateStatus === 'vulnerable' && (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-red-500/15 border border-red-500/30 text-red-400">
                                    {tech.advisoriesCount || 1} CVE
                                  </span>
                                )}
                                {(tech.updateStatus === 'needs-update' || tech.updateStatus === 'eol') && (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400">
                                    {tech.updateStatus === 'eol' ? 'EOL' : `Update → ${tech.latestVersion}`}
                                  </span>
                                )}
                                {tech.updateStatus === 'up-to-date' && (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                                    Current
                                  </span>
                                )}
                              </div>
                              <a 
                                href={tech.website} 
                                target="_blank" 
                                rel="noreferrer"
                                className="text-gray-500 hover:text-white p-1 rounded-lg hover:bg-dark-800 transition-all shrink-0"
                                title={`Visit official ${tech.name} site`}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                            <p className="text-[11px] text-gray-400 mt-2 leading-relaxed">
                              {tech.description}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                /* NO TECH STACK DETECTED */
                <div className="glass-panel text-center p-10 rounded-3xl border border-white/5 space-y-4 my-auto">
                  <div className="mx-auto w-12 h-12 rounded-full bg-dark-900 border border-white/5 flex items-center justify-center text-gray-500">
                    <Layers className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-extrabold text-sm text-white">No Standard Signatures Detected</h4>
                    <p className="text-xs text-gray-400 max-w-sm mx-auto leading-relaxed">
                      No standard CMS platforms, analytics tags, tracking pixels, or common JavaScript frameworks were found in the page structure.
                    </p>
                  </div>
                  <p className="text-[10px] text-gray-500 italic max-w-xs mx-auto">
                    The target website might be running on a custom static/HTML foundation or utilizing internal proxy layers protecting header variables.
                  </p>
                </div>
              )}
            </div>
          )}

        </div>
        
        {/* Footer actions */}
        <div className="mt-6 border-t border-white/5 pt-4 shrink-0 flex justify-end relative z-10">
          <button
            onClick={onClose}
            className="bg-dark-800 hover:bg-dark-700 text-gray-300 hover:text-white font-bold text-xs px-6 py-2.5 rounded-xl border border-white/5 cursor-pointer hover:scale-102 active:scale-98 transition-all"
          >
            Close Panel
          </button>
        </div>
      </div>
    </div>
  );
}
