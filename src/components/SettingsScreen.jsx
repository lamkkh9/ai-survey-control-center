import React, { useState, useEffect } from 'react';
import { api, jsonBody } from '../utils/api';

export default function SettingsScreen() {
  const [formData, setFormData] = useState({
    open_link_delay: 5,
    video_load_delay: 3,
    watch_time_min: 15,
    watch_time_max: 30,
    views_before_rest: 10,
    rest_time_minutes: 5,
    max_views_per_video: 1000,
    default_scenario_id: '',
    target_platform: 'ALL',
  });
  const [proxyText, setProxyText] = useState('');
  const [proxySummary, setProxySummary] = useState({ count: 0, entries: [] });
  const [proxyBusy, setProxyBusy] = useState(false);
  const [proxyMessage, setProxyMessage] = useState('');
  const [proxyError, setProxyError] = useState('');
  const [showProxyText, setShowProxyText] = useState(false);
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(false);
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem('admin_api_key') || '');

  const fetchSettings = async () => {
    try {
      const data = await api('/api/v1/setting/list');
      if (Array.isArray(data) && data.length > 0) {
        const s = data[0];
        setFormData({
          open_link_delay: s.open_link_delay ?? 5,
          video_load_delay: s.video_load_delay ?? 3,
          watch_time_min: s.watch_time_min ?? 15,
          watch_time_max: s.watch_time_max ?? 30,
          views_before_rest: s.views_before_rest ?? 10,
          rest_time_minutes: s.rest_time_minutes ?? 5,
          max_views_per_video: s.max_views_per_video ?? 1000,
          default_scenario_id: s.default_scenario_id ?? '',
          target_platform: s.target_platform ?? 'ALL',
        });
      }
    } catch (err) {
      console.error('fetchSettings:', err);
    }
  };

  const fetchScenarios = async () => {
    try {
      const data = await api('/api/v1/scenario/list');
      setScenarios(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('fetchScenarios:', err);
    }
  };

  const fetchProxies = async () => {
    try { setProxySummary(await api('/api/v1/setting/view-proxies')); setProxyError(''); }
    catch (err) { setProxyError(err.message); }
  };
  const saveProxies = async (clear = false) => {
    if (proxyBusy || (!clear && !proxyText.trim())) return;
    if (clear && !window.confirm('Xóa toàn bộ danh sách proxy check view đã lưu?')) return;
    setProxyBusy(true); setProxyError(''); setProxyMessage('');
    try {
      const result = await api('/api/v1/setting/view-proxies', jsonBody('PUT', { proxies_text: clear ? '' : proxyText }));
      setProxySummary(result); setProxyText(''); setShowProxyText(false);
      setProxyMessage(`Đã lưu ${result.count} proxy trên server.`);
    } catch (err) { setProxyError(err.message); }
    finally { setProxyBusy(false); }
  };

  useEffect(() => {
    fetchSettings();
    fetchScenarios();
    fetchProxies();
  }, []);

  const handleSaveSettings = async () => {
    setLoading(true);
    try {
      const payload = { ...formData };
      if (!payload.default_scenario_id) {
        payload.default_scenario_id = null;
      } else {
        payload.default_scenario_id = parseInt(payload.default_scenario_id);
      }

      await api('/api/v1/setting/update/1', jsonBody('PUT', payload));
      alert('Đã lưu cấu hình thành công vào CSDL!');
    } catch (err) {
      alert(`Không lưu được cấu hình: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-6xl items-start">
      {/* Cột 1: Cấu Hình Thông Số Chạy */}
      <div className="p-4 md:p-6 bg-slate-900 rounded-xl border border-slate-800 space-y-4">
        <h3 className="text-base md:text-lg font-semibold text-cyan-400 mb-2">Cấu Hình Thông Số Chạy</h3>
        
        <div>
          <label className="block text-sm text-slate-400 mb-1" htmlFor="admin-key">Khóa Admin — lưu trong phiên trình duyệt</label>
          <input
            id="admin-key"
            type="password"
            autoComplete="off"
            value={adminKey}
            onChange={(e) => { setAdminKey(e.target.value); sessionStorage.setItem('admin_api_key', e.target.value.trim()); }}
            className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded text-slate-200 outline-none focus:border-cyan-500"
          />
          <button onClick={() => { fetchSettings(); fetchScenarios(); fetchProxies(); }} className="mt-2 text-xs md:text-sm text-cyan-400 hover:text-cyan-300 transition">
            Tải lại cấu hình với khóa này
          </button>
        </div>

        <div>
          <label className="block text-xs md:text-sm text-slate-400 mb-1">Mạng xã hội cấp tài khoản cho App</label>
          <select
            aria-label="Mạng xã hội mục tiêu"
            value={formData.target_platform || 'ALL'}
            onChange={(e) => setFormData({ ...formData, target_platform: e.target.value })}
            className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded text-xs md:text-sm outline-none focus:border-cyan-500 text-cyan-300 font-mono"
          >
            <option value="ALL">Tất cả mạng xã hội (Không lọc)</option>
            <option value="TIKTOK">Chỉ tài khoản TikTok</option>
            <option value="FACEBOOK">Chỉ tài khoản Facebook</option>
            <option value="ZALO">Chỉ tài khoản Zalo</option>
            <option value="YOUTUBE">Chỉ tài khoản YouTube</option>
            <option value="INSTAGRAM">Chỉ tài khoản Instagram</option>
            <option value="OTHER">Chỉ tài khoản Khác</option>
          </select>
          <span className="text-[11px] text-slate-500 italic block mt-1">
            Khi App gọi API get-config, server sẽ chỉ trả về các tài khoản thuộc mạng xã hội đã chọn.
          </span>
        </div>

        <div>
          <label className="block text-xs md:text-sm text-slate-400 mb-1">Kịch bản mặc định (Tất cả máy)</label>
          <select
            value={formData.default_scenario_id === null ? "" : formData.default_scenario_id}
            onChange={(e) => setFormData({ ...formData, default_scenario_id: e.target.value })}
            className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded text-xs md:text-sm outline-none focus:border-cyan-500 text-cyan-300 font-mono"
          >
            <option value="-1">-- Kịch bản mặc định (Viết sẵn trong App) --</option>
            <option value="">-- Chưa chọn kịch bản mặc định --</option>
            {scenarios.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {Object.keys(formData).filter(k => k !== 'default_scenario_id' && k !== 'target_platform').map((key) => (
            <div key={key}>
              <label className="block text-xs text-slate-400 mb-1 capitalize">{key.replace(/_/g, ' ')}</label>
              <input
                type="number"
                value={formData[key]}
                onChange={(e) => setFormData({ ...formData, [key]: parseInt(e.target.value) || 0 })}
                className="w-full p-2 bg-slate-950 border border-slate-800 rounded text-xs md:text-sm outline-none focus:border-cyan-500 text-cyan-300 font-mono"
              />
            </div>
          ))}
        </div>

        <button
          onClick={handleSaveSettings}
          disabled={loading}
          className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 font-bold rounded mt-4 transition text-white text-xs md:text-sm cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Đang lưu...' : 'Lưu Cấu Hình'}
        </button>
      </div>

      {/* Cột 2: Proxy HTTP cho check view đặt cạnh Cấu Hình Thông Số Chạy */}
      <section className="p-4 md:p-6 bg-slate-900 rounded-xl border border-slate-800 space-y-4">
        <div>
          <h4 className="text-base md:text-lg font-semibold text-cyan-400 mb-1">Proxy HTTP cho check view</h4>
          <p className="text-xs text-slate-400 leading-relaxed">
            Mỗi dòng: <code className="text-cyan-300 font-mono">ip:port:user:pass</code> hoặc <code className="text-cyan-300 font-mono">ip:port</code>. Danh sách mới sẽ thay thế toàn bộ danh sách đã lưu; dòng trùng tự bỏ. Dùng chung cho import video và tool check view, lần lượt chọn proxy và vẫn tối đa 1 request/giây.
          </p>
        </div>

        <div className="space-y-2">
          <textarea
            aria-label="Danh sách proxy check view"
            value={proxyText}
            onChange={(event) => setProxyText(event.target.value)}
            disabled={proxyBusy}
            autoComplete="off"
            spellCheck={false}
            placeholder={'1.2.3.4:8080:user:pass\n5.6.7.8:3128'}
            style={{ WebkitTextSecurity: showProxyText ? 'none' : 'disc' }}
            className="w-full h-32 p-3 bg-slate-950 border border-slate-800 rounded text-sm font-mono text-cyan-300 outline-none focus:border-cyan-500"
          />
          <label className="flex gap-2 items-center text-xs text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showProxyText}
              onChange={(event) => setShowProxyText(event.target.checked)}
              className="accent-cyan-500 rounded cursor-pointer"
            />
            Hiện nội dung đang nhập
          </label>
        </div>

        <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-300 font-medium">Trạng thái Proxy đã lưu:</span>
            <span className="font-bold text-cyan-400 bg-cyan-950/60 border border-cyan-800/50 px-2 py-0.5 rounded">
              {proxySummary.count} proxy
            </span>
          </div>
          <p className="text-[11px] text-slate-500 italic">Mật khẩu đã lưu không được trả lại trình duyệt để bảo vệ an toàn.</p>
          {proxySummary.entries?.length > 0 && (
            <ul className="max-h-36 overflow-auto text-xs font-mono text-slate-400 space-y-1 pr-1 divide-y divide-slate-800/40">
              {proxySummary.entries.map((entry, index) => (
                <li key={index} className="pt-1 flex justify-between items-center">
                  <span>{index + 1}. {entry.address}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${entry.authenticated ? 'text-green-400 bg-green-950/50' : 'text-slate-500'}`}>
                    {entry.authenticated ? 'Auth' : 'No Auth'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {proxySummary.environment_proxy && (
            <p className="text-xs text-amber-300">Khi danh sách trống, proxy mặc định từ môi trường server vẫn được áp dụng.</p>
          )}
        </div>

        {proxyError && <p role="alert" className="text-sm text-red-400 bg-red-950/30 border border-red-800/50 p-2 rounded">{proxyError}</p>}
        {proxyMessage && <p role="status" className="text-sm text-green-400 bg-green-950/30 border border-green-800/50 p-2 rounded">{proxyMessage}</p>}

        <div className="flex gap-2 pt-1">
          <button
            disabled={proxyBusy || !proxyText.trim()}
            onClick={() => saveProxies()}
            className="flex-1 px-3 py-2 bg-cyan-700 hover:bg-cyan-600 rounded text-sm text-white font-medium transition disabled:opacity-40 cursor-pointer"
          >
            {proxyBusy ? 'Đang lưu proxy…' : 'Lưu danh sách proxy'}
          </button>
          <button
            disabled={proxyBusy || !proxySummary.count}
            onClick={() => saveProxies(true)}
            className="px-3 py-2 bg-red-950 hover:bg-red-900 text-red-300 border border-red-800/40 rounded text-sm transition disabled:opacity-40 cursor-pointer"
          >
            Xóa danh sách proxy
          </button>
        </div>
      </section>
    </div>
  );
}
