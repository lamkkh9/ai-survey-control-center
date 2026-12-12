import React from 'react';
import { getRoutePreviews } from '../data/routePreviews';

import { useMockStore } from '../data/mockStore';

export default function RoutePreview({ route }) {
  const { columns, rows } = getRoutePreviews(useMockStore())[route.id];
  return (
    <section aria-label={route.label} className="rounded-xl border border-slate-800 bg-slate-900">
      <p className="border-b border-slate-800 px-4 py-3 text-sm text-slate-400">Bản xem trước · Dữ liệu mô phỏng</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-slate-400">
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col" className="px-4 py-3 font-semibold">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {rows.map(([first, ...rest]) => (
              <tr key={first}>
                <th scope="row" className="px-4 py-3 font-medium text-slate-100">{first}</th>
                {rest.map((value, index) => <td key={columns[index + 1]} className="px-4 py-3 text-slate-300">{value}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

