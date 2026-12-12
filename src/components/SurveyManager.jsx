import React, { useState } from 'react';
import { sessionStatusLabels, useMockStore } from '../data/mockStore';
import {
  buttonClass, cellClass, fieldClass, ManagerDialog, ManagerField, ManagerTable, normalizeSearch, viDate,
} from './ManagerControls';

const columns = ['Mã khảo sát', 'Tiêu đề', 'Nền tảng', 'Nhà cung cấp', 'Thời lượng', 'Phần thưởng', 'Trạng thái', 'Phiên gần nhất', 'Cập nhật'];
const collator = new Intl.Collator('vi', { sensitivity: 'base' });
const compare = {
  updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  title: (a, b) => collator.compare(a.title, b.title),
  duration: (a, b) => a.duration - b.duration,
};
const formatDate = (date) => viDate.format(new Date(date));

function SurveyDialog({ survey, sessions, onClose }) {
  const values = [
    ['Mã khảo sát', survey.id], ['Nền tảng', survey.platform], ['Nhà cung cấp', survey.provider],
    ['Thời lượng', survey.duration + ' phút'], ['Phần thưởng', survey.reward],
    ['Trạng thái', survey.status], ['Cập nhật', formatDate(survey.updatedAt)],
  ];
  return (
    <ManagerDialog title={survey.title} onClose={onClose}>
      {(close) => (
        <>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {values.map(([label, value]) => (
              <div key={label} className="min-w-0 rounded bg-slate-950 p-2">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="mt-1 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mb-2 mt-5 text-sm font-semibold">Phiên khảo sát</h3>
          {sessions.length ? (
            <ul className="divide-y divide-slate-800 text-sm">
              {sessions.map(({ id, date, status }) => (
                <li key={id} className="flex flex-wrap justify-between gap-1 py-2">
                  <span className="break-all text-slate-300">{id}</span>
                  <span>{formatDate(date)} · {sessionStatusLabels[status]}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-400">Chưa có phiên khảo sát.</p>}
          <div className="mt-4 flex justify-end"><button className={buttonClass} onClick={close}>Đóng</button></div>
        </>
      )}
    </ManagerDialog>
  );
}

export default function SurveyManager() {
  const { surveys: surveyRecords, sessions, platforms } = useMockStore();
  const platformsById = new Map(platforms.map(({ id, name }) => [id, name]));
  const surveys = surveyRecords.map((survey) => ({ ...survey, platform: platformsById.get(survey.platformId) ?? survey.platformId }));
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState('updated');
  const [selectedId, setSelectedId] = useState(null);
  const normalized = normalizeSearch(query);
  const visible = surveys.filter((survey) =>
    (!platform || survey.platformId === platform) &&
    (!status || survey.status === status) &&
    normalizeSearch([survey.id, survey.title, survey.platform, survey.provider].join(' ')).includes(normalized))
    .sort(compare[sortBy]);
  const sessionsBySurvey = new Map();
  for (const session of [...sessions].reverse().sort((a, b) => b.date.localeCompare(a.date))) {
    if (!sessionsBySurvey.has(session.surveyId)) sessionsBySurvey.set(session.surveyId, []);
    sessionsBySurvey.get(session.surveyId).push(session);
  }
  const selected = surveys.find(({ id }) => id === selectedId);

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">Khảo sát mô phỏng</p>
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <ManagerField label="Tìm khảo sát"><input type="search" className={fieldClass} value={query} onChange={(event) => setQuery(event.target.value)} /></ManagerField>
        <ManagerField label="Nền tảng">
          <select className={fieldClass} value={platform} onChange={(event) => setPlatform(event.target.value)}>
            <option value="">Tất cả nền tảng</option>{platforms.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </ManagerField>
        <ManagerField label="Trạng thái">
          <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Tất cả trạng thái</option>{[...new Set(surveys.map((survey) => survey.status))].map((value) => <option key={value}>{value}</option>)}
          </select>
        </ManagerField>
        <ManagerField label="Sắp xếp">
          <select className={fieldClass} value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="updated">Cập nhật gần nhất</option><option value="title">Tiêu đề A–Z</option><option value="duration">Thời lượng tăng dần</option>
          </select>
        </ManagerField>
      </div>
      <ManagerTable title="Danh sách khảo sát" columns={columns} count={visible.length}>
        {visible.map((survey) => {
          const latest = sessionsBySurvey.get(survey.id)?.[0];
          return (
            <tr key={survey.id} className="hover:bg-slate-800/30">
              <td className={cellClass + ' whitespace-nowrap font-mono text-xs text-slate-400'}>{survey.id}</td>
              <th scope="row" className={cellClass + ' min-w-32 font-medium'}>
                <button className="text-left text-cyan-300 hover:underline" onClick={() => setSelectedId(survey.id)}>{survey.title}</button>
              </th>
              {[survey.platform, survey.provider, survey.duration + ' phút', survey.reward, survey.status].map((value, index) => (
                <td key={columns[index + 2]} className={cellClass + ' min-w-20'}>{value}</td>
              ))}
              <td className={cellClass + ' min-w-32 text-xs'}>
                {latest ? <>{latest.id}<span className="block text-slate-400">{sessionStatusLabels[latest.status]}</span></> : '—'}
              </td>
              <td className={cellClass}><time dateTime={survey.updatedAt}>{formatDate(survey.updatedAt)}</time></td>
            </tr>
          );
        })}
      </ManagerTable>
      {selected && <SurveyDialog survey={selected} sessions={sessionsBySurvey.get(selected.id) ?? []} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
