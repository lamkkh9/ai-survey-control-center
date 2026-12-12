import React, { useState } from 'react';
import { Activity, ScanLine, Smartphone } from 'lucide-react';
import {
  activeSessionFor, changeDemoRun, deviceStatus, sessionStatusLabels, submitDemoAnswer, useMockStore,
} from '../data/mockStore';
import { routeProviders, simulateProvider } from '../data/aiProviders';
import { inspectorHref } from '../data/simulator';
import { buttonClass, fieldClass, primaryClass } from './ManagerControls';

const panel = 'min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4';
const labels = { ...sessionStatusLabels, offline: 'Ngoại tuyến', idle: 'Sẵn sàng' };
const panels = ['UI Tree', 'Question Parser', 'AI Analysis', 'Profile Memory', 'Session Memory', 'Action Executor', 'Validation Result'];
const logTabs = ['Realtime Logs', 'Error Logs', 'Debug Information'];

function InspectorPhone({ survey, device, session, question, count, selected, onSelect, onAdvance, validation, zoom, overlays }) {
  const index = session?.questions ?? 0;
  const running = session?.status === 'running';
  return (
    <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3">
      <div className="mx-auto min-w-0 rounded-[1.75rem] border-4 border-slate-700 bg-slate-900 p-3 shadow-lg"
        style={{ width: zoom ? 280 * zoom : 'min(100%, 280px)' }}>
        <div className="mx-auto mb-3 h-1 w-12 rounded bg-slate-600" aria-hidden="true" />
        <div className="flex justify-between gap-2 text-xs text-slate-300"><span>{device.os}</span><span>Pin {device.battery}%</span></div>
        <div className="mt-3 min-h-[300px] rounded-2xl bg-slate-100 p-3 text-slate-900">
          <p className="text-xs font-semibold text-cyan-800">Survey Simulator</p>
          <p className="mt-1 text-sm font-semibold">{survey?.title ?? 'Kiểm thử khảo sát'}</p>
          {question ? (
            <>
              <p className="mt-4 text-xs text-slate-600">Câu {index + 1}/{count}</p>
              <fieldset disabled={!running} className={`mt-2 min-w-0 rounded p-1 ${overlays.ui ? 'outline outline-2 outline-cyan-600' : ''}`}>
                <legend className={`rounded px-1 text-sm font-bold ${overlays.highlight ? 'bg-yellow-200' : ''} ${overlays.ocr ? 'outline outline-2 outline-dashed outline-fuchsia-600' : ''}`}>{question.prompt}</legend>
                <div className="space-y-2 py-2">
                  {question.options.map((option) => (
                    <label key={option} className="flex items-start gap-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm">
                      <input type="radio" name="answer" value={option} checked={selected === option} onChange={() => onSelect(option)} className="mt-1 shrink-0 accent-cyan-700" />
                      {option}
                    </label>
                  ))}
                </div>
              </fieldset>
              {!running && <p className="text-xs font-medium text-amber-800">Phiên đang tạm dừng.</p>}
              {validation && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{validation}</p>}
              <button type="button" disabled={!running} onClick={onAdvance}
                className="mt-3 w-full rounded-lg bg-cyan-800 px-2 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {index === count - 1 ? 'Hoàn thành' : 'Câu tiếp theo'}
              </button>
            </>
          ) : (
            <p className="mt-5 rounded-lg border border-slate-300 bg-white p-3 text-sm">
              {session ? 'Phiên ' + labels[session.status].toLowerCase() + '.' : 'Chọn Start Test để mở câu hỏi đầu tiên.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DeviceInspector({ device, store }) {
  const { sessions, surveys, profiles, logs, settings, questions, aiProviders } = store;
  const active = activeSessionFor(sessions, device.id);
  const session = active ?? [...sessions].reverse().find(({ deviceId }) => deviceId === device.id);
  const [surveyId, setSurveyId] = useState(settings.defaultSurveyId);
  const [zoom, setZoom] = useState(null);
  const [overlays, setOverlays] = useState({ ui: false, ocr: false, highlight: false });
  const [tab, setTab] = useState(panels[0]);
  const [logTab, setLogTab] = useState(logTabs[0]);
  const [answer, setAnswer] = useState(null);
  const [validation, setValidation] = useState(null);
  const question = active ? questions[active.questions] : undefined;
  const currentKey = active?.id + ':' + question?.id;
  const selected = answer?.key === currentKey ? answer.value : '';
  const error = validation?.key === currentKey ? validation.message : '';
  const survey = surveys.find(({ id }) => id === (session?.surveyId ?? surveyId));
  const provider = routeProviders(aiProviders)[0];
  const preview = provider && question ? simulateProvider(provider, question) : null;
  const lastAnswer = session?.answers?.at(-1);
  const sessionLogs = logs.filter(({ deviceId, sessionId }) => deviceId === device.id && sessionId === session?.id);

  function advance() {
    if (!selected) {
      setValidation({ key: currentKey, message: 'Chọn một câu trả lời trước khi tiếp tục.' });
      setTab('Validation Result');
      return;
    }
    if (submitDemoAnswer(device.id, active.id, question.id, selected)) {
      setAnswer(null);
      setValidation(null);
      setTab('Validation Result');
    }
  }

  const diagnostics = {
    'UI Tree': question ? ['Android Survey Screen', '└─ RadioGroup · ' + question.id, ...question.options.map((option) => '   ├─ RadioButton · ' + option)] : ['Survey Screen · Không có câu hỏi đang mở'],
    'Question Parser': question ? [question.prompt, 'Loại: chọn một · ' + question.options.length + ' lựa chọn'] : ['Chưa có câu hỏi để phân tích.'],
    'AI Analysis': preview ? [provider.name, preview.success ? 'Gợi ý mẫu: ' + preview.output : 'Hết thời gian mô phỏng'] : ['Chưa có phân tích cho màn hình này.'],
    'Profile Memory': profiles.map(({ name, confirmed }) => name + ' · ' + (confirmed ? 'Đã xác nhận' : 'Chờ xác nhận')),
    'Session Memory': session ? [session.id, 'Đã phân tích ' + session.questions + ' câu', ...(session.answers ?? []).map(({ questionId, answer: value }) => questionId + ': ' + value)] : ['Chưa có phiên.'],
    'Action Executor': lastAnswer ? ['Đã ghi ' + lastAnswer.questionId + ': ' + lastAnswer.answer] : ['Chưa ghi thao tác.'],
    'Validation Result': [error || (lastAnswer ? lastAnswer.questionId + ' hợp lệ · Đã lưu câu trả lời' : 'Đang chờ câu trả lời.')],
  };

  return (
    <>
      <section className={panel + ' space-y-3'} aria-label="Màn hình Android mô phỏng">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Smartphone size={16} className="text-cyan-400" /> Android mô phỏng</h2>
        {!active && (
          <label className="grid gap-1 text-xs text-slate-400">Khảo sát kiểm thử
            <select className={fieldClass} value={surveyId} onChange={(event) => setSurveyId(event.target.value)}>
              {surveys.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
            </select>
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          {active ? (
            <>
              {active.status === 'running'
                ? <button className={buttonClass} onClick={() => changeDemoRun(device.id, 'pause', undefined, active.id)}>Pause</button>
                : <button className={primaryClass} onClick={() => changeDemoRun(device.id, 'resume', undefined, active.id)}>Resume</button>}
              <button className={buttonClass} onClick={() => changeDemoRun(device.id, 'stop', undefined, active.id)}>Stop</button>
            </>
          ) : <button className={primaryClass} disabled={!device.connected || !surveyId} onClick={() => changeDemoRun(device.id, 'start', surveyId)}>Start Test</button>}
          <button className={buttonClass} aria-pressed={zoom === null} onClick={() => setZoom(null)}>Fit Screen</button>
          <button className={buttonClass} aria-label="Thu nhỏ" disabled={zoom === 0.75} onClick={() => setZoom(Math.max(0.75, (zoom ?? 1) - 0.25))}>−</button>
          <button className={buttonClass} aria-label="Phóng to" disabled={zoom === 1.5} onClick={() => setZoom(Math.min(1.5, (zoom ?? 1) + 0.25))}>+</button>
          <span className="self-center text-xs text-slate-400">{zoom ? zoom * 100 + '%' : 'Vừa khung'}</span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-2">
          {[['ui', 'UI Bounding Boxes'], ['ocr', 'OCR Bounding Boxes'], ['highlight', 'Question Highlight']].map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5 text-xs text-slate-300">
              <input type="checkbox" checked={overlays[key]} onChange={(event) => setOverlays({ ...overlays, [key]: event.target.checked })} className="accent-cyan-600" />{label}
            </label>
          ))}
        </div>
        <InspectorPhone survey={survey} device={device} session={session} question={question} count={session?.questionCount ?? questions.length} selected={selected}
          onSelect={(value) => { setAnswer({ key: currentKey, value }); setValidation(null); }} onAdvance={advance}
          validation={error} zoom={zoom} overlays={overlays} />
      </section>

      <section className={panel + ' space-y-3'} aria-label="Chẩn đoán mô phỏng">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><ScanLine size={16} className="text-cyan-400" /> Chẩn đoán mô phỏng</h2>
        <div className="flex flex-wrap gap-2">
          {panels.map((name) => <button key={name} aria-pressed={tab === name} className={tab === name ? primaryClass : buttonClass} onClick={() => setTab(name)}>{name}</button>)}
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-3" aria-live="polite">
          <h3 className="mb-2 text-sm font-semibold">{tab}</h3>
          <ul className="space-y-2 break-words text-xs text-slate-300">
            {diagnostics[tab].map((line, index) => <li key={index}>{line}</li>)}
          </ul>
        </div>
      </section>

      <section className={panel + ' space-y-3 xl:col-span-3'} aria-label="Nhật ký Live Inspector">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Activity size={16} className="text-cyan-400" /> Nhật ký phiên</h2>
        <div className="flex flex-wrap gap-2">
          {logTabs.map((name) => <button key={name} aria-pressed={logTab === name} className={logTab === name ? primaryClass : buttonClass} onClick={() => setLogTab(name)}>{name}</button>)}
        </div>
        <ul className="max-h-48 space-y-2 overflow-auto break-words rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-300" aria-live="polite">
          {logTab === 'Realtime Logs' && (sessionLogs.length
            ? sessionLogs.map(({ id, message }) => <li key={id}>{message}</li>)
            : <li>Chưa có sự kiện cho phiên này.</li>)}
          {logTab === 'Error Logs' && <li>{error || (session?.errors ? session.errors + ' lỗi trong phiên mẫu.' : 'Chưa ghi nhận lỗi.')}</li>}
          {logTab === 'Debug Information' && (
            <><li>Thiết bị: {device.id}</li><li>Phiên: {session?.id ?? '—'}</li><li>Trạng thái: {labels[deviceStatus(device, active)]}</li><li>Câu hỏi: {question?.id ?? '—'}</li></>
          )}
        </ul>
      </section>
    </>
  );
}

export default function LiveInspector({ route }) {
  const store = useMockStore();
  const { devices, sessions } = store;
  const [defaultId] = useState(() => devices.find(({ id }) => activeSessionFor(sessions, id))?.id ?? devices[0]?.id);
  const device = devices.find(({ id }) => id === (route.deviceId ?? defaultId)) ?? devices[0];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className={panel + ' space-y-3'} aria-label="Danh sách thiết bị mô phỏng">
        <h2 className="text-sm font-semibold">Thiết bị mô phỏng</h2>
        {devices.length ? (
          <ul className="space-y-2">
            {devices.map((item) => (
              <li key={item.id}>
                <a href={inspectorHref(item.id)} aria-current={item.id === device?.id ? 'true' : undefined}
                  className={`block break-words rounded-lg border px-3 py-2 text-sm ${item.id === device?.id ? 'border-cyan-700 bg-cyan-950 text-cyan-200' : 'border-slate-800 bg-slate-950 text-slate-200 hover:border-slate-600'}`}>
                  {item.name}
                  <span className="mt-1 block text-xs text-slate-400">{item.id} · {labels[deviceStatus(item, activeSessionFor(sessions, item.id))]}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-400">Chưa có thiết bị demo. <a className="text-cyan-300 underline" href="#/devices">Quản lý thiết bị</a></p>}
      </section>
      {device && <DeviceInspector key={device.id} device={device} store={store} />}
    </div>
  );
}



