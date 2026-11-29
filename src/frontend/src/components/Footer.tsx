import React from 'react';
import type { Supermarket } from '../types';
import { ShieldCheck, Info, CheckCircle2, AlertTriangle, ShoppingBag } from 'lucide-react';

interface FooterProps {
  supermarkets?: Supermarket[];
  onNavigate?: (page: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ supermarkets = [], onNavigate }) => {
  return (
    <footer className="bg-white border-t border-slate-200 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <span className="font-display font-bold text-lg text-slate-900">
                PriceWise <span className="text-emerald-600">LK</span>
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-600 leading-relaxed">
              Independent Sri Lankan supermarket price intelligence. Built on strict data integrity principles with zero fabricated prices or simulated products.
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wider">Explore</h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              {[
                { id: 'compare', label: 'Compare Prices' },
                { id: 'search', label: 'Browse Categories' },
                { id: 'offers', label: "Today's Offers" },
                { id: 'drops', label: 'Price Drops' },
                { id: 'list', label: 'Shopping List' },
                { id: 'status', label: 'Collector Audits' },
              ].map(link => (
                <li key={link.id}>
                  <button
                    onClick={() => onNavigate?.(link.id)}
                    className="hover:text-emerald-700 font-medium transition"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wider">Supermarket Feeds</h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              {supermarkets.length === 0 ? (
                <li className="text-slate-400 italic">Loading feed status...</li>
              ) : (
                supermarkets.map(s => {
                  const isActive = s.IntegrationStatus === 'active';
                  return (
                    <li key={s.Slug} className="flex items-start gap-2">
                      {isActive ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold text-slate-800">{s.Name}</span>
                        <span className="block text-[11px] text-slate-500 capitalize">
                          {s.IntegrationStatus}
                        </span>
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wider">Data Integrity</h4>
            <div className="mt-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-2">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p>
                  Collected exclusively from authorized, public Sri Lankan supermarket storefronts.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p>
                  All prices show actual recorded shelf observation timestamps.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
          <p>© {new Date().getFullYear()} PriceWise LK. Product trademarks belong to their respective owners.</p>
          <p className="mt-2 sm:mt-0">Colombo, Sri Lanka</p>
        </div>
      </div>
    </footer>
  );
};
