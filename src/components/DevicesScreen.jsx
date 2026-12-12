import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Edit2, Check, X, Trash2, MonitorPlay, Folder, FolderPlus, CheckSquare, Layers, Lock } from 'lucide-react';
import { filterDevices } from '../utils/device-filters';
import DeviceMonitor from './DeviceMonitor';
import { api, jsonBody, readNameMap } from '../utils/api';

export default function DevicesScreen({ devices, setDevices }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [targetBatchGroup, setTargetBatchGroup] = useState('');

  // Quản lý nhóm thiết bị từ server
  const [serverGroups, setServerGroups] = useState([{ id: 1, name: 'Mặc định', device_count: 0 }]);
  const [isGroupManagerOpen, setIsGroupManagerOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [groupActionMessage, setGroupActionMessage] = useState(null);

  const fetchGroups = useCallback(async () => {
    try {
      const data = await api('/api/v1/device/groups');
      if (Array.isArray(data) && data.length > 0) {
        setServerGroups(data);
      }
    } catch (err) {
      console.error('fetchGroups:', err);
    }
  }, []);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  // Tổng hợp danh sách nhóm hợp lệ (kèm số lượng máy thực tế)
  const allGroups = useMemo(() => {
    const map = new Map();
    map.set('Mặc định', { id: 1, name: 'Mặc định', device_count: 0 });
    serverGroups.forEach((g) => map.set(g.name, g));
    devices.forEach((d) => {
      const gName = d.group_name || 'Mặc định';
      if (!map.has(gName)) {
        map.set(gName, { id: gName, name: gName, device_count: 0 });
      }
    });

    const counts = {};
    devices.forEach((d) => {
      const g = d.group_name || 'Mặc định';
      counts[g] = (counts[g] || 0) + 1;
    });

    return Array.from(map.values()).map((g) => ({
      ...g,
      device_count: counts[g.name] || 0
    }));
  }, [serverGroups, devices]);

  const visibleDevices = useMemo(
    () => filterDevices(devices, search, statusFilter, groupFilter),
    [devices, search, statusFilter, groupFilter]
  );

  const [editingId, setEditingId] = useState(null);
  const [tempName, setTempName] = useState('');
  const [tempGroup, setTempGroup] = useState('Mặc định');
  const [monitoredDevice, setMonitoredDevice] = useState(null);

  // Tạo nhóm mới
  const handleCreateGroup = async (e) => {
    e.preventDefault();
    const clean = newGroupName.trim();
    if (!clean) return;
    if (allGroups.some((g) => g.name.toLowerCase() === clean.toLowerCase())) {
      setGroupActionMessage({ type: 'error', text: `Nhóm "${clean}" đã tồn tại.` });
      return;
    }
    try {
      await api('/api/v1/device/groups', jsonBody('POST', { name: clean }));
      setNewGroupName('');
      setGroupActionMessage({ type: 'success', text: `Đã tạo nhóm "${clean}" thành công.` });
      await fetchGroups();
    } catch (err) {
      setGroupActionMessage({ type: 'error', text: `Lỗi: ${err.message}` });
    }
  };

  // Xóa nhóm (chuyển các máy về Mặc định)
  const handleDeleteGroup = async (group) => {
    if (group.name === 'Mặc định') return;
    if (!window.confirm(`Xóa nhóm "${group.name}"? Các thiết bị trong nhóm này sẽ tự động chuyển về nhóm "Mặc định".`)) return;
    try {
      await api(`/api/v1/device/groups/${group.id}`, { method: 'DELETE' });
      setDevices((prev) =>
        prev.map((d) => ((d.group_name || 'Mặc định') === group.name ? { ...d, group_name: 'Mặc định' } : d))
      );
      if (groupFilter === group.name) setGroupFilter('ALL');
      setGroupActionMessage({ type: 'success', text: `Đã xóa nhóm "${group.name}".` });
      await fetchGroups();
    } catch (err) {
      setGroupActionMessage({ type: 'error', text: `Lỗi khi xóa nhóm: ${err.message}` });
    }
  };

  const handleStartEdit = (device) => {
    setEditingId(device.id);
    setTempName(device.device_name || device.name);
    setTempGroup(device.group_name || 'Mặc định');
  };

  const handleSaveDevice = async (id) => {
    if (!tempName.trim()) return;
    const newName = tempName.trim();
    const newGroup = tempGroup.trim() || 'Mặc định';

    const updatedDevices = devices.map((d) =>
      d.id === id ? { ...d, device_name: newName, name: newName, group_name: newGroup } : d
    );
    try {
      await api(`/api/v1/device/update-name/${id}`, jsonBody('PUT', { name: newName, group_name: newGroup }));
      setDevices(updatedDevices);
      try {
        localStorage.setItem('custom_device_names', JSON.stringify({ ...readNameMap(), [id]: newName }));
      } catch { /* Server remains the source of truth when storage is unavailable. */ }
    } catch (err) {
      alert(`Không lưu được thiết bị: ${err.message}`);
      return;
    }

    setEditingId(null);
  };

  const handleDeleteDevice = async (id, deviceName) => {
    if (window.confirm(`Bạn có chắc chắn muốn xóa thiết bị "${deviceName}"?`)) {
      try {
        await api(`/api/v1/device/delete/${id}`, { method: 'DELETE' });
        setDevices((prev) => prev.filter((d) => d.id !== id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(String(id));
          return next;
        });
      } catch (err) {
        alert(`Không xóa được thiết bị: ${err.message}`);
      }
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIds.size === visibleDevices.length && visibleDevices.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleDevices.map((d) => d.device_id || String(d.id))));
    }
  };

  const handleBatchUpdateGroup = async () => {
    if (selectedIds.size === 0 || !targetBatchGroup.trim()) return;
    const group = targetBatchGroup.trim();
    try {
      await api('/api/v1/device/batch-group', jsonBody('POST', {
        device_ids: Array.from(selectedIds),
        group_name: group
      }));
      setDevices((prev) =>
        prev.map((d) => {
          const did = d.device_id || String(d.id);
          return selectedIds.has(did) ? { ...d, group_name: group } : d;
        })
      );
      setSelectedIds(new Set());
      setTargetBatchGroup('');
    } catch (err) {
      alert(`Không gán được nhóm: ${err.message}`);
    }
  };

  return (
    <div className="space-y-4">
      {/* HEADER BAR */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-md font-semibold text-slate-200 flex items-center gap-2">
            <Layers size={18} className="text-cyan-400" />
            <span>Danh Sách Thiết Bị ({visibleDevices.length}/{devices.length})</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Phân loại theo nhóm đã tạo, giám sát và điều khiển thiết bị
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsGroupManagerOpen(!isGroupManagerOpen);
              setGroupActionMessage(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition border ${
              isGroupManagerOpen
                ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md'
                : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-slate-700'
            }`}
          >
            <FolderPlus size={15} />
            <span>Quản Lý Nhóm ({allGroups.length})</span>
          </button>

          {visibleDevices.length > 0 && (
            <button
              type="button"
              onClick={handleSelectAll}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium flex items-center gap-1.5 transition border border-slate-700"
            >
              <CheckSquare size={14} className={selectedIds.size === visibleDevices.length && visibleDevices.length > 0 ? 'text-cyan-400' : ''} />
              <span>{selectedIds.size === visibleDevices.length && visibleDevices.length > 0 ? 'Bỏ chọn' : 'Chọn tất cả'}</span>
            </button>
          )}
        </div>
      </div>

      {/* PANEL QUẢN LÝ NHÓM (TẠO NHÓM MỚI VÀ XEM/XÓA NHÓM ĐÃ TẠO) */}
      {isGroupManagerOpen && (
        <div className="p-4 bg-slate-900/95 border border-cyan-500/40 rounded-xl space-y-4 shadow-xl">
          <div className="flex justify-between items-center border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2 text-sm font-bold text-cyan-300">
              <FolderPlus size={16} />
              <span>Thiết Lập Nhóm Máy (Phone Farm Groups)</span>
            </div>
            <button
              onClick={() => setIsGroupManagerOpen(false)}
              className="text-slate-400 hover:text-slate-200 p-1 rounded"
              title="Đóng bảng quản lý nhóm"
            >
              <X size={16} />
            </button>
          </div>

          {/* Form tạo nhóm */}
          <form onSubmit={handleCreateGroup} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Nhập tên nhóm mới (ví dụ: Box 01, Dàn TikTok, Dàn Facebook...)"
              className="flex-1 min-w-[260px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={!newGroupName.trim()}
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow"
            >
              <FolderPlus size={14} />
              <span>+ Tạo Nhóm Mới</span>
            </button>
          </form>

          {groupActionMessage && (
            <p className={`text-xs px-2.5 py-1.5 rounded ${groupActionMessage.type === 'error' ? 'bg-red-500/20 text-red-300' : 'bg-green-500/20 text-green-300'}`}>
              {groupActionMessage.text}
            </p>
          )}

          {/* Danh sách các nhóm đã tạo */}
          <div>
            <p className="text-xs text-slate-400 font-semibold mb-2">Các nhóm hiện có trong hệ thống:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {allGroups.map((g) => {
                const isDefault = g.name === 'Mặc định';
                return (
                  <div
                    key={g.id || g.name}
                    className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Folder size={14} className="text-cyan-400 shrink-0" />
                      <span className="font-semibold text-slate-200 truncate">{g.name}</span>
                      <span className="text-[11px] text-slate-500 shrink-0">({g.device_count} máy)</span>
                    </div>

                    {isDefault ? (
                      <span className="text-slate-500 text-[11px] flex items-center gap-1" title="Nhóm mặc định của hệ thống">
                        <Lock size={12} /> Cố định
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(g)}
                        className="p-1 text-red-400 hover:bg-red-500/20 rounded transition"
                        title={`Xóa nhóm "${g.name}"`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* GROUP QUICK TABS */}
      {allGroups.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs no-scrollbar">
          <span className="text-slate-400 font-semibold shrink-0 flex items-center gap-1">
            <Folder size={14} className="text-cyan-400" /> Nhóm:
          </span>
          <button
            type="button"
            onClick={() => setGroupFilter('ALL')}
            className={`px-3 py-1 rounded-full font-semibold transition shrink-0 ${
              groupFilter === 'ALL'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Tất cả ({devices.length})
          </button>
          {allGroups.map((g) => (
            <button
              key={g.id || g.name}
              type="button"
              onClick={() => setGroupFilter(g.name)}
              className={`px-3 py-1 rounded-full font-medium transition shrink-0 flex items-center gap-1 ${
                groupFilter === g.name
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              📁 {g.name} <span className="opacity-75">({g.device_count})</span>
            </button>
          ))}
        </div>
      )}

      {/* SEARCH & FILTERS */}
      <div className="flex flex-wrap gap-3">
        <input
          aria-label="Tìm thiết bị"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm tên máy, device_id hoặc tên nhóm…"
          className="flex-1 min-w-[220px] bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
        />

        {/* COMBOBOX LỌC NHÓM THIẾT BỊ */}
        <select
          aria-label="Lọc nhóm thiết bị"
          value={groupFilter}
          onChange={(event) => setGroupFilter(event.target.value)}
          className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500 cursor-pointer"
        >
          <option value="ALL">📁 Tất cả nhóm ({devices.length})</option>
          {allGroups.map((g) => (
            <option key={g.id || g.name} value={g.name}>
              📁 {g.name} ({g.device_count})
            </option>
          ))}
        </select>

        <select
          aria-label="Lọc trạng thái thiết bị"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500 cursor-pointer"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="IDLE">IDLE</option>
          <option value="OFFLINE">OFFLINE</option>
        </select>

        {(search || statusFilter !== 'ALL' || groupFilter !== 'ALL') && (
          <button
            onClick={() => {
              setSearch('');
              setStatusFilter('ALL');
              setGroupFilter('ALL');
            }}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm text-slate-200 transition"
          >
            Xóa bộ lọc
          </button>
        )}
      </div>

      {/* BULK ACTION BAR - CHỌN NHÓM DƯỚI DẠNG COMBOBOX */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-cyan-950/80 border border-cyan-700 rounded-xl animate-fadeIn shadow-lg">
          <div className="flex items-center gap-2 text-sm text-cyan-200 font-medium">
            <CheckSquare size={16} className="text-cyan-400" />
            <span>Đã chọn <b>{selectedIds.size}</b> thiết bị</span>
          </div>

          <div className="flex items-center gap-2 flex-1 max-w-md">
            {/* COMBOBOX CHỌN NHÓM ĐÍCH (KHÔNG NHẬP CHỮ) */}
            <select
              value={targetBatchGroup}
              onChange={(e) => setTargetBatchGroup(e.target.value)}
              className="flex-1 bg-slate-900 border border-cyan-500 rounded-lg px-3 py-2 text-xs text-slate-100 outline-none cursor-pointer focus:border-cyan-400"
            >
              <option value="">-- Chọn nhóm đích trong danh sách --</option>
              {allGroups.map((g) => (
                <option key={g.id || g.name} value={g.name}>
                  📁 {g.name} ({g.device_count} máy)
                </option>
              ))}
            </select>

            <button
              onClick={handleBatchUpdateGroup}
              disabled={!targetBatchGroup}
              className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shrink-0"
            >
              <Check size={14} /> Chuyển nhóm
            </button>

            <button
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition shrink-0"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* DEVICES GRID */}
      {devices.length === 0 ? (
        <div className="p-12 text-center bg-slate-900 rounded-xl border border-slate-800 text-slate-500 text-sm">
          Chưa có thiết bị nào. Vui lòng bật App Android để thiết bị tự động đăng ký vào hệ thống.
        </div>
      ) : visibleDevices.length === 0 ? (
        <p role="status" className="p-10 text-center text-slate-400">Không có thiết bị khớp tìm kiếm và bộ lọc.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          {visibleDevices.map((d) => {
            const devKey = d.device_id || String(d.id);
            const isSelected = selectedIds.has(devKey);

            return (
              <div
                key={d.id}
                onClick={() => { if (editingId !== d.id) setMonitoredDevice(d); }}
                className={`p-4 md:p-5 bg-slate-900 rounded-xl border transition flex flex-col justify-between space-y-3 cursor-pointer shadow-lg ${
                  isSelected ? 'border-cyan-500 ring-1 ring-cyan-500/40 bg-slate-900/95' : 'border-slate-800 hover:border-cyan-700'
                }`}
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-start gap-2.5 flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(devKey)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 w-4 h-4 rounded border-slate-700 text-cyan-500 focus:ring-0 focus:ring-offset-0 bg-slate-950 cursor-pointer"
                        title="Chọn thiết bị này"
                      />
                      <div className="flex-1 min-w-0">
                        {editingId === d.id ? (
                          <div className="space-y-2 mr-2" onClick={(e) => e.stopPropagation()}>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">Tên thiết bị:</label>
                              <input
                                type="text"
                                value={tempName}
                                onChange={(e) => setTempName(e.target.value)}
                                placeholder="Tên máy…"
                                autoFocus
                                className="bg-slate-950 border border-cyan-500 px-2.5 py-1.5 rounded text-sm text-cyan-300 font-bold outline-none w-full"
                              />
                            </div>

                            {/* COMBOBOX CHỌN NHÓM TRỰC TIẾP KHI SỬA THIẾT BỊ (KHÔNG NHẬP CHỮ) */}
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">Chọn nhóm:</label>
                              <select
                                value={tempGroup}
                                onChange={(e) => setTempGroup(e.target.value)}
                                className="bg-slate-950 border border-cyan-500/80 px-2.5 py-1.5 rounded text-xs text-cyan-300 font-semibold outline-none w-full cursor-pointer focus:ring-1 focus:ring-cyan-400"
                              >
                                {allGroups.map((g) => (
                                  <option key={g.id || g.name} value={g.name}>
                                    📁 {g.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <button
                              onClick={(e) => { e.stopPropagation(); setMonitoredDevice(d); }}
                              className="font-bold text-base md:text-lg text-slate-200 text-left truncate block w-full hover:text-cyan-300"
                              title="Mở màn hình và log realtime"
                            >
                              {d.device_name || d.name}
                            </button>
                            <div className="flex items-center gap-1.5 mt-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setGroupFilter(d.group_name || 'Mặc định');
                                }}
                                className="text-[11px] px-2.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 font-medium flex items-center gap-1 transition"
                                title="Bấm để lọc thiết bị theo nhóm này"
                              >
                                📁 {d.group_name || 'Mặc định'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`text-[10px] md:text-xs px-2.5 py-1 rounded-full font-bold shrink-0 ${
                        d.status === 'ACTIVE'
                          ? 'bg-green-500/20 text-green-400'
                          : d.status === 'IDLE'
                          ? 'bg-yellow-500/20 text-yellow-400'
                          : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 mt-2 ml-6">
                    ID: {d.device_id} | Pin: {d.battery}%
                  </p>
                </div>

                <div onClick={(e) => e.stopPropagation()}>
                  {editingId === d.id ? (
                    <div className="flex gap-2 mt-2">
                      <button
                        onClick={() => handleSaveDevice(d.id)}
                        className="flex-1 py-1.5 bg-green-600 hover:bg-green-500 text-xs font-semibold rounded transition flex items-center justify-center gap-1 text-white"
                      >
                        <Check size={14} /> Lưu
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded transition flex items-center justify-center gap-1 text-slate-300"
                      >
                        <X size={14} /> Hủy
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        onClick={() => setMonitoredDevice(d)}
                        className="flex-1 py-2 bg-cyan-900/50 hover:bg-cyan-800 text-xs rounded border border-cyan-800 flex items-center justify-center gap-1 text-cyan-300"
                      >
                        <MonitorPlay size={14} /> Realtime
                      </button>
                      <button
                        onClick={() => handleStartEdit(d)}
                        className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-xs rounded border border-slate-700 transition flex items-center justify-center gap-1 text-slate-300"
                      >
                        <Edit2 size={13} /> Sửa
                      </button>
                      <button
                        onClick={() => handleDeleteDevice(d.id, d.device_name || d.name)}
                        className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs rounded transition"
                        title="Xóa thiết bị"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {monitoredDevice && <DeviceMonitor key={monitoredDevice.device_id} device={monitoredDevice} onClose={() => setMonitoredDevice(null)} />}
    </div>
  );
}
