import React from 'react';
import { Gauge, Cpu } from 'lucide-react';

/**
 * Navbar Component
 */
export default function Navbar() {
  return (
    <nav className="glass-panel sticky top-0 z-50 py-4 px-6 md:px-12 flex justify-between items-center bg-dark-950/80 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <div className="bg-gradient-to-tr from-brand-violet to-brand-pink p-2.5 rounded-xl flex items-center justify-center shadow-lg shadow-brand-violet/20">
          <Gauge className="w-5 h-5 text-white" />
        </div>
        <div>
          <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-white via-gray-200 to-gray-400 bg-clip-text text-transparent">
            WebOpt
          </span>
          <span className="text-brand-teal font-extrabold text-xl ml-0.5">Engine</span>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-xs bg-dark-700/60 border border-white/5 px-3 py-1.5 rounded-full text-gray-400 flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5 text-brand-teal animate-pulse" />
          SaaS Demo Architecture
        </span>
      </div>
    </nav>
  );
}
