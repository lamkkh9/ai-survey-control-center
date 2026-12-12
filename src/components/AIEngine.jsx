import React, { useState } from 'react';
import { aiProviderFields, routeProviders } from '../data/aiProviders';
import { runDemoProvider, saveDemoProvider, useMockStore } from '../data/mockStore';
import { buttonClass, cellClass, fieldClass, ManagerField, ManagerTable, primaryClass } from './ManagerControls';

const panel = 'min-w-0 space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-4 md:p-5';
const number = new Intl.NumberFormat('vi-VN');

function ProviderForm({ provider }) {
  const [notice, setNotice] = useState(null);
  function save(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      saveDemoProvider(provider.id, { ...Object.fromEntries(data), enabled: data.has('enabled') });
      setNotice({ text: 'Đã lưu cấu hình mô phỏng.' });
    } catch (error) {
      setNotice({ error: error.message });
    }
  }
  return (
    <form className={panel} onSubmit={save} onChange={() => setNotice(null)}>
      <h2 className="text-sm font-semibold">Cấu hình {provider.name}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <ManagerField label="Model">
          <input name="model" maxLength={80} required className={fieldClass} defaultValue={provider.model} />
        </ManagerField>
        {aiProviderFields.map(([key, label, min, max, step, unit]) => (
          <ManagerField key={key} label={unit ? label + ' (' + unit + ')' : label}>
            <input type="number" name={key} min={min} max={max} step={step} required className={fieldClass} defaultValue={provider[key]} />
          </ManagerField>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-300">
        <input name="enabled" type="checkbox" defaultChecked={provider.enabled} className="accent-cyan-500" /> Bật trong mô phỏng
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className={primaryClass}>Lưu cấu hình</button>
        {notice?.text && <p role="status" className="text-sm text-green-300">{notice.text}</p>}
        {notice?.error && <p role="alert" className="text-sm text-red-300">{notice.error}</p>}
      </div>
    </form>
  );
}

export default function AIEngine() {
  const { aiProviders, aiRuns } = useMockStore();
  const [selectedId, setSelectedId] = useState(aiProviders[0].id);
  const [error, setError] = useState('');
  const [usage, setUsage] = useState('test');
  const selected = aiProviders.find(({ id }) => id === selectedId);
  const routed = routeProviders(aiProviders);
  const recent = aiRuns.find(({ sessionId }) => !sessionId);
  const metrics = aiProviders.map((provider) => {
    const runs = aiRuns.filter(({ providerId, sessionId }) => providerId === provider.id && (usage === 'all' || (usage === 'session') === Boolean(sessionId)));
    return { ...provider, tests: runs.length, tokens: runs.reduce((sum, run) => sum + run.tokens, 0), recent: runs[0] };
  });
  function run(id) {
    setError('');
    try {
      runDemoProvider(id);
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <div className="space-y-4">
      <section className={panel} aria-label="Nhà cung cấp mô phỏng">
        <h2 className="text-sm font-semibold">Nhà cung cấp mô phỏng</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {aiProviders.map((provider) => (
            <button key={provider.id} type="button" aria-pressed={provider.id === selectedId}
              onClick={() => { setSelectedId(provider.id); setError(''); }}
              className={`min-w-0 space-y-1 rounded-lg border p-3 text-left ${provider.id === selectedId ? 'border-cyan-700 bg-cyan-950/60' : 'border-slate-800 bg-slate-950 hover:border-slate-600'}`}>
              <span className="block text-sm font-semibold">{provider.name}</span>
              <span className="block break-words text-xs text-slate-400">{provider.model}</span>
              <span className="block text-xs text-cyan-300">{provider.enabled ? 'Ưu tiên ' + provider.priority : 'Đã tắt'}</span>
            </button>
          ))}
        </div>
      </section>
      <ProviderForm key={selected.id} provider={selected} />
      <section className={panel} aria-label="Chạy thử AI mô phỏng">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Chạy thử với câu hỏi mẫu</h2>
            <p className="mt-1 text-xs text-slate-400">Định tuyến mô phỏng: {routed[0]?.name ?? 'Chưa bật nhà cung cấp'}. Số ưu tiên nhỏ hơn được chọn trước.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={buttonClass} disabled={!selected.enabled} onClick={() => run(selected.id)}>Thử {selected.name}</button>
            <button className={primaryClass} disabled={!routed.length} onClick={() => run()}>Thử định tuyến</button>
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        {recent && (
          <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-3 text-sm" role="status">
            <p className="break-words text-cyan-300">{recent.providerName} · {recent.model}</p>
            <p>{recent.question}</p>
            <p className={recent.success ? 'text-green-300' : 'text-red-300'}>
              {recent.success ? 'Gợi ý mẫu: ' + recent.output : 'Hết thời gian mô phỏng'}
            </p>
            <p className="text-xs text-slate-400">{recent.attempts} lần thử · {number.format(recent.responseTime)} ms · {number.format(recent.tokens)} token</p>
          </div>
        )}
      </section>
      <div className="max-w-xs">
        <ManagerField label="Phạm vi mức sử dụng">
          <select className={fieldClass} value={usage} onChange={(event) => setUsage(event.target.value)}>
            <option value="test">Lượt chạy thử</option><option value="session">Phiên từ Live Inspector</option><option value="all">Tất cả lượt ghi nhận mới</option>
          </select>
        </ManagerField>
      </div>
      <ManagerTable title="Mức sử dụng provider" columns={['Nhà cung cấp', 'Lượt thử', 'Token Usage', 'Response Time gần nhất']} count={metrics.length}>
        {metrics.map(({ id, name, tests, tokens, recent: lastRun }) => (
          <tr key={id} className="hover:bg-slate-800/30">
            <th scope="row" className={cellClass}>{name}</th>
            <td className={cellClass}>{number.format(tests)}</td>
            <td className={cellClass}>{number.format(tokens)}</td>
            <td className={cellClass}>{lastRun ? number.format(lastRun.responseTime) + ' ms' : '—'}</td>
          </tr>
        ))}
      </ManagerTable>
    </div>
  );
}
