import React, { useState } from 'react';
import { selectDashboard, sessionStatusLabels, useMockStore } from '../data/mockStore';
import { cellClass, fieldClass, ManagerField, ManagerTable } from './ManagerControls';

const number = new Intl.NumberFormat('vi-VN');
const panel = 'min-w-0 space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-4 md:p-5';
const barColors = { running: 'bg-cyan-500', completed: 'bg-green-500', review: 'bg-yellow-500', failed: 'bg-red-500', paused: 'bg-purple-500', stopped: 'bg-slate-500' };

export default function SurveyAnalytics() {
  const store = useMockStore();
  const [period, setPeriod] = useState('7');
  const [platform, setPlatform] = useState('');
  const [status, setStatus] = useState('');
  const cutoff = period ? new Date(Date.parse(store.snapshotDate) - (Number(period) - 1) * 86_400_000).toISOString().slice(0, 10) : '';
  const platformsById = new Map(store.platforms.map(({ id, name }) => [id, name]));
  const surveys = store.surveys.filter((survey) => !platform || survey.platformId === platform);
  const surveyIds = new Set(surveys.map(({ id }) => id));
  const sessions = store.sessions.filter((session) => session.date >= cutoff && session.date <= store.snapshotDate &&
    (!status || session.status === status) && surveyIds.has(session.surveyId));
  const stats = selectDashboard({ ...store, sessions });
  const cards = [
    ['Tổng số phiên', sessions.length], ['Phiên hoàn thành', stats.completed], ['Tỷ lệ hoàn thành', stats.completion + '%'],
    ['Câu hỏi đã phân tích', stats.questions], ['Lượt AI cục bộ', stats.localCalls], ['Lượt AI trực tuyến', stats.onlineCalls],
    ['Token theo phiên', stats.tokens], ['Lỗi phát hiện', stats.errors],
  ];

  return (
    <div className="space-y-4">
      <section className={panel} aria-label="Bộ lọc thống kê">
        <p className="text-sm text-slate-400">Dữ liệu mô phỏng đến {store.snapshotDate.split('-').reverse().join('/')}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <ManagerField label="Khoảng thời gian">
            <select className={fieldClass} value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="3">3 ngày</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="">Toàn bộ</option>
            </select>
          </ManagerField>
          <ManagerField label="Nền tảng">
            <select className={fieldClass} value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="">Tất cả nền tảng</option>
              {store.platforms.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </ManagerField>
          <ManagerField label="Trạng thái phiên">
            <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Tất cả trạng thái</option>
              {Object.entries(sessionStatusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </ManagerField>
        </div>
      </section>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-800 border-l-cyan-600 bg-slate-900 p-3">
            <dt className="text-xs text-slate-400">{label}</dt>
            <dd className="mt-1 text-xl font-bold text-cyan-300">{typeof value === 'number' ? number.format(value) : value}</dd>
          </div>
        ))}
      </dl>
      <section className={panel} aria-labelledby="distribution-title">
        <h2 id="distribution-title" className="text-sm font-semibold">Phân bố theo trạng thái</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {Object.entries(sessionStatusLabels).map(([id, label]) => (
            <li key={id} className="min-w-0 rounded-lg border border-slate-800 bg-slate-950 p-3 text-sm">
              <div className="mb-2 flex justify-between gap-2"><span>{label}</span><span className="font-semibold">{stats[id]}</span></div>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div className={'h-full ' + barColors[id]} style={{ width: (sessions.length ? stats[id] / sessions.length * 100 : 0) + '%' }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <ManagerTable title="Theo khảo sát" columns={['Khảo sát', 'Nền tảng', 'Tổng phiên', 'Hoàn thành', 'Câu đã phân tích', 'Token']} count={surveys.length}>
        {surveys.map(({ id, title, platformId }) => {
          const related = sessions.filter(({ surveyId }) => surveyId === id);
          return (
            <tr key={id} className="hover:bg-slate-800/30">
              <th scope="row" className={cellClass + ' min-w-40 font-medium text-cyan-300'}>{title}</th>
              <td className={cellClass + ' min-w-32'}>{platformsById.get(platformId) ?? platformId}</td>
              <td className={cellClass}>{related.length}</td>
              <td className={cellClass}>{related.filter((session) => session.status === 'completed').length}</td>
              <td className={cellClass}>{number.format(related.reduce((sum, session) => sum + session.questions, 0))}</td>
              <td className={cellClass}>{number.format(related.reduce((sum, session) => sum + session.tokens, 0))}</td>
            </tr>
          );
        })}
      </ManagerTable>
    </div>
  );
}

