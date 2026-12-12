import React, { useEffect, useRef, useState } from 'react';
import { X, Wifi, Usb, Square } from 'lucide-react';
import { imagePoint } from '../utils/remote-input';
import { api, jsonBody } from '../utils/api';

export default function DeviceMonitor({ device, onClose }) {
  const base = '/api/v1/monitor/' + encodeURIComponent(device.device_id);
  const [status, setStatus] = useState(null);
  const [streamUrl, setStreamUrl] = useState('');
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [follow, setFollow] = useState(true);
  const [filter, setFilter] = useState('');
  const [inputText, setInputText] = useState('');
  const [inputPending, setInputPending] = useState(false);
  const inputId = useRef(null);
  const pointer = useRef(null);
  const inputEnabled = useRef(false);
  const inputTimer = useRef(null);
  const logRef = useRef(null);
  const renewAt = useRef(0);

  useEffect(() => {
    const close = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false, cursor = 0, timer;
    renewAt.current = 0;
    setEvents([]); setStatus(null); setStreamUrl(''); setError('');
    const poll = async () => {
      try {
        if (Date.now() >= renewAt.current) {
          const watch = await api(base + '/watch', { method: 'POST', signal: controller.signal });
          if (disposed) return;
          setStreamUrl(watch.stream_url);
          renewAt.current = Date.now() + 80000;
        }
        const [state, batch] = await Promise.all([
          api(base + '/status', { signal: controller.signal }),
          api(base + '/logs?after=' + cursor, { signal: controller.signal }),
        ]);
        if (disposed) return;
        setStatus(state); setError('');
        inputEnabled.current = state.input_enabled;
        if (inputId.current && state.last_input?.id === inputId.current && !['QUEUED', 'DISPATCHED'].includes(state.last_input.status)) {
          setInputPending(false); inputId.current = null; clearTimeout(inputTimer.current);
          if (state.last_input.status !== 'SUCCEEDED') setError(state.last_input.message || 'Lệnh đã hết hạn; không tự gửi lại.');
        }
        if (state.cursor < cursor) {
          cursor = 0;
          renewAt.current = 0;
          setEvents([]);
        } else if (batch.events.length) {
          cursor = batch.cursor;
          setEvents((previous) => [...previous, ...batch.events].slice(-1500));
        }
      } catch (err) { if (!disposed) setError(err.message); }
      if (!disposed) timer = setTimeout(poll, 1000);
    };
    poll();
    return () => {
      disposed = true; clearTimeout(timer); clearTimeout(inputTimer.current); controller.abort();
      if (inputEnabled.current) api(base + '/input-mode', jsonBody('POST', { enabled: false })).catch(() => {});
    };
  }, [base]);

  useEffect(() => { if (follow && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [events, follow]);

  const request = async (source) => {
    setBusy(true); setError('');
    try { setStatus(await api(base + '/request', jsonBody('POST', { source }))); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const stop = async () => {
    setBusy(true);
    try { setStatus(await api(base + '/stop', { method: 'POST' })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const canInput = status?.input_enabled && status?.input_ready && status?.has_frame && !inputPending && !busy;
  const toggleInput = async () => {
    setBusy(true); setError('');
    try {
      const state = await api(base + '/input-mode', jsonBody('POST', { enabled: !status?.input_enabled }));
      inputEnabled.current = state.input_enabled; setStatus(state); setInputPending(false); inputId.current = null;
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const sendInput = async (payload) => {
    if (!canInput) return;
    setInputPending(true); setError('');
    try {
      const result = await api(base + '/input', jsonBody('POST', payload));
      inputId.current = result.id;
      inputTimer.current = setTimeout(() => { setInputPending(false); inputId.current = null; setError('Chưa xác nhận được kết quả lệnh; không tự gửi lại.'); }, 10000);
      if (payload.action === 'text') setInputText('');
    } catch (err) { setInputPending(false); setError(err.message); }
  };
  const point = (event) => imagePoint(event.currentTarget.getBoundingClientRect(), event.currentTarget.naturalWidth, event.currentTarget.naturalHeight, event.clientX, event.clientY);
  const pointerDown = (event) => {
    if (!canInput || event.button !== 0) return;
    const start = point(event);
    if (start) { pointer.current = { ...start, time: Date.now(), id: event.pointerId }; event.currentTarget.setPointerCapture(event.pointerId); }
  };
  const pointerUp = (event) => {
    const start = pointer.current; pointer.current = null;
    if (!start || start.id !== event.pointerId || !canInput) return;
    const end = point(event);
    if (!end || end.aspect !== start.aspect) return;
    const distance = Math.hypot(end.x - start.x, end.y - start.y);
    sendInput(distance < 0.015 ? { action: 'tap', x: start.x, y: start.y, aspect: start.aspect } :
      { action: 'swipe', x: start.x, y: start.y, end_x: end.x, end_y: end.y, aspect: start.aspect, duration: Math.min(2000, Math.max(100, Date.now() - start.time)) });
  };
  const filtered = events.filter((event) => event.message.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-3 md:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={'Theo dõi ' + (device.device_name || device.name)} className="w-full max-w-6xl max-h-[94vh] overflow-auto bg-slate-950 border border-slate-700 rounded-xl">
        <div className="p-4 border-b border-slate-800 flex items-start justify-between gap-3">
          <div><h3 className="text-lg font-semibold">Theo dõi: {device.device_name || device.name}</h3><p className="text-xs text-slate-400 mt-1">{device.device_id} · {status?.source === 'adb' ? 'USB/ADB' : status?.source === 'remote' ? 'Internet' : 'Chưa chọn nguồn'}</p></div>
          <button onClick={onClose} aria-label="Đóng theo dõi" className="p-2 hover:bg-slate-800 rounded"><X size={20} /></button>
        </div>
        <div className="p-4 flex gap-2 flex-wrap">
          <button disabled={busy} onClick={() => request('remote')} className="px-3 py-2 bg-cyan-700 rounded text-sm flex gap-2 items-center disabled:opacity-50"><Wifi size={16} /> Yêu cầu chia sẻ Internet</button>
          <button disabled={busy} onClick={() => request('adb')} className="px-3 py-2 bg-slate-800 rounded text-sm flex gap-2 items-center disabled:opacity-50"><Usb size={16} /> USB/ADB</button>
          <button disabled={busy || !status?.requested} onClick={stop} className="px-3 py-2 bg-red-950 text-red-200 rounded text-sm flex gap-2 items-center disabled:opacity-50"><Square size={14} /> Dừng chia sẻ</button>
        </div>
        <div className="px-4 pb-3 flex flex-wrap gap-2 items-center text-sm">
          <button disabled={busy || (!status?.has_frame && !status?.input_enabled)} onClick={toggleInput} className="px-3 py-2 rounded bg-amber-800 disabled:opacity-40">{status?.input_enabled ? 'Tắt điều khiển tay' : 'Bật điều khiển tay'}</button>
          <span className="text-slate-400">{status?.input_enabled ? (status.input_ready ? 'Chạm hoặc kéo trên hình để điều khiển.' : 'Đang chờ kịch bản tới điểm tạm dừng an toàn…') : 'Bật để tạm dừng kịch bản; tắt để tiếp tục từ vị trí đó.'}</span>
        </div>
        {error && <p role="alert" className="mx-4 mb-3 p-3 bg-red-950 text-red-200 rounded text-sm">{error}</p>}
        <div className="px-4 pb-4 grid md:grid-cols-[minmax(240px,360px)_1fr] gap-4">
          <div>
            {status?.has_frame && streamUrl ? <img src={streamUrl} alt={'Màn hình ' + (device.device_name || device.name)} className="w-full max-h-[65vh] object-contain bg-black rounded" draggable={false}
              style={{ touchAction: status?.input_enabled ? 'none' : 'auto', cursor: canInput ? 'crosshair' : 'default' }}
              onPointerDown={pointerDown} onPointerUp={pointerUp} onPointerCancel={() => { pointer.current = null; }} onError={() => { renewAt.current = 0; setError('Luồng hình tạm ngắt; đang chờ khung hình mới hoặc gia hạn phiên xem.'); }} /> :
              <div className="min-h-[320px] border border-dashed border-slate-700 rounded p-5 flex flex-col justify-center text-sm text-slate-400 gap-3">
                <p>{status?.message || 'Đang mở phiên theo dõi đúng thiết bị…'}</p>
                {status?.source === 'remote' ? <p>Mở app trên điện thoại, bấm <strong>Cho phép chia sẻ màn hình</strong> và đồng ý trên hộp thoại Android. Máy có thể ở mạng khác, không cần USB.</p> : <p>Nếu dùng USB, mở lối tắt <strong>Theo doi Android realtime</strong> trên máy tính nối điện thoại. Cầu nối phải gửi về đúng backend và đúng device_id.</p>}
              </div>}
            <div className="flex gap-2 mt-2">
              {['back', 'home', 'recents'].map((action, i) => <button key={action} disabled={!canInput} onClick={() => sendInput({ action })} className="flex-1 py-2 bg-slate-800 rounded disabled:opacity-40">{['Back', 'Home', 'Gần đây'][i]}</button>)}
            </div>
            <form className="flex gap-2 mt-2" onSubmit={(event) => { event.preventDefault(); if (inputText) sendInput({ action: 'text', text: inputText }); }}>
              <input aria-label="Nội dung nhập từ xa" type="password" autoComplete="off" maxLength={2000} value={inputText} onChange={(event) => setInputText(event.target.value)} placeholder="Nội dung thay vào ô đang chọn" className="min-w-0 flex-1 bg-slate-900 border border-slate-700 rounded p-2 text-sm" />
              <button disabled={!canInput || !inputText} className="bg-cyan-800 rounded px-3 disabled:opacity-40">Nhập</button>
            </form>
            <p className="text-xs text-slate-500 mt-2">Chạm chọn ô trước khi nhập; nội dung sẽ thay toàn bộ ô đó. {inputPending ? 'Đang chờ kết quả lệnh…' : status?.last_input?.status === 'SUCCEEDED' ? 'Lệnh cuối đã thực hiện thành công.' : ''}</p>
            <p className="text-xs text-slate-500 mt-2">{status?.has_frame ? `Khung cuối ${status.frame_age_seconds}s trước · ${status.frames} khung` : 'Chưa có khung hình mới'}</p>
          </div>
          <div className="min-w-0">
            <div className="bg-slate-900 rounded p-3 text-sm mb-3">
              <p>{status?.app ? `${status.app.serviceConnected ? 'Accessibility đã kết nối' : 'Accessibility chưa kết nối'} · ${status.app.running ? (status.input_enabled && status.input_ready ? 'Kịch bản tạm dừng' : 'Kịch bản đang chạy') : 'Kịch bản đang dừng'}` : 'Chưa nhận log trạng thái của app'}</p>
              <p className="text-cyan-300 mt-1 break-words">{status?.app?.message || status?.message}</p>
            </div>
            <div className="flex gap-3 items-center mb-2 text-xs text-slate-400"><label className="flex gap-1 items-center"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Tự cuộn</label><input aria-label="Lọc log thiết bị" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Lọc log hoặc node ID…" className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1" /></div>
            <div ref={logRef} role="log" aria-live="off" className="h-[48vh] min-h-[220px] overflow-auto bg-slate-900 rounded p-2 font-mono text-xs">
              {filtered.map((event) => <div key={event.cursor} className={'py-1.5 border-b border-slate-800 whitespace-pre-wrap break-words ' + (/ERROR|FAILED|lỗi|thất bại/i.test(event.message) ? 'text-red-300' : 'text-slate-300')}>[{new Date(event.time || event.received * 1000).toLocaleTimeString('vi-VN')}] {event.message}</div>)}
              {!events.length && <p className="text-slate-500 p-2">Log sẽ xuất hiện khi điện thoại hoặc cầu nối USB bắt đầu gửi.</p>}
            </div>
          </div>
        </div>
        <p className="px-4 pb-4 text-xs text-slate-500">Đóng cửa sổ chỉ ngừng xem. Dừng chia sẻ không dừng kịch bản automation. Internet cần điện thoại đồng ý và backend truy cập được qua HTTPS; kênh USB cần cầu nối ADB.</p>
      </div>
    </div>
  );
}
