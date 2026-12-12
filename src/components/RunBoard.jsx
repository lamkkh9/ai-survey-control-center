import React, { useState } from 'react';
import { mockService, sessionStatusLabels, useMockStore } from '../data/mockStore';
import { inspectorHref } from '../data/simulator';
import { buttonClass, cellClass, fieldClass, ManagerField, ManagerTable, normalizeSearch } from './ManagerControls';

const statuses = ['running', 'paused', 'review', 'completed', 'failed', 'stopped'];
const statusColors = {
  running: 'text-cyan-300', paused: 'text-yellow-300', review: 'text-purple-300',
  completed: 'text-green-300', failed: 'text-red-300', stopped: 'text-slate-400',
};

export default function RunBoard({ route }) {
  const { tasks, sessions, surveys, devices } = useMockStore();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const taskPage = route.id === 'queue';
  const tasksBySession = new Map(tasks.map((task) => [task.sessionId, task]));
  const surveysById = new Map(surveys.map((survey) => [survey.id, survey]));
  const devicesById = new Map(devices.map((device) => [device.id, device]));
  const search = normalizeSearch(query);
  const rows = [...sessions].reverse().map((session) => ({
    session, task: tasksBySession.get(session.id), survey: surveysById.get(session.surveyId), device: devicesById.get(session.deviceId),
  })).filter(({ session, task, survey, device }) =>
    (!taskPage || task) && (!status || session.status === status) &&
    normalizeSearch([session.id, task?.id, survey?.title, session.deviceId, device?.name].join(' ')).includes(search));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-2">
        <ManagerField label={taskPage ? 'Tìm tác vụ' : 'Tìm phiên'}>
          <input type="search" className={fieldClass} value={query} onChange={(event) => setQuery(event.target.value)} />
        </ManagerField>
        <ManagerField label="Trạng thái">
          <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {statuses.map((id) => <option key={id} value={id}>{sessionStatusLabels[id]}</option>)}
          </select>
        </ManagerField>
      </div>
      <ManagerTable title={taskPage ? 'Hàng đợi kiểm thử mô phỏng' : 'Phiên khảo sát mô phỏng'}
        columns={[taskPage ? 'Tác vụ / Phiên' : 'Phiên', 'Khảo sát', 'Thiết bị', 'Trạng thái', 'Tiến độ', 'Thao tác']}
        count={rows.length}>
        {rows.map(({ session, task, survey, device }) => {
          const active = session.status === 'running' || session.status === 'paused';
          const update = (action) => mockService.changeDemoRun(session.deviceId, action, undefined, session.id);
          return (
            <tr key={session.id} data-session-id={session.id} className="hover:bg-slate-800/30">
              <th scope="row" className={cellClass + ' min-w-44 font-medium'}>
                {taskPage && <span className="block text-cyan-300">{task.id}</span>}
                <span className={taskPage ? 'text-xs text-slate-400' : 'text-cyan-300'}>{session.id}</span>
              </th>
              <td className={cellClass + ' min-w-28'}>{survey?.title ?? session.surveyId}</td>
              <td className={cellClass + ' min-w-28'}>{device?.name ?? session.deviceId}</td>
              <td className={cellClass + ' min-w-24 ' + statusColors[session.status]}>{sessionStatusLabels[session.status]}</td>
              <td className={cellClass + ' whitespace-nowrap'}>{session.questions}/{session.questionCount} câu</td>
              <td className={cellClass}>
                {active && <div className="flex flex-wrap gap-2">
                  <a className={buttonClass} href={inspectorHref(session.deviceId)}>Live Inspector</a>
                  {session.status === 'running'
                    ? <button className={buttonClass} onClick={() => update('pause')}>Pause</button>
                    : <button className={buttonClass} onClick={() => update('resume')}>Resume</button>}
                  <button className={buttonClass} onClick={() => update('stop')}>Stop</button>
                </div>}
              </td>
            </tr>
          );
        })}
      </ManagerTable>
    </div>
  );
}

