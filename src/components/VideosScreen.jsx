import React, { useState, useMemo, useEffect } from 'react';
import { PlusCircle, Search, Filter, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { api, jsonBody } from '../utils/api';

export default function VideosScreen({ videos = [], setVideos, fetchVideos }) {
  const [inputData, setInputData] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importProgress, setImportProgress] = useState(null);
  const [jobId, setJobId] = useState(() => { try { return sessionStorage.getItem('video_import_job') || ''; } catch { return ''; } });

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let disposed = false, timer;
    setIsImporting(true); setIsImportOpen(true);
    const clearJob = () => {
      try { sessionStorage.removeItem('video_import_job'); } catch { }
      setJobId(''); setIsImporting(false);
    };
    const poll = async () => {
      try {
        const job = await api('/api/v1/video/import-jobs/' + encodeURIComponent(jobId), { signal: controller.signal });
        if (disposed) return;
        setImportProgress(job); setImportError('');
        if (job.status === 'SUCCEEDED') {
          setImportResult(job.result); setInputData('');
          try { await fetchVideos(); } catch { setImportError('Đã nhập xong nhưng chưa tải lại được danh sách; hãy tải lại trang.'); }
          if (!disposed) clearJob();
          return;
        }
        if (job.status === 'FAILED') { setImportError(job.error); clearJob(); return; }
      } catch (err) {
        if (disposed) return;
        setImportError(err.message);
        if (err.message.startsWith('404:')) { clearJob(); return; }
      }
      if (!disposed) timer = setTimeout(poll, 1000);
    };
    poll();
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, [jobId]);


  const handleAddVideos = async () => {
    if (!inputData.trim() || isImporting) return;
    const lines = inputData.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);

    setIsImporting(true); setImportError(''); setImportResult(null);
    let queued = false;
    try {
      const job = await api('/api/v1/video/import-jobs', jsonBody('POST', { videos_data: lines, setting_id: 1 }));
      queued = true;
      try { sessionStorage.setItem('video_import_job', job.id); } catch { }
      setImportProgress(job); setJobId(job.id);
    } catch (err) { setImportError(`${err.message}. Kiểm tra danh sách trước khi thử lại.`); }
    finally { if (!queued) setIsImporting(false); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(`Xóa vĩnh viễn video ID ${id}?`)) return;
    try {
      await api(`/api/v1/video/delete/${id}`, { method: 'DELETE' });
      setVideos((prev) => prev.filter((v) => v.id !== id));
    } catch (err) {
      console.error('handleDelete:', err);
      alert('Không xóa được video trên server, vui lòng thử lại.');
    }
  };

  const duplicateIds = useMemo(() => {
    const counts = new Map();
    videos.forEach((video) => { const id = String(video.video_id || video.url); counts.set(id, (counts.get(id) || 0) + 1); });
    return new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id));
  }, [videos]);
  const filteredVideos = useMemo(() => videos.filter((v) => {
    const matchSearch =
      (v.url || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (v.video_id && v.video_id.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchStatus = statusFilter === 'ALL' || v.status === statusFilter;

    return matchSearch && matchStatus && (!duplicatesOnly || duplicateIds.has(String(v.video_id || v.url)));
  }), [videos, searchQuery, statusFilter, duplicatesOnly, duplicateIds]);

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
        <button
          onClick={() => setIsImportOpen(!isImportOpen)}
          className="w-full px-4 md:px-5 py-3 flex items-center justify-between hover:bg-slate-800/50 transition cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs md:text-sm font-semibold text-slate-200">
            <PlusCircle size={18} className="text-cyan-400" />
            <span>Import Video Mới (Link|View cần thêm)</span>
          </div>
          {isImportOpen ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
        </button>

        {isImportOpen && (
          <div className="p-4 md:p-5 border-t border-slate-800 space-y-3 bg-slate-950/40">
            <textarea aria-label="Danh sách link video nhập"
              value={inputData}
              onChange={(e) => setInputData(e.target.value)}
              disabled={isImporting}
              className="w-full h-28 p-3 bg-slate-950 border border-slate-800 rounded font-mono text-xs md:text-sm text-cyan-300 outline-none focus:border-cyan-500"
              placeholder="https://www.tiktok.com/@user/video/123456789|1000"
            />
            <p className="text-xs text-slate-400">Số sau dấu | là view cần thêm. View cần đạt = view ban đầu + view cần thêm.</p>
            <p className="text-xs text-slate-400">Proxy check view được cấu hình tại Settings → Proxy HTTP cho check view.</p>
            <p className="text-xs text-slate-400">Tự bỏ link trùng theo mã video, kể cả video đã có. Check view chạy nền, tối đa 1 request/giây và tự chờ khi bị giới hạn. Proxy không được lưu trong trình duyệt.</p>
            {isImporting && importProgress && <p role="status" className="text-sm text-cyan-300">{importProgress.status === 'QUEUED' ? 'Đang chờ đến lượt' : 'Đang kiểm tra'}: {importProgress.checked}/{importProgress.total} dòng · {importProgress.duplicates} trùng</p>}
            {importResult && <p role="status" className="text-sm text-green-400">{importResult.message}</p>}
            {importError && <p role="alert" className="text-sm text-red-400">{importError}</p>}
            <button onClick={handleAddVideos} disabled={isImporting} className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-xs md:text-sm font-semibold rounded transition cursor-pointer text-white disabled:opacity-50 disabled:cursor-wait">
              {isImporting ? 'Đang lấy lượt xem và thêm video…' : 'Xác Nhận Thêm Video'}
            </button>
          </div>
        )}
      </div>

      <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <div className="relative w-full">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              placeholder="Tìm kiếm theo URL hoặc Video ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 md:py-2 bg-slate-950 border border-slate-800 rounded text-xs md:text-sm text-slate-200 outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Filter size={16} className="text-slate-400 hidden sm:block" />
          <label className="flex gap-2 items-center text-xs text-slate-400">
            <input type="checkbox" checked={duplicatesOnly} onChange={(event) => setDuplicatesOnly(event.target.checked)} />
            Chỉ video trùng ({duplicateIds.size} mã)
          </label>
          <span className="text-xs text-slate-400 hidden sm:inline">Trạng thái:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-xs px-2.5 py-1.5 md:py-2 rounded text-slate-200 outline-none focus:border-cyan-500"
          >
            <option value="ALL">Tất cả ({videos.length})</option>
            <option value="PROCESSING">PROCESSING (Đang cày)</option>
            <option value="RUNNING">RUNNING</option>
            <option value="COMPLETED">COMPLETED (Hoàn thành)</option>
            <option value="BANNED">BANNED (Bị gỡ / Die link)</option>
          </select>
        </div>
      </div>

      <div className="p-4 md:p-5 bg-slate-900 rounded-xl border border-slate-800 space-y-3">
        <h3 className="text-xs md:text-md font-semibold text-slate-200">Danh Sách Video ({filteredVideos.length})</h3>
        {filteredVideos.length === 0 ? (
          <p className="text-center py-6 text-slate-500 text-sm">Không tìm thấy video phù hợp với bộ lọc.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs md:text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
                  <th className="p-2.5 md:p-3">ID</th>
                  <th className="p-2.5 md:p-3">Link Video TikTok</th>
                  <th className="p-2.5 md:p-3 text-center">View ban đầu</th>
                  <th className="p-2.5 md:p-3 text-center">View cần thêm</th>
                  <th className="p-2.5 md:p-3 text-center">View hiện tại / Cần đạt</th>
                  <th className="p-2.5 md:p-3 text-center" title="Số view đã tăng = View hiện tại - View ban đầu">Số view đã tăng</th>
                  <th className="p-2.5 md:p-3 text-center">Trạng Thái</th>
                  <th className="p-2.5 md:p-3 hidden sm:table-cell">Thời Gian Thêm</th>
                  <th className="p-2.5 md:p-3 hidden sm:table-cell">Thời Gian Hoàn Thành</th>
                  <th className="p-2.5 md:p-3 text-center">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredVideos.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30">
                    <td className="p-2.5 md:p-3 font-mono text-slate-400">#{item.id}</td>
                    <td className="p-2.5 md:p-3 font-mono text-cyan-400 max-w-[140px] md:max-w-xs truncate">
                      <a href={item.url} target="_blank" rel="noreferrer" className="hover:underline">
                        {item.url}
                      </a>
                    </td>
                    <td className="p-2.5 md:p-3 text-center font-mono">{item.initial_views ?? '—'}</td>
                    <td className="p-2.5 md:p-3 text-center font-mono">{item.requested_views ?? '—'}</td>
                    <td className="p-2.5 md:p-3 text-center font-mono">
                      <span className="text-green-400 font-bold">{item.current_views || 0}</span>
                      <span className="text-slate-500"> / </span>
                      <span className="text-cyan-300 font-bold">{item.target_views || 1000}</span>
                    </td>
                    <td className="p-2.5 md:p-3 text-center font-mono whitespace-nowrap">
                      {(() => {
                        if (item.initial_views == null) return <span className="text-slate-500">—</span>;
                        const current = Number(item.current_views) || 0;
                        const initial = Number(item.initial_views) || 0;
                        const increased = current - initial;
                        if (increased > 0) return <span className="text-emerald-400 font-bold">+{increased.toLocaleString()}</span>;
                        if (increased === 0) return <span className="text-slate-400">0</span>;
                        return <span className="text-amber-400 font-bold">{increased.toLocaleString()}</span>;
                      })()}
                    </td>
                    <td className="p-2.5 md:p-3 text-center">
                      <span
                        className={`text-[10px] md:text-xs px-2 py-0.5 md:py-1 rounded font-bold ${
                          item.status === 'COMPLETED'
                            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                            : item.status === 'BANNED'
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                        }`}
                      >
                        {item.status || 'PROCESSING'}
                      </span>
                    </td>
                    <td className="p-2.5 md:p-3 font-mono text-xs text-slate-400 hidden sm:table-cell">{item.created_at || 'Mới thêm'}</td>
                    
                    <td className="p-2.5 md:p-3 font-mono text-xs hidden sm:table-cell">
                      {item.completed_at ? (
                        <span className="text-green-400 font-semibold">{item.completed_at}</span>
                      ) : (
                        <span className="text-slate-600">---</span>
                      )}
                    </td>

                    <td className="p-2.5 md:p-3 text-center">
                      <button onClick={() => handleDelete(item.id)} className="p-1 md:p-1.5 text-red-400 hover:bg-red-500/20 rounded border border-red-500/20 transition cursor-pointer">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
