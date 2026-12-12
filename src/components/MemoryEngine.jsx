import React, { useState } from 'react';
import { checkDemoMemory, useMockStore } from '../data/mockStore';
import { memoryStatusLabels, memoryTabs, selectMemory } from '../data/memory';
import {
  buttonClass, cellClass, fieldClass, ManagerDialog, ManagerField, ManagerTable,
  normalizeSearch, primaryClass, viDate,
} from './ManagerControls';

const statusColors = { confirmed: 'text-green-300', pending: 'text-yellow-300', checked: 'text-cyan-300' };

function MemoryDetails({ entry, onClose }) {
  return (
    <ManagerDialog title="Chi tiết dữ kiện mô phỏng" onClose={onClose}>
      {(close) => (
        <div className="space-y-4 text-sm">
          <h3 className="break-words font-semibold">{entry.title}</h3>
          <dl className="grid gap-2">
            {[
              ['Dữ kiện', entry.value],
              ['Nguồn trong Mock Store', entry.source],
              ['Trạng thái', memoryStatusLabels[entry.status]],
              ...(entry.checkedAt ? [['Ngày kiểm tra', viDate.format(new Date(entry.checkedAt))]] : []),
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-slate-950 p-3">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="mt-1 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap justify-end gap-2">
            <button className={buttonClass} onClick={close}>Đóng</button>
            <button className={primaryClass} disabled={Boolean(entry.checkedAt)} onClick={() => checkDemoMemory(entry.id)}>Đánh dấu đã kiểm tra</button>
          </div>
        </div>
      )}
    </ManagerDialog>
  );
}

export default function MemoryEngine() {
  const store = useMockStore();
  const [type, setType] = useState(memoryTabs[0][0]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const entries = selectMemory(store);
  const normalized = normalizeSearch(query);
  const visible = entries.filter((entry) => entry.type === type && (!status || entry.status === status) &&
    normalizeSearch([entry.title, entry.value, entry.source].join(' ')).includes(normalized));
  const selected = entries.find(({ id }) => id === selectedId);
  const title = memoryTabs.find(([id]) => id === type)[1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4" aria-label="Loại bộ nhớ">
        {memoryTabs.map(([id, label]) => (
          <button key={id} aria-pressed={type === id} className={type === id ? primaryClass : buttonClass}
            onClick={() => { setType(id); setQuery(''); setStatus(''); }}>{label}</button>
        ))}
      </div>
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-2">
        <ManagerField label="Tìm dữ kiện">
          <input className={fieldClass} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </ManagerField>
        <ManagerField label="Trạng thái kiểm tra">
          <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(memoryStatusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </ManagerField>
      </div>
      <ManagerTable title={title} columns={['Dữ kiện mô phỏng', 'Giá trị', 'Nguồn', 'Trạng thái']} count={visible.length}>
        {visible.map((entry) => (
          <tr key={entry.id} className="hover:bg-slate-800/30">
            <th scope="row" className={cellClass + ' min-w-40 font-medium'}>
              <button className="text-left text-cyan-300 hover:underline" onClick={() => setSelectedId(entry.id)}>{entry.title}</button>
            </th>
            <td className={cellClass + ' min-w-36 break-words'}>{entry.value}</td>
            <td className={cellClass + ' min-w-36 break-all text-xs text-slate-400'}>{entry.source}</td>
            <td className={cellClass + ' ' + statusColors[entry.status]}>{memoryStatusLabels[entry.status]}</td>
          </tr>
        ))}
      </ManagerTable>
      {selected && <MemoryDetails entry={selected} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
