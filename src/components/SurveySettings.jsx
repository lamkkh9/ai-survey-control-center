import React, { useState } from 'react';
import { saveDemoSettings, useMockStore } from '../data/mockStore';
import { logLevels } from '../data/system';
import { fieldClass, ManagerField, primaryClass } from './ManagerControls';

const panel = 'min-w-0 space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-4 md:p-5';

export default function SurveySettings() {
  const { settings, surveys } = useMockStore();
  const [notice, setNotice] = useState(null);

  return (
    <div className="space-y-4">
      <section className={panel} aria-label="Môi trường">
        <h2 className="text-sm font-semibold">Môi trường</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-950 p-3"><dt className="text-xs text-slate-400">Chế độ</dt><dd className="mt-1 text-sm text-cyan-300">Mô phỏng cục bộ</dd></div>
          <div className="rounded-lg bg-slate-950 p-3"><dt className="text-xs text-slate-400">Ngôn ngữ giao diện</dt><dd className="mt-1 text-sm">Tiếng Việt</dd></div>
        </dl>
      </section>
      <form key={JSON.stringify(settings)} className={panel} onChange={() => setNotice(null)} onSubmit={(event) => {
        event.preventDefault();
        try {
          saveDemoSettings(Object.fromEntries(new FormData(event.currentTarget)));
          setNotice({ text: 'Đã lưu cài đặt mô phỏng.' });
        } catch (error) {
          setNotice({ error: error.message });
        }
      }}>
        <h2 className="text-sm font-semibold">Tùy chọn ứng dụng</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <ManagerField label="Giao diện khung ứng dụng">
            <select name="theme" defaultValue={settings.theme} className={fieldClass}>
              <option value="dark">Tối</option><option value="light">Sáng</option>
            </select>
          </ManagerField>
          <ManagerField label="Khảo sát mặc định khi Start Test">
            <select name="defaultSurveyId" defaultValue={settings.defaultSurveyId} className={fieldClass}>
              {surveys.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
            </select>
          </ManagerField>
          <ManagerField label="Bộ lọc Nhật ký mặc định">
            <select name="logLevel" defaultValue={settings.logLevel} className={fieldClass}>
              <option value="">Tất cả mức độ</option>
              {Object.entries(logLevels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </ManagerField>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className={primaryClass}>Lưu cài đặt</button>
          {notice?.text && <p role="status" className="text-sm text-green-300">{notice.text}</p>}
          {notice?.error && <p role="alert" className="text-sm text-red-300">{notice.error}</p>}
        </div>
        <p className="text-xs text-slate-400">Tùy chọn lưu trong bộ nhớ trình duyệt và đặt lại khi tải lại trang.</p>
      </form>
    </div>
  );
}
