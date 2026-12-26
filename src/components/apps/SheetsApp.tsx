import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { SheetRow } from '../../types/skydive';

interface SheetsAppProps {
  title: string;
  rows: SheetRow[];
  highlightedCell: string | null;
  onUpdateCell: (rowId: string, field: keyof Omit<SheetRow, 'id'>, value: string | number) => void;
  onAddRow: () => void;
}

const currency = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);

export const SheetsApp: React.FC<SheetsAppProps> = ({
  title,
  rows,
  highlightedCell,
  onUpdateCell,
  onAddRow,
}) => {
  const [editing, setEditing] = useState<{ rowId: string; field: keyof Omit<SheetRow, 'id'> } | null>(null);

  const totalAmount = rows.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const overdueAmount = rows
    .filter((r) => r.status === 'Overdue')
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const overdueCount = rows.filter((r) => r.status === 'Overdue').length;

  const statusTextColor = (status: SheetRow['status']) => {
    if (status === 'Paid') return 'text-emerald-700';
    if (status === 'Overdue') return 'text-rose-700 font-medium';
    return 'text-amber-700';
  };

  return (
    <div className="flex flex-col h-full text-[13px] bg-white">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200/80 bg-slate-50/50 shrink-0 gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display font-semibold text-slate-900 truncate">{title}</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            {rows.length} rows
          </span>
        </div>

        <button
          type="button"
          data-skydive-id="sheets-add-row"
          onClick={onAddRow}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Row
        </button>
      </div>

      {/* Spreadsheet Grid */}
      <div className="flex-1 overflow-auto skydive-scroll">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
            <tr>
              <th className="w-9 px-2 py-2 border-r border-slate-200/80 text-center font-mono">#</th>
              <th className="px-3 py-2 border-r border-slate-200/80">Client</th>
              <th className="px-3 py-2 border-r border-slate-200/80">Invoice</th>
              <th className="px-3 py-2 border-r border-slate-200/80 text-right">Amount</th>
              <th className="px-3 py-2 border-r border-slate-200/80">Due Date</th>
              <th className="px-3 py-2 border-r border-slate-200/80">Status</th>
              <th className="px-3 py-2">Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const isOverdueRow = row.status === 'Overdue';
              return (
                <tr
                  key={row.id}
                  data-skydive-id={`sheets-${row.id}`}
                  className={`border-b border-slate-100 h-10 transition-colors ${
                    isOverdueRow ? 'bg-rose-50/35 hover:bg-rose-50/60' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="px-2 py-1.5 border-r border-slate-100 text-center font-mono text-xs text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>

                  {(['client', 'invoice', 'amount', 'dueDate', 'status', 'notes'] as const).map((field) => {
                    const cellId = `sheets-${row.id}-${field}`;
                    const isHighlighted = highlightedCell === cellId;
                    const isEditing = editing?.rowId === row.id && editing?.field === field;

                    return (
                      <td
                        key={field}
                        data-skydive-id={cellId}
                        onClick={() => setEditing({ rowId: row.id, field })}
                        className={`px-3 py-1.5 border-r last:border-r-0 border-slate-100 cursor-text transition-colors ${
                          field === 'amount' ? 'text-right font-mono tabular-nums' : ''
                        } ${field === 'invoice' || field === 'dueDate' ? 'font-mono text-xs tabular-nums' : ''} ${
                          isHighlighted ? 'bg-sky-100/80 ring-1 ring-inset ring-sky-500' : ''
                        }`}
                      >
                        {isEditing ? (
                          field === 'status' ? (
                            <select
                              autoFocus
                              value={row.status}
                              onBlur={() => setEditing(null)}
                              onChange={(e) => {
                                onUpdateCell(row.id, 'status', e.target.value);
                                setEditing(null);
                              }}
                              className="w-full bg-white text-slate-900 text-xs outline-none"
                            >
                              <option value="Paid">Paid</option>
                              <option value="Pending">Pending</option>
                              <option value="Overdue">Overdue</option>
                            </select>
                          ) : (
                            <input
                              autoFocus
                              type={field === 'amount' ? 'number' : 'text'}
                              defaultValue={String(row[field])}
                              onBlur={(e) => {
                                const val = field === 'amount' ? Number(e.target.value || 0) : e.target.value;
                                onUpdateCell(row.id, field, val);
                                setEditing(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  const target = e.target as HTMLInputElement;
                                  const val = field === 'amount' ? Number(target.value || 0) : target.value;
                                  onUpdateCell(row.id, field, val);
                                  setEditing(null);
                                } else if (e.key === 'Escape') {
                                  setEditing(null);
                                }
                              }}
                              className="w-full bg-white text-slate-900 outline-none"
                            />
                          )
                        ) : field === 'amount' ? (
                          <span className="text-slate-900">{currency(row.amount)}</span>
                        ) : field === 'status' ? (
                          <span className={statusTextColor(row.status)}>{row.status}</span>
                        ) : (
                          <span className="text-slate-700 truncate block max-w-[160px]">{row[field]}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Live Formula Summary Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200/80 bg-slate-50/70 shrink-0 text-xs">
        <div className="flex items-center gap-4">
          <div data-skydive-id="sheets-total-revenue" className="flex items-center gap-1.5">
            <span className="text-slate-500">Total billed</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{currency(totalAmount)}</span>
          </div>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <div data-skydive-id="sheets-overdue-total" className="flex items-center gap-1.5">
            <span className="text-slate-500">Overdue ({overdueCount})</span>
            <span className="font-mono font-semibold text-rose-700 tabular-nums">{currency(overdueAmount)}</span>
          </div>
        </div>
        <span className="text-slate-400 hidden sm:inline">Click any cell to edit</span>
      </div>
    </div>
  );
};
