import React from 'react';
import { Globe, ArrowRight } from 'lucide-react';
import { BrowserTab, SheetRow } from '../../types/skydive';

interface BrowserAppProps {
  tabs: BrowserTab[];
  activeUrl: string;
  sheetRows: SheetRow[];
  onNavigate: (url: string) => void;
}

const currency = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);

export const BrowserApp: React.FC<BrowserAppProps> = ({
  tabs,
  activeUrl,
  sheetRows,
  onNavigate,
}) => {
  const paid = sheetRows.filter((r) => r.status === 'Paid').reduce((s, r) => s + r.amount, 0);
  const overdue = sheetRows.filter((r) => r.status === 'Overdue').reduce((s, r) => s + r.amount, 0);
  const pending = sheetRows.filter((r) => r.status === 'Pending').reduce((s, r) => s + r.amount, 0);

  return (
    <div className="flex flex-col h-full bg-white text-[13px]">
      {/* Tab strip */}
      <div className="flex items-center gap-1 px-2.5 pt-2 bg-slate-100 border-b border-slate-200/80 shrink-0">
        {tabs.map((tab) => {
          const active = tab.url === activeUrl;
          return (
            <button
              key={tab.id}
              type="button"
              data-skydive-id={`browser-tab-${tab.id}`}
              onClick={() => onNavigate(tab.url)}
              className={`px-3 py-1.5 text-xs font-medium rounded-t-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-slate-900 border-t border-x border-slate-200/80 -mb-px'
                  : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              {tab.title}
            </button>
          );
        })}
      </div>

      {/* Address bar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200/70 bg-white shrink-0">
        <div className="flex-1 flex items-center gap-2 px-3 py-1 rounded-md bg-slate-100/80 text-xs text-slate-600 font-mono">
          <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{activeUrl}</span>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto skydive-scroll p-6">
        {activeUrl.includes('design-tokens') ? (
          <div className="max-w-lg flex flex-col gap-5">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">Brand Color Tokens</h3>
              <p className="mt-1 text-xs text-slate-500">Daylight slate foundation with sky-cobalt interaction ink.</p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { name: 'Ink', hex: '#0F172A' },
                { name: 'Cobalt', hex: '#0284C7' },
                { name: 'Sky', hex: '#38BDF8' },
                { name: 'Canvas', hex: '#F8FAFC' },
                { name: 'Border', hex: '#E2E8F0' },
                { name: 'Muted', hex: '#64748B' },
              ].map((sw) => (
                <div key={sw.name} className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="h-12" style={{ backgroundColor: sw.hex }} />
                  <div className="p-2 text-xs">
                    <div className="font-medium text-slate-900">{sw.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{sw.hex}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeUrl.includes('clients') ? (
          <div className="max-w-xl flex flex-col gap-3">
            <h3 className="font-display text-lg font-semibold text-slate-900">Active Billing Directory</h3>
            <div className="divide-y divide-slate-100 border-t border-b border-slate-200">
              {sheetRows.map((row) => (
                <div key={row.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">{row.client}</div>
                    <div className="text-slate-500 font-mono text-[11px]">{row.email}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-mono font-medium text-slate-900">{currency(row.amount)}</div>
                    <div className={row.status === 'Overdue' ? 'text-rose-600' : 'text-slate-400'}>{row.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-xl flex flex-col gap-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-900 tracking-tight">Q4 Billing Pulse</h3>
              <p className="mt-1 text-xs text-slate-500">Live snapshot synced directly from Q4 Invoices.sheet.</p>
            </div>
            <div className="grid grid-cols-3 gap-4 border-t border-b border-slate-200 py-4">
              <div>
                <div className="text-xs text-slate-500">Collected</div>
                <div className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">{currency(paid)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Pending</div>
                <div className="mt-1 font-mono text-lg font-semibold text-amber-700 tabular-nums">{currency(pending)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Overdue</div>
                <div className="mt-1 font-mono text-lg font-semibold text-rose-700 tabular-nums">{currency(overdue)}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('https://internal.company.co/clients')}
              className="self-start inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              View billing contacts
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
