import React, { useState } from 'react';
import { HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';

/**
 * ScoringExplanation Component
 * Renders toggleable explanation panels explaining the backend scoring weights.
 */
export default function ScoringExplanation() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="glass-panel rounded-2xl p-5 border border-white/5">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between text-left font-bold text-sm tracking-wide text-gray-300 hover:text-white transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <HelpCircle className="w-4 h-4 text-brand-teal" />
          <span>Transparent Scoring Formulas</span>
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-gray-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-500" />
        )}
      </button>

      {isOpen && (
        <div className="mt-4 space-y-4 text-xs text-gray-400 border-t border-white/5 pt-4 transition-all duration-300">
          <div>
            <h4 className="font-bold text-brand-purple uppercase tracking-wider mb-1 text-[10px]">
              Performance Score (100 Points)
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li><span className="text-gray-300 font-semibold">Load Time (40%):</span> Evaluates Largest Contentful Paint (LCP). Under 1.5s yields full marks.</li>
              <li><span className="text-gray-300 font-semibold">Asset Size (30%):</span> Scans stylesheet, image, and JS bundle weight. Optimal is &lt; 1.5MB.</li>
              <li><span className="text-gray-300 font-semibold">API Response (30%):</span> Latency of the server (TTFB). Ideally under 200ms.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-brand-teal uppercase tracking-wider mb-1 text-[10px]">
              UX Score (100 Points)
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li><span className="text-gray-300 font-semibold">CTA Presence (30%):</span> Checks for highlighted call-to-actions above and below fold.</li>
              <li><span className="text-gray-300 font-semibold">Readability (30%):</span> Word count metrics. Optimal average sentence length is 12-18 words.</li>
              <li><span className="text-gray-300 font-semibold">Structure (40%):</span> Checks for mobile-viewport meta tags and layout overflows.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-brand-pink uppercase tracking-wider mb-1 text-[10px]">
              SEO Score (100 Points)
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li><span className="text-gray-300 font-semibold">Meta Tags (30%):</span> Verifies title headers and meta description configurations.</li>
              <li><span className="text-gray-300 font-semibold">Keyword Context (30%):</span> Scans image accessibility (Alt tags compliance ratio).</li>
              <li><span className="text-gray-300 font-semibold">Heading Layout (40%):</span> Validates standard H1 count (exactly one) and subhead levels.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-sky-400 uppercase tracking-wider mb-1 text-[10px]">
              Security & Production Score (100 Points)
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li><span className="text-gray-300 font-semibold">Transport & TLS (25%):</span> Audits HTTPS enforcement, certificate validity, and mixed content.</li>
              <li><span className="text-gray-300 font-semibold">Headers & CORS (25%):</span> Checks HSTS, CSP, Frame/Nosniff headers, CORS policy, and leaks.</li>
              <li><span className="text-gray-300 font-semibold">Auth & Routes (25%):</span> Verifies cookie flags, login safety, secrets, and protected route gating.</li>
              <li><span className="text-gray-300 font-semibold">Packages & Index (25%):</span> Scans library CVEs, outdated versions, indexation, and build hygiene.</li>
            </ul>
          </div>

          <div className="border-t border-white/5 pt-3 text-[11px] flex justify-between items-center">
            <span className="font-bold text-gray-200">Overall Rating:</span>
            <span className="text-brand-teal font-extrabold">(Perf + UX + SEO + Sec) / 4</span>
          </div>
        </div>
      )}
    </div>
  );
}
