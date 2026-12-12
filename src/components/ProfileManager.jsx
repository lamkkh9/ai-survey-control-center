import React, { useRef, useState } from 'react';
import { Download, PlusCircle, Upload } from 'lucide-react';
import { importDemoProfiles, saveDemoProfile, useMockStore } from '../data/mockStore';
import { exportProfileFile, profileAge, profileFields } from '../data/profiles';
import {
  buttonClass, cellClass, fieldClass, ManagerDialog, ManagerField, ManagerTable,
  normalizeSearch, primaryClass, viDate,
} from './ManagerControls';

const profilesDate = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

function ProfileDialog({ mode, profile, date, onClose }) {
  const [error, setError] = useState('');
  return (
    <ManagerDialog title={{ add: 'Thêm hồ sơ demo', edit: 'Sửa hồ sơ demo', view: 'Chi tiết hồ sơ demo' }[mode]} onClose={onClose}>
      {(close) => mode === 'view' ? (
        <>
          <p className="mb-4 break-all text-xs text-cyan-300">{profile.id}</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[...profileFields.map(([key, label]) => [label, key === 'birthDate' && profile[key] ? viDate.format(new Date(profile[key])) : profile[key]]),
              ['Tuổi', profileAge(profile.birthDate, date)], ['Xác nhận', profile.confirmed ? 'Đã xác nhận' : 'Chờ xác nhận']].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded bg-slate-950 p-2">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="mt-1 break-words">{value || '—'}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mb-2 mt-5 text-sm font-semibold">Lịch sử cập nhật</h3>
          <ul className="space-y-2 text-sm text-slate-300">
            {profile.history.map(({ at, action }, index) => (
              <li key={at + index}>{action} · <time dateTime={at}>{profilesDate.format(new Date(at))}</time></li>
            ))}
          </ul>
          <div className="mt-4 flex justify-end"><button className={buttonClass} onClick={close}>Đóng</button></div>
        </>
      ) : (
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          try {
            saveDemoProfile(profile?.id, { ...Object.fromEntries(values), confirmed: values.has('confirmed') });
            close();
          } catch (failure) {
            setError(failure.message);
          }
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {profileFields.map(([key, label, type = 'text', required]) => (
              <ManagerField key={key} label={label}>
                <input name={key} type={type} required={required} maxLength={160}
                  min={type === 'date' ? '1900-01-01' : undefined} max={type === 'date' ? date : undefined}
                  defaultValue={profile?.[key] ?? ''} className={fieldClass} />
              </ManagerField>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirmed" defaultChecked={profile?.confirmed} /> Đã xác nhận thông tin
          </label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={buttonClass} onClick={close}>Hủy</button>
            <button className={primaryClass}>Lưu</button>
          </div>
        </form>
      )}
    </ManagerDialog>
  );
}

export default function ProfileManager() {
  const { profiles, snapshotDate } = useMockStore();
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [importing, setImporting] = useState(false);
  const picker = useRef(null);
  const regions = [...new Set(profiles.map((profile) => profile.region))].sort((a, b) => a.localeCompare(b, 'vi'));
  const normalized = normalizeSearch(query);
  const visible = profiles.filter((profile) =>
    (!region || profile.region === region) &&
    (!confirmation || String(profile.confirmed) === confirmation) &&
    normalizeSearch([profile.id, profile.name, profile.region, profile.occupation].join(' ')).includes(normalized));
  const selected = profiles.find(({ id }) => id === dialog?.id);

  async function readImport(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    setImporting(true);
    setNotice(null);
    try {
      if (file.size > 1024 * 1024) throw new Error('Tệp JSON tối đa 1 MB.');
      const count = importDemoProfiles(await file.text());
      setNotice({ ok: true, text: 'Đã nhập ' + count + ' hồ sơ demo.' });
    } catch (failure) {
      const message = failure instanceof SyntaxError ? 'Tệp JSON không hợp lệ.' : failure.message;
      setNotice({ ok: false, text: message });
    } finally {
      setImporting(false);
    }
  }

  function exportProfiles() {
    const file = new Blob([exportProfileFile(profiles)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ho-so-demo.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400">Hồ sơ mô phỏng</p>
        <div className="flex flex-wrap gap-2">
          <input ref={picker} type="file" accept=".json,application/json" onChange={readImport} hidden />
          <button className={buttonClass} disabled={importing} onClick={() => picker.current.click()}><Upload size={15} /> Nhập JSON</button>
          <button className={buttonClass} onClick={exportProfiles}><Download size={15} /> Xuất tất cả</button>
          <button className={primaryClass} onClick={() => setDialog({ mode: 'add' })}><PlusCircle size={15} /> Thêm hồ sơ demo</button>
        </div>
      </div>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={notice.ok ? 'text-sm text-green-300' : 'text-sm text-red-300'}>{notice.text}</p>}
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-3">
        <ManagerField label="Tìm hồ sơ"><input className={fieldClass} type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></ManagerField>
        <ManagerField label="Khu vực">
          <select className={fieldClass} value={region} onChange={(event) => setRegion(event.target.value)}>
            <option value="">Tất cả khu vực</option>{regions.map((value) => <option key={value}>{value}</option>)}
          </select>
        </ManagerField>
        <ManagerField label="Xác nhận">
          <select className={fieldClass} value={confirmation} onChange={(event) => setConfirmation(event.target.value)}>
            <option value="">Tất cả trạng thái</option><option value="true">Đã xác nhận</option><option value="false">Chờ xác nhận</option>
          </select>
        </ManagerField>
      </div>
      <ManagerTable title="Danh sách hồ sơ" columns={['Hồ sơ', 'Tuổi', 'Khu vực', 'Nghề nghiệp', 'Xác nhận', 'Thao tác']} count={visible.length}>
        {visible.map((profile) => (
          <tr key={profile.id} className="hover:bg-slate-800/30">
            <th scope="row" className={cellClass + ' min-w-40 font-medium'}>
              <button className="text-left text-cyan-300 hover:underline" onClick={() => setDialog({ mode: 'view', id: profile.id })}>{profile.name}</button>
            </th>
            <td className={cellClass}>{profileAge(profile.birthDate, snapshotDate)}</td>
            <td className={cellClass}>{profile.region}</td>
            <td className={cellClass}>{profile.occupation || '—'}</td>
            <td className={cellClass + (profile.confirmed ? ' text-green-300' : ' text-yellow-300')}>{profile.confirmed ? 'Đã xác nhận' : 'Chờ xác nhận'}</td>
            <td className={cellClass}><button aria-label={'Sửa ' + profile.name} className={buttonClass} onClick={() => setDialog({ mode: 'edit', id: profile.id })}>Sửa</button></td>
          </tr>
        ))}
      </ManagerTable>
      {dialog && <ProfileDialog mode={dialog.mode} profile={selected} date={snapshotDate} onClose={() => setDialog(null)} />}
    </div>
  );
}
