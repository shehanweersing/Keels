import React from 'react';
import type { Supermarket } from '../types';
import { ShieldCheck, CheckCircle2, AlertTriangle, ShoppingBag } from 'lucide-react';

interface FooterProps {
  supermarkets?: Supermarket[];
  onNavigate?: (page: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ supermarkets = [], onNavigate }) => {
  return (
    <footer className="bg-[#0B281D] text-[#F6F3E8] border-t border-[#F6F3E8]/10">
      <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-1 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#F6F3E8] text-[#103B2B] flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <span className="font-display font-black uppercase text-xl tracking-wide text-[#F6F3E8]">
                PriceWise <span className="text-[#EBC34B]">LK</span>
              </span>
            </div>
            <p className="text-xs text-[#F6F3E8]/70 leading-relaxed">
              Independent Sri Lankan supermarket price comparison. Built on verified shelf observations with zero fabricated prices or simulated products.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-xs text-[#EBC34B] uppercase tracking-[0.16em]">Explore</h4>
            <ul className="mt-3 space-y-1 text-xs text-[#F6F3E8]/80">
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
                    type="button"
                    onClick={() => onNavigate?.(link.id)}
                    className="min-h-[36px] py-1 hover:text-[#EBC34B] font-medium transition text-left focus:outline-none focus-visible:underline"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-xs text-[#EBC34B] uppercase tracking-[0.16em]">Supported Supermarkets</h4>
            <ul className="mt-3 space-y-2.5 text-xs text-[#F6F3E8]/80">
              {supermarkets.length === 0 ? (
                <li className="text-[#F6F3E8]/50 italic">Loading feed status…</li>
              ) : (
                supermarkets.map(s => {
                  const isActive = s.IntegrationStatus === 'active';
                  return (
                    <li key={s.Slug} className="flex items-start gap-2">
                      {isActive ? (
                        <CheckCircle2 className="w-4 h-4 text-[#EBC34B] shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold text-[#F6F3E8]">{s.Name}</span>
                        <span className="block text-[11px] text-[#F6F3E8]/60 capitalize">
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
            <h4 className="font-bold text-xs text-[#EBC34B] uppercase tracking-[0.16em]">Data Integrity</h4>
            <div className="mt-3 p-4 rounded-xl bg-[#103B2B] border border-[#F6F3E8]/10 text-xs text-[#F6F3E8]/80 space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#EBC34B] shrink-0 mt-0.5" />
                <p>
                  Collected exclusively from authorized, public Sri Lankan supermarket storefronts.
                </p>
              </div>
              <p className="text-[#F6F3E8]/70 leading-relaxed">
                Prices and availability may change. Please verify with the supermarket before purchasing.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#F6F3E8]/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#F6F3E8]/60">
          <p>© {new Date().getFullYear()} PriceWise LK. Product trademarks belong to their respective owners.</p>
          <p>Sri Lanka</p>
        </div>
      </div>
    </footer>
  );
};
