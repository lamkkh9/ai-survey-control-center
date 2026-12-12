import React from 'react';
import { Activity, CheckCircle2, ShieldCheck, Zap } from 'lucide-react';
import { selectDashboard, sessionStatusLabels, useMockStore } from '../data/mockStore';

const number = new Intl.NumberFormat('vi-VN');
const panel = 'min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4 md:p-5';
const dateLabel = (date) => date.slice(8) + '/' + date.slice(5, 7);

export default function DashboardOverview() {
  const mockStore = useMockStore();
  const stats = selectDashboard(mockStore);
  const cards = [
    ['Tổng số thiết bị', stats.totalDevices, 'border-cyan-500 text-cyan-400'],
    ['Thiết bị đang kết nối', stats.connected, 'border-green-500 text-green-400'],
    ['Phiên kiểm thử đang chạy', stats.running, 'border-yellow-500 text-yellow-400'],
    ['Phiên đã hoàn thành', stats.completed, 'border-purple-500 text-purple-400'],
  ];
  const usage = [
    ['Phiên cần xác nhận', stats.review, 'text-yellow-400'],
    ['Lỗi phát hiện', stats.errors, 'text-red-400'],
    ['Câu hỏi đã phân tích', stats.questions, 'text-cyan-400'],
    ['AI Local Usage', stats.localCalls, 'text-green-400', 'lượt'],
    ['AI Online Usage', stats.onlineCalls, 'text-purple-400', 'lượt'],
    ['Token Usage', stats.tokens, 'text-cyan-400', 'token'],
  ];
  const maxDaily = Math.max(1, ...stats.daily.map(({ total }) => total));
  const healthy = stats.health.filter(({ ready }) => ready).length;

  return (
    <div className="space-y-4 md:space-y-6">
      <p className="text-sm text-slate-400">Dữ liệu mô phỏng · {dateLabel(mockStore.snapshotDate)}/{mockStore.snapshotDate.slice(0, 4)}</p>
      <dl className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {cards.map(([label, value, color]) => (
          <div key={label} className={`rounded-r-lg border-l-4 bg-slate-900 p-3 shadow-lg md:p-4 ${color}`}>
            <dt className="text-xs text-slate-400 md:text-sm">{label}</dt>
            <dd className="mt-1 text-lg font-bold md:text-2xl">{number.format(value)}</dd>
          </div>
        ))}
      </dl>

      <section className={panel + ' space-y-4'} aria-labelledby="activity-title">
        <h2 id="activity-title" className="flex items-center gap-2 text-sm font-semibold">
          <Zap size={18} className="shrink-0 text-yellow-400" aria-hidden="true" /> Phiên khảo sát trong 7 ngày
        </h2>
        <figure className="rounded-lg border border-slate-800 bg-slate-950 p-3 md:px-6">
          <ul className="grid grid-cols-7 gap-1.5 md:gap-4" aria-label="Số phiên theo ngày ghi nhận">
            {stats.daily.map(({ date, total }) => (
              <li key={date} className="min-w-0 text-center text-xs">
                <div className="flex h-28 flex-col items-center justify-end border-b border-slate-800">
                  <span className="pb-1 font-semibold text-cyan-300">{total}<span className="sr-only"> phiên</span></span>
                  <div aria-hidden="true" className="w-full max-w-16 rounded-t bg-cyan-500/70"
                    style={{ height: total / maxDaily * 80 }} />
                </div>
                <time className="mt-2 block text-slate-400" dateTime={date}>{dateLabel(date)}</time>
              </li>
            ))}
          </ul>
        </figure>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {usage.map(([label, value, color, unit]) => (
            <div key={label} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className={`mt-1 text-lg font-bold ${color}`}>
                {number.format(value)} {unit && <span className="text-xs font-normal text-slate-400">{unit}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={panel + ' space-y-3'} aria-labelledby="completion-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="completion-title" className="flex items-center gap-2 text-sm font-semibold">
            <Activity size={18} className="shrink-0 text-cyan-400" aria-hidden="true" /> Tỷ lệ hoàn thành phiên
          </h2>
          <span className="text-sm font-bold text-cyan-400">{stats.completion}%</span>
        </div>
        <div role="progressbar" aria-labelledby="completion-title" aria-valuenow={stats.completion}
          className="h-2.5 overflow-hidden rounded-full border border-slate-800 bg-slate-950">
          <div className="h-full bg-gradient-to-r from-cyan-500 to-green-400" style={{ width: stats.completion + '%' }} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 md:gap-6">
        <section className={panel + ' space-y-3'} aria-labelledby="health-title">
          <h2 id="health-title" className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck size={18} className="shrink-0 text-green-400" aria-hidden="true" /> System Health
            <span className="ml-auto text-slate-400">{healthy}/{stats.health.length} sẵn sàng</span>
          </h2>
          <ul className="divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-950">
            {stats.health.map(({ name, ready }) => (
              <li key={name} className="flex justify-between gap-3 px-3 py-2 text-sm">
                {name}
                <span className={ready ? 'text-green-400' : 'text-yellow-400'}>{ready ? 'Sẵn sàng' : 'Gián đoạn'}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={panel + ' space-y-3'} aria-labelledby="recent-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="recent-title" className="flex items-center gap-2 text-sm font-semibold">
              <CheckCircle2 size={18} className="shrink-0 text-cyan-400" aria-hidden="true" /> Phiên gần đây
            </h2>
            <a href="#/sessions" className="rounded text-xs text-cyan-300 hover:underline">Tất cả phiên</a>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950">
            <table aria-labelledby="recent-title" className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th scope="col" className="px-3 py-2">Khảo sát</th>
                  <th scope="col" className="px-3 py-2">Ngày</th>
                  <th scope="col" className="px-3 py-2">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {stats.recent.map(({ id, title, date, status }) => (
                  <tr key={id}>
                    <th scope="row" className="px-3 py-2 font-medium">{title}<span className="mt-0.5 block text-slate-400">{id}</span></th>
                    <td className="px-3 py-2"><time dateTime={date}>{dateLabel(date)}</time></td>
                    <td className="px-3 py-2 text-slate-300">{sessionStatusLabels[status]}</td>
                  </tr>
                ))}
                {!stats.recent.length && <tr><td colSpan={3} className="px-3 py-4 text-slate-400">Chưa có phiên khảo sát.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

