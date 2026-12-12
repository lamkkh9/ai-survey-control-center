import React, { useState } from 'react';
import { useMockStore } from '../data/mockStore';
import { logLevels, logSources } from '../data/system';
import {
  buttonClass, cellClass, fieldClass, ManagerDialog, ManagerField, ManagerTable, normalizeSearch,
} from './ManagerControls';

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh',
});
const levelColor = { info: 'text-cyan-300', warning: 'text-yellow-300', error: 'text-red-300' };
const timestamp = (date) => dateTime.format(new Date(date));

export default function SurveyLogs() {
  const { logs, settings } = useMockStore();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState(settings.logLevel);
  const [source, setSource] = useState('');
  const [selected, setSelected] = useState(null);
  const search = normalizeSearch(query);
  const visible = logs.filter((log) => (!level || level === log.level) && (!source || source === log.source) &&
    normalizeSearch([log.id, log.message, log.sessionId, log.taskId, log.deviceId, logSources[log.source]].join(' ')).includes(search));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-3">
        <ManagerField label="Tìm sự kiện">
          <input type="search" className={fieldClass} value={query} onChange={(event) => setQuery(event.target.value)} />
        </ManagerField>
        <ManagerField label="Mức độ">
          <select className={fieldClass} value={level} onChange={(event) => setLevel(event.target.value)}>
            <option value="">Tất cả mức độ</option>
            {Object.entries(logLevels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </ManagerField>
        <ManagerField label="Nguồn sự kiện">
          <select className={fieldClass} value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="">Tất cả nguồn</option>
            {Object.entries(logSources).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </ManagerField>
      </div>
      <ManagerTable title="Nhật ký mô phỏng" columns={['Thời gian', 'Mức độ', 'Nguồn', 'Sự kiện']} count={visible.length}>
        {visible.map((log) => (
          <tr key={log.id} className="hover:bg-slate-800/30">
            <td className={cellClass + ' whitespace-nowrap text-xs text-slate-400'}><time dateTime={log.at}>{timestamp(log.at)}</time></td>
            <td className={cellClass + ' whitespace-nowrap ' + levelColor[log.level]}>{logLevels[log.level]}</td>
            <td className={cellClass + ' min-w-24'}>{logSources[log.source]}</td>
            <th scope="row" className={cellClass + ' min-w-52 text-left font-medium'}>
              <button className="break-words text-left text-cyan-300 hover:underline" onClick={() => setSelected(log)}>{log.message}</button>
            </th>
          </tr>
        ))}
      </ManagerTable>
      {selected && (
        <ManagerDialog title="Chi tiết sự kiện" onClose={() => setSelected(null)}>
          {(close) => (
            <div className="space-y-3 text-sm">
              <p className="break-words">{selected.message}</p>
              <dl className="grid grid-cols-2 gap-2">
                {[
                  ['Mã sự kiện', selected.id], ['Thời gian', timestamp(selected.at)],
                  ['Nguồn', logSources[selected.source]], ['Mức độ', logLevels[selected.level]],
                  ['Thiết bị', selected.deviceId ?? '—'], ['Phiên', selected.sessionId ?? '—'], ['Tác vụ', selected.taskId ?? '—'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-slate-950 p-3">
                    <dt className="text-xs text-slate-400">{label}</dt><dd className="mt-1 break-words">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex justify-end"><button className={buttonClass} onClick={close}>Đóng</button></div>
            </div>
          )}
        </ManagerDialog>
      )}
    </div>
  );
}

