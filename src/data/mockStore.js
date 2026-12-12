import { useSyncExternalStore } from 'react';
import { initialAIProviders, routeProviders, simulateProvider, validateProvider } from './aiProviders';
import { initialDemoSettings, logLevels } from './system';
import { selectMemory } from './memory';
import { initialScenario } from './scenarios';
import { demoQuestions } from './simulator';
import { parseProfileFile, validateProfile } from './profiles';

export const sessionStatusLabels = {
  running: 'Đang chạy',
  completed: 'Hoàn thành',
  review: 'Cần xác nhận',
  failed: 'Có lỗi',
  paused: 'Tạm dừng',
  stopped: 'Đã dừng',
};

const initialSnapshot = {
  scenario: initialScenario,
  questions: demoQuestions,
  platforms: [
    { id: 'simulator', name: 'Survey Simulator', environment: 'Cục bộ' },
    { id: 'sandbox', name: 'Survey Sandbox', environment: 'Cục bộ' },
  ],
  settings: initialDemoSettings,
  aiProviders: initialAIProviders,
  aiRuns: [],
  memoryChecks: {},
  devices: [
    { id: 'DEMO-01', name: 'Máy kiểm thử 01', model: 'Pixel 7', os: 'Android 14', battery: 86, connected: true },
    { id: 'DEMO-02', name: 'Máy kiểm thử 02', model: 'Pixel 6', os: 'Android 13', battery: 42, connected: false },
    { id: 'DEMO-03', name: 'Máy kiểm thử 03', model: 'Galaxy A54', os: 'Android 14', battery: 73, connected: true },
    { id: 'DEMO-04', name: 'Máy kiểm thử 04', model: 'Pixel 8', os: 'Android 15', battery: 91, connected: true },
  ],
  profiles: [
    { id: 'PROFILE-DEMO-01', name: 'Hồ sơ mẫu An', birthDate: '1995-04-16', region: 'Hà Nội', occupation: 'Nhân viên văn phòng', income: '10–15 triệu đồng/tháng', family: 'Hộ 2 người', education: 'Đại học', device: 'Android', vehicle: 'Xe buýt', habits: 'Mua trực tuyến mỗi tháng', confirmedInfo: 'Khu vực và thiết bị', confirmed: true, history: [{ at: '2026-12-10T03:00:00Z', action: 'Tạo dữ liệu mẫu' }] },
    { id: 'PROFILE-DEMO-02', name: 'Hồ sơ mẫu Bình', birthDate: '2001-09-08', region: 'Đà Nẵng', occupation: 'Sinh viên', income: 'Dưới 5 triệu đồng/tháng', family: 'Hộ 3 người', education: 'Đang học đại học', device: 'Android', vehicle: 'Xe đạp', habits: 'Mua tại cửa hàng', confirmedInfo: '', confirmed: false, history: [{ at: '2026-12-11T03:00:00Z', action: 'Tạo dữ liệu mẫu' }] },
  ],
  surveys: [
    { id: 'SURVEY-DEMO-01', title: 'Trải nghiệm ứng dụng', platformId: 'simulator', provider: 'Nhóm kiểm thử UX', duration: 8, reward: '50 điểm demo', status: 'Sẵn sàng', updatedAt: '2026-12-10' },
    { id: 'SURVEY-DEMO-02', title: 'Thói quen mua sắm', platformId: 'sandbox', provider: 'Nhóm nghiên cứu demo', duration: 14, reward: '100 điểm demo', status: 'Đang thử nghiệm', updatedAt: '2026-12-12' },
    { id: 'SURVEY-DEMO-03', title: 'Phản hồi dịch vụ', platformId: 'simulator', provider: 'Nhóm kiểm thử UX', duration: 5, reward: 'Không có phần thưởng', status: 'Sẵn sàng', updatedAt: '2026-12-11' },
  ],
  sessions: [
    { id: 'SESSION-DEMO-01', surveyId: 'SURVEY-DEMO-01', deviceId: 'DEMO-01', date: '2026-12-06', status: 'completed', questions: 12, localCalls: 9, onlineCalls: 3, tokens: 1620, errors: 0 },
    { id: 'SESSION-DEMO-02', surveyId: 'SURVEY-DEMO-02', deviceId: 'DEMO-03', date: '2026-12-07', status: 'completed', questions: 8, localCalls: 6, onlineCalls: 2, tokens: 980, errors: 0 },
    { id: 'SESSION-DEMO-03', surveyId: 'SURVEY-DEMO-03', deviceId: 'DEMO-04', date: '2026-12-07', status: 'completed', questions: 10, localCalls: 7, onlineCalls: 3, tokens: 1400, errors: 0 },
    { id: 'SESSION-DEMO-04', surveyId: 'SURVEY-DEMO-02', deviceId: 'DEMO-03', date: '2026-12-09', status: 'failed', questions: 3, localCalls: 3, onlineCalls: 0, tokens: 350, errors: 2 },
    { id: 'SESSION-DEMO-05', surveyId: 'SURVEY-DEMO-01', deviceId: 'DEMO-04', date: '2026-12-10', status: 'completed', questions: 12, localCalls: 10, onlineCalls: 2, tokens: 1250, errors: 0 },
    { id: 'SESSION-DEMO-06', surveyId: 'SURVEY-DEMO-02', deviceId: 'DEMO-01', date: '2026-12-10', status: 'completed', questions: 8, localCalls: 6, onlineCalls: 2, tokens: 920, errors: 0 },
    { id: 'SESSION-DEMO-07', surveyId: 'SURVEY-DEMO-03', deviceId: 'DEMO-03', date: '2026-12-10', status: 'completed', questions: 10, localCalls: 8, onlineCalls: 2, tokens: 1080, errors: 0 },
    { id: 'SESSION-DEMO-08', surveyId: 'SURVEY-DEMO-01', deviceId: 'DEMO-01', date: '2026-12-11', status: 'review', questions: 12, localCalls: 9, onlineCalls: 3, tokens: 1570, errors: 0 },
    { id: 'SESSION-DEMO-09', surveyId: 'SURVEY-DEMO-02', deviceId: 'DEMO-03', date: '2026-12-12', status: 'running', questions: 4, localCalls: 3, onlineCalls: 1, tokens: 540, errors: 0 },
    { id: 'SESSION-DEMO-10', surveyId: 'SURVEY-DEMO-03', deviceId: 'DEMO-04', date: '2026-12-12', status: 'running', questions: 5, localCalls: 4, onlineCalls: 1, tokens: 610, errors: 0 },
  ],
  health: [
    { name: 'Kho dữ liệu mô phỏng', ready: true },
    { name: 'Survey Simulator', ready: true },
    { name: 'Mock AI Provider', ready: true },
  ],
  logs: [
    { id: 'LOG-DEMO-2', at: '2026-12-09T04:15:00Z', level: 'error', source: 'session', sessionId: 'SESSION-DEMO-04', deviceId: 'DEMO-03', message: 'Phiên mẫu ghi nhận 2 lỗi mô phỏng.' },
    { id: 'LOG-DEMO-1', at: '2026-12-06T03:00:00Z', level: 'info', source: 'session', sessionId: 'SESSION-DEMO-01', deviceId: 'DEMO-01', message: 'SESSION-DEMO-01 đã hoàn thành' },
  ],
  snapshotDate: '2026-12-12',
};

let snapshot = {
  ...initialSnapshot,
  sessions: initialSnapshot.sessions.map((session) => ({
    ...session, questionCount: session.status === 'completed' ? session.questions : initialSnapshot.questions.length,
  })),
  tasks: initialSnapshot.sessions.map((session, index) => ({
    id: 'TASK-DEMO-' + String(index + 1).padStart(2, '0'), sessionId: session.id,
  })),
};

export function selectDashboard({ devices, surveys, sessions, health, snapshotDate }) {
  const totals = { running: 0, completed: 0, review: 0, failed: 0, paused: 0, stopped: 0, questions: 0, localCalls: 0, onlineCalls: 0, tokens: 0, errors: 0 };
  const lastDay = Date.parse(snapshotDate);
  const daily = Array.from({ length: 7 }, (_, index) => ({
    date: new Date(lastDay - (6 - index) * 86_400_000).toISOString().slice(0, 10),
    total: 0,
  }));
  const daysByDate = new Map(daily.map((day) => [day.date, day]));
  for (const session of sessions) {
    totals[session.status]++;
    for (const field of ['questions', 'localCalls', 'onlineCalls', 'tokens', 'errors']) {
      totals[field] += session[field];
    }
    const day = daysByDate.get(session.date);
    if (day) day.total++;
  }
  const surveysById = new Map(surveys.map(({ id, title }) => [id, title]));
  const recent = [...sessions]
    .reverse().sort((first, second) => second.date.localeCompare(first.date))
    .slice(0, 5)
    .map((session) => ({ ...session, title: surveysById.get(session.surveyId) ?? session.surveyId }));
  return {
    ...totals,
    totalDevices: devices.length,
    connected: devices.filter(({ connected }) => connected).length,
    completion: sessions.length ? Math.round(totals.completed * 100 / sessions.length) : 0,
    health,
    daily,
    recent,
  };
}


const listeners = new Set();
const getSnapshot = () => snapshot;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMockStore() {
  return useSyncExternalStore(mockService.subscribe, mockService.getSnapshot);
}

function publish(next) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export function activeSessionFor(sessions, deviceId) {
  return sessions.find((session) =>
    session.deviceId === deviceId && ['running', 'paused'].includes(session.status));
}

export function deviceStatus(device, session) {
  return session?.status ?? (device.connected ? 'idle' : 'offline');
}

export function saveDemoDevice(id, fields) {
  if (id && !snapshot.devices.some((device) => device.id === id)) return;
  const devices = id
    ? snapshot.devices.map((device) => device.id === id ? { ...device, ...fields } : device)
    : [...snapshot.devices, { ...fields, id: 'DEMO-' + crypto.randomUUID().slice(0, 8).toUpperCase() }];
  publish({ ...snapshot, devices });
}

export function removeDemoDevice(id) {
  if (activeSessionFor(snapshot.sessions, id)) return;
  publish({ ...snapshot, devices: snapshot.devices.filter((device) => device.id !== id) });
}

export function changeDemoRun(deviceId, action, surveyId, expectedSessionId) {
  const device = snapshot.devices.find(({ id }) => id === deviceId);
  if (!device) return;
  const active = activeSessionFor(snapshot.sessions, deviceId);
  if (action === 'start') {
    if (!device.connected || active || !snapshot.surveys.some(({ id }) => id === surveyId)) return;
    const session = {
      id: 'SESSION-DEMO-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
      deviceId, surveyId, date: snapshot.snapshotDate, status: 'running', questions: 0, questionCount: snapshot.questions.length,
      localCalls: 0, onlineCalls: 0, tokens: 0, errors: 0, answers: [],
    };
    const task = { id: 'TASK-DEMO-' + session.id.slice('SESSION-DEMO-'.length), sessionId: session.id };
    publishSessionChange([...snapshot.sessions, session], session, '', {
      tasks: [...snapshot.tasks, task],
    });
    return;
  }

  if (!active || (expectedSessionId && active.id !== expectedSessionId)) return;
  const status = {
    running: { pause: 'paused', stop: 'stopped' },
    paused: { resume: 'running', stop: 'stopped' },
  }[active?.status]?.[action];
  if (!status) return;
  const updated = { ...active, status };
  const sessions = snapshot.sessions.map((session) => session.id === active.id ? updated : session);
  publishSessionChange(sessions, updated);
}


function publishSessionChange(sessions, session, detail = '', changes = {}, level) {
  publishWithLog({ ...changes, sessions }, {
    level: level ?? (session.status === 'stopped' ? 'warning' : 'info'), source: 'session',
    sessionId: session.id, deviceId: session.deviceId,
    taskId: (changes.tasks ?? snapshot.tasks).find(({ sessionId }) => sessionId === session.id)?.id,
    message: session.id + ' · ' + session.deviceId + ' · ' + (detail || sessionStatusLabels[session.status]),
  });
}



function profileRecord(fields, existing, action) {
  return {
    ...fields,
    id: existing?.id ?? 'PROFILE-DEMO-' + crypto.randomUUID().toUpperCase(),
    history: [{ at: new Date().toISOString(), action }, ...(existing?.history ?? [])],
  };
}

export function saveDemoProfile(id, input) {
  const fields = validateProfile(input, snapshot.snapshotDate);
  const existing = id ? snapshot.profiles.find((profile) => profile.id === id) : undefined;
  if (id && !existing) throw new Error('Không tìm thấy hồ sơ demo.');
  if (!existing && snapshot.profiles.length >= 200) throw new Error('Kho demo hỗ trợ tối đa 200 hồ sơ.');
  const record = profileRecord(fields, existing, existing ? 'Chỉnh sửa' : 'Tạo mới');
  const profiles = existing
    ? snapshot.profiles.map((profile) => profile.id === id ? record : profile)
    : [...snapshot.profiles, record];
  publish({ ...snapshot, profiles });
}

export function importDemoProfiles(text) {
  const fields = parseProfileFile(text, snapshot.snapshotDate);
  if (snapshot.profiles.length + fields.length > 200) throw new Error('Kho demo hỗ trợ tối đa 200 hồ sơ.');
  const profiles = fields.map((profile) => profileRecord(profile, undefined, 'Nhập từ JSON'));
  publish({ ...snapshot, profiles: [...snapshot.profiles, ...profiles] });
  return profiles.length;
}




export function submitDemoAnswer(deviceId, sessionId, questionId, answer) {
  const session = activeSessionFor(snapshot.sessions, deviceId);
  if (!session || session.id !== sessionId || session.status !== 'running') return false;
  const question = snapshot.questions[session.questions];
  if (!question || question.id !== questionId || !question.options.includes(answer)) return false;
  const questions = session.questions + 1;
  const status = questions === session.questionCount ? 'completed' : 'running';
  const provider = routeProviders(snapshot.aiProviders)[0];
  const result = provider ? runRecord(provider, question, session.id) : null;
  const updated = {
    ...session, questions, status,
    answers: [...(session.answers ?? []), { questionId, answer }],
    localCalls: session.localCalls + Number(Boolean(provider && provider.channel !== 'online')),
    onlineCalls: session.onlineCalls + Number(provider?.channel === 'online'),
    tokens: session.tokens + (result?.tokens ?? 0),
    errors: session.errors + Number(result?.success === false),
  };
  const sessions = snapshot.sessions.map((item) => item.id === session.id ? updated : item);
  const detail = 'Đã ghi câu ' + questions + (status === 'completed' ? ' · Hoàn thành phiên' : ' · Chuyển câu tiếp theo');
  const aiDetail = result?.success === false ? ' · AI mô phỏng hết thời gian' : '';
  const changes = result ? { aiRuns: [result, ...snapshot.aiRuns] } : {};
  publishSessionChange(sessions, updated, detail + aiDetail, changes, aiDetail ? 'warning' : undefined);
  return true;
}



export function saveDemoScenario(scenario) {
  publish({ ...snapshot, scenario });
}

export function logDemoScenarioRun(name, result) {
  publishWithLog({}, {
    level: result === 'Hoàn thành' ? 'info' : 'warning', source: 'scenario',
    message: 'Dry Run · ' + name + ' · ' + result,
  });
}


export function saveDemoProvider(id, fields) {
  const settings = validateProvider(fields);
  const aiProviders = snapshot.aiProviders.map((provider) => provider.id === id ? { ...provider, ...settings } : provider);
  publish({ ...snapshot, aiProviders });
}

function runRecord(provider, question, sessionId) {
  return {
    id: crypto.randomUUID(), providerId: provider.id, providerName: provider.name,
    model: provider.model, questionId: question.id, question: question.prompt, sessionId, ...simulateProvider(provider, question),
  };
}

export function runDemoProvider(id) {
  const routed = routeProviders(snapshot.aiProviders);
  const provider = id ? routed.find((item) => item.id === id) : routed[0];
  if (!provider) throw new Error('Chọn nhà cung cấp đang bật để chạy thử.');
  const run = runRecord(provider, snapshot.questions[0]);
  publishWithLog({ aiRuns: [run, ...snapshot.aiRuns] }, {
    level: run.success ? 'info' : 'warning', source: 'ai',
    message: provider.name + ' · ' + (run.success ? 'Chạy thử thành công' : 'Hết thời gian mô phỏng') + ' · ' + run.attempts + ' lần thử',
  });
  return run;
}

export function checkDemoMemory(id) {
  const entry = selectMemory(snapshot).find((item) => item.id === id);
  if (!entry) return;
  publish({
    ...snapshot,
    memoryChecks: { ...snapshot.memoryChecks, [id]: { value: entry.value, at: new Date().toISOString() } },
  });
}


function publishWithLog(changes, entry) {
  const log = { id: 'LOG-DEMO-' + (snapshot.logs.length + 1), at: new Date().toISOString(), ...entry };
  publish({ ...snapshot, ...changes, logs: [log, ...snapshot.logs] });
}

export function saveDemoSettings(settings) {
  const { theme, defaultSurveyId, logLevel } = settings;
  if (!['dark', 'light'].includes(theme) || !snapshot.surveys.some(({ id }) => id === defaultSurveyId) ||
      (logLevel !== '' && !Object.hasOwn(logLevels, logLevel))) {
    throw new Error('Kiểm tra giao diện, khảo sát mặc định và mức nhật ký.');
  }
  publishWithLog({ settings: { theme, defaultSurveyId, logLevel } }, {
    level: 'info', source: 'settings', message: 'Đã lưu cài đặt mô phỏng.',
  });
}

export function toggleDemoTheme() {
  const theme = snapshot.settings.theme === 'dark' ? 'light' : 'dark';
  publish({ ...snapshot, settings: { ...snapshot.settings, theme } });
}

export const mockService = Object.freeze({
  getSnapshot, subscribe, changeDemoRun, submitDemoAnswer,
  saveDemoDevice, removeDemoDevice, saveDemoProfile, importDemoProfiles, saveDemoScenario,
  logDemoScenarioRun, saveDemoProvider, runDemoProvider, checkDemoMemory, saveDemoSettings, toggleDemoTheme,
});


