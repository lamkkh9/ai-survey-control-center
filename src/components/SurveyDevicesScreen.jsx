import React, { useEffect, useRef, useState } from 'react';
import { Edit2, MonitorPlay, Plus, Search, Trash2 } from 'lucide-react';
import { inspectorHref } from '../data/simulator';
import { filterDevices } from '../utils/device-filters';
import {
  activeSessionFor, changeDemoRun, deviceStatus, removeDemoDevice, saveDemoDevice,
  sessionStatusLabels, useMockStore,
} from '../data/mockStore';

const statusLabels = { idle: 'Sẵn sàng', offline: 'Ngoại tuyến', ...sessionStatusLabels };
const statusColors = {
  idle: 'bg-green-500/20 text-green-400',
  running: 'bg-cyan-500/20 text-cyan-300',
  paused: 'bg-yellow-500/20 text-yellow-400',
  offline: 'bg-slate-700 text-slate-300',
};
const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50';
const primary = button + ' border-cyan-800 bg-cyan-900/50 text-cyan-300 hover:bg-cyan-800';
const input = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100';
const defaults = { name: '', model: '', os: '', battery: 100, connected: true };
const percent = (session, count) => session && count ? Math.min(100, Math.round(session.questions / count * 100)) : 0;

function DeviceDetails({ device, session }) {
  const facts = [
    ['Model', device.model], ['Android Version', device.os],
    ['Pin', device.battery + '%'], ['Kết nối', device.connected ? 'Đã kết nối' : 'Ngoại tuyến'],
    ['Nền tảng', device.platform ?? '—'],
    ['Phiên hiện tại', session?.id ?? '—'],
    ['Câu hỏi hiện tại', session ? (session.questions + 1) + ' / ' + device.questionCount : '—'],
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded bg-slate-950 p-2">
            <dt className="text-slate-400">{label}</dt>
            <dd className="mt-1 break-words text-slate-200">{value}</dd>
          </div>
        ))}
      </dl>
      <label className="block text-xs text-slate-300">
        <span className="flex justify-between">Tiến độ <span>{percent(session, device.questionCount)}%</span></span>
        <progress className="mt-1 h-2 w-full accent-cyan-500" max="100" value={percent(session, device.questionCount)} />
      </label>
    </>
  );
}

function DeviceDialog({ dialog, device, session, onClose }) {
  const ref = useRef(null);
  const fields = device ?? defaults;
  const editing = dialog.type === 'edit' || dialog.type === 'add';
  const title = {
    add: 'Thêm thiết bị demo', edit: 'Sửa thiết bị demo', details: 'Chi tiết thiết bị',
    delete: 'Xóa thiết bị demo',
  }[dialog.type];

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="device-dialog-title"
      className="max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-auto rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 backdrop:bg-black/70">
      <h2 id="device-dialog-title" className="mb-4 text-lg font-semibold">{title}</h2>
      {editing ? (
        <form className="grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const name = data.get('name').trim();
          const model = data.get('model').trim();
          const os = data.get('os').trim();
          if (!name || !model || !os) {
            const field = event.currentTarget.elements.namedItem(!name ? 'name' : !model ? 'model' : 'os');
            field.value = '';
            field.reportValidity();
            return;
          }
          saveDemoDevice(device?.id, { name, model, os, battery: Number(data.get('battery')), connected: data.has('connected') });
          ref.current.close();
        }}>
          {[['name', 'Tên thiết bị'], ['model', 'Model'], ['os', 'Android Version']].map(([key, label]) => (
            <label key={key} className="grid gap-1 text-sm">{label}
              <input required name={key} defaultValue={fields[key]} maxLength={60} className={input} />
            </label>
          ))}
          <label className="grid gap-1 text-sm">Pin (%)
            <input required type="number" name="battery" min="0" max="100" defaultValue={fields.battery} className={input} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input name="connected" type="checkbox" defaultChecked={fields.connected} disabled={Boolean(session)} />
            Đã kết nối
          </label>
          {session && <input type="hidden" name="connected" value="on" />}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => ref.current.close()} className={button}>Hủy</button>
            <button className={primary}>Lưu</button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="break-words text-sm text-slate-300">{device.name} · {device.id}</p>
          {dialog.type === 'delete' ? (
            <p className="text-sm text-slate-300">Xóa thiết bị khỏi danh sách demo. Lịch sử phiên vẫn được giữ.</p>
          ) : (
            <>
              <DeviceDetails device={device} session={session} />
            </>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={() => ref.current.close()} className={button}>{dialog.type === 'delete' ? 'Hủy' : 'Đóng'}</button>
            {dialog.type === 'delete' && (
              <button className={button + ' border-red-800 text-red-300'} onClick={() => {
                removeDemoDevice(device.id);
                ref.current.close();
              }}>Xác nhận xóa</button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

export default function SurveyDevicesScreen() {
  const { devices, sessions, surveys, settings, questions, platforms } = useMockStore();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [surveyId, setSurveyId] = useState(settings.defaultSurveyId);
  const [dialog, setDialog] = useState(null);
  const listed = devices.map((device) => {
    const session = activeSessionFor(sessions, device.id);
    const platformId = surveys.find((survey) => survey.id === session?.surveyId)?.platformId;
    const platform = platforms.find(({ id }) => id === platformId)?.name;
    return { ...device, session, platform, questionCount: session?.questionCount ?? questions.length, status: deviceStatus(device, session), device_id: device.id };
  });
  const visible = filterDevices(listed, search, status);
  const dialogDevice = listed.find(({ id }) => id === dialog?.id);

  return (
    <section aria-label="Thiết bị demo" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400">Thiết bị mô phỏng · {devices.length} thiết bị</p>
        <button className={primary} onClick={() => setDialog({ type: 'add' })}><Plus size={16} /> Thêm thiết bị demo</button>
      </div>
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-3">
        <label className="min-w-0 text-xs text-slate-400">
          <span className="mb-1 flex items-center gap-1"><Search size={13} /> Tìm theo tên hoặc ID</span>
          <input className={input} value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label className="min-w-0 text-xs text-slate-400">
          <span className="mb-1 block">Trạng thái</span>
          <select className={input} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="ALL">Tất cả</option>
            {Object.keys(statusColors).map((key) => <option key={key} value={key.toUpperCase()}>{statusLabels[key]}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-xs text-slate-400">
          <span className="mb-1 block">Khảo sát dùng khi Start Test</span>
          <select className={input} value={surveyId} onChange={(event) => setSurveyId(event.target.value)}>
            {surveys.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
      </div>
      {!visible.length && <p role="status" className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">Không có thiết bị khớp tìm kiếm và bộ lọc.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 md:gap-4">
        {visible.map((device) => {
          const { id, session } = device;
          const open = (type) => setDialog({ type, id });
          return (
            <article key={id} aria-label={id} className="min-w-0 space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-lg transition hover:border-cyan-700">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <button className="break-words text-left font-bold text-slate-200 hover:text-cyan-300" onClick={() => open('details')}>{device.name}</button>
                  <p className="text-xs text-slate-400">{id}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${statusColors[device.status]}`}>{statusLabels[device.status]}</span>
              </div>
              <DeviceDetails device={device} session={session} />
              <div className="flex flex-wrap gap-2">
                <a className={primary} href={inspectorHref(id)}><MonitorPlay size={14} /> Live Inspector</a>
                <button className={button} onClick={() => open('edit')}><Edit2 size={13} /> Sửa</button>
                <button className={button} disabled={Boolean(session)} onClick={() => open('delete')}><Trash2 size={13} /> Xóa</button>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-2">
                {session ? (
                  <>
                    {session.status === 'running'
                      ? <button className={button} onClick={() => changeDemoRun(id, 'pause', undefined, session.id)}>Pause</button>
                      : <button className={primary} onClick={() => changeDemoRun(id, 'resume', undefined, session.id)}>Resume</button>}
                    <button className={button} onClick={() => changeDemoRun(id, 'stop', undefined, session.id)}>Stop</button>
                  </>
                ) : (
                  <button className={primary} disabled={!device.connected || !surveyId} onClick={() => changeDemoRun(id, 'start', surveyId)}>Start Test</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {dialog && (dialog.type === 'add' || dialogDevice) && (
        <DeviceDialog dialog={dialog} device={dialogDevice} session={dialogDevice?.session} onClose={() => setDialog(null)} />
      )}
    </section>
  );
}





