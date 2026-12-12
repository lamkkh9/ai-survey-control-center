import React, { useEffect, useRef } from 'react';

export const fieldClass = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400';
export const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50';
export const primaryClass = buttonClass + ' border-cyan-700 text-cyan-300';
export const cellClass = 'px-3 py-2.5';
export const viDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
export const normalizeSearch = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll('đ', 'd').trim();

export function ManagerField({ label, children }) {
  return <label className="grid min-w-0 gap-1 text-xs text-slate-400">{label}{children}</label>;
}

export function ManagerTable({ title, columns, count, children }) {
  return (
    <section className="min-w-0 space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4 md:p-5">
      <h2 className="text-sm font-semibold">{title} ({count})</h2>
      {count ? (
        <div className="overflow-x-auto rounded-lg border border-slate-800" tabIndex={0} role="region" aria-label={title}>
          <table className="w-full text-left text-xs md:text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/50 text-slate-400">
              <tr>{columns.map((column) => <th key={column} scope="col" className={cellClass}>{column}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-800">{children}</tbody>
          </table>
        </div>
      ) : (
        <p role="status" className="py-6 text-center text-sm text-slate-400">Không tìm thấy kết quả phù hợp.</p>
      )}
    </section>
  );
}

export function ManagerDialog({ title, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="manager-dialog-title"
      className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-auto rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 backdrop:bg-black/70">
      <h2 id="manager-dialog-title" className="mb-4 text-lg font-semibold">{title}</h2>
      {children(() => dialog.current.close())}
    </dialog>
  );
}
