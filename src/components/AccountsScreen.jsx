import React, { useState, useMemo, useEffect } from 'react';
import { PlusCircle, Search, Filter, Trash2, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { api, jsonBody } from '../utils/api';
import { filterAccounts, distributionPreview, accountAssignment } from '../utils/accountFilters';

export default function AccountsScreen({ devices = [], accounts = [], setAccounts, fetchAccounts }) {
  const [importInput, setImportInput] = useState('');
  const [importPlatform, setImportPlatform] = useState('TIKTOK');
  const [selectedIds, setSelectedIds] = useState([]);
  const [editingCell, setEditingCell] = useState({ id: null, field: null });
  const [inputText, setInputText] = useState('');
  const [isImportOpen, setIsImportOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [deviceFilter, setDeviceFilter] = useState('ALL');
  const [isDistributeOpen, setIsDistributeOpen] = useState(false);
  const [targetDeviceIds, setTargetDeviceIds] = useState([]);
  const [isDistributing, setIsDistributing] = useState(false);
  const [distributionError, setDistributionError] = useState('');
  const [assignmentNotice, setAssignmentNotice] = useState('');

  useEffect(() => {
    const valid = new Set(accounts.map((account) => account.id));
    setSelectedIds((ids) => ids.filter((id) => valid.has(id)));
  }, [accounts]);

  useEffect(() => {
    const valid = new Set(devices.map((device) => device.device_id));
    setTargetDeviceIds((ids) => ids.filter((id) => valid.has(id)));
  }, [devices]);

  const knownStatuses = ['LIVE', 'WRONG_USER', 'WRONG_PASS', 'WRONG_2FA', 'TOO_FREQUENT', 'DIE', 'BANNED'];
  const extraStatuses = [...new Set(accounts.map((account) => String(account.status || '').trim().toUpperCase()))].filter((status) => status && !knownStatuses.includes(status)).sort();
  const orphanDevices = [...new Set(accounts.map(accountAssignment))].filter((assigned) => assigned && assigned !== 'Chưa gán' && !devices.some((device) => assigned === device.device_id || assigned === (device.device_name || device.name)));
  const preview = distributionPreview(selectedIds.length, targetDeviceIds);

  const handleDistribute = async () => {
    if (isDistributing || !selectedIds.length || !targetDeviceIds.length) return;
    setIsDistributing(true); setDistributionError('');
    try {
      const options = jsonBody('POST', { account_ids: selectedIds, device_ids: targetDeviceIds });
      const key = sessionStorage.getItem('admin_api_key');
      if (key) options.headers['X-Admin-Key'] = key;
      const result = await api('/api/v1/account/distribute', options);
      setAssignmentNotice(`Đã chia đều ${result.assigned_count} tài khoản cho ${result.distribution.length} máy.`);
      setIsDistributeOpen(false); setSelectedIds([]);
      await fetchAccounts();
    } catch (error) { setDistributionError(error.message); }
    finally { setIsDistributing(false); }
  };

  const syncSaveAccounts = async (newAccs) => {
      await api('/api/v1/account/batch-import', jsonBody('POST', { accounts: newAccs }));
      await fetchAccounts();
  };

  const handleImport = async () => {
    if (!importInput.trim()) return;
    const lines = importInput.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);

    const newAccs = lines.map((line) => {
      const parts = line.split('|');
      return {
        username: parts[0] ? parts[0].trim() : '',
        pass: parts[1] ? parts[1].trim() : '',
        twoFA: parts[2] ? parts[2].trim() : '',
        platform: parts[3] ? parts[3].trim().toUpperCase() : importPlatform,
        assignedDevice: parts[4] ? parts[4].trim() : 'Chưa gán',
        status: 'LIVE',
      };
    });

    try {
      await syncSaveAccounts(newAccs);
    } catch (error) {
      alert(`Không lưu được tài khoản: ${error.message}`);
      return;
    }
    setImportInput('');
    setIsImportOpen(false);
    alert(`Đã Import và lưu thành công ${newAccs.length} tài khoản vào CSDL!`);
  };

  const filteredAccounts = useMemo(() => filterAccounts(accounts, devices, searchQuery, statusFilter, deviceFilter, platformFilter), [accounts, devices, searchQuery, statusFilter, deviceFilter, platformFilter]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const handleSelectAll = (e) => {
    const visible = new Set(filteredAccounts.map((account) => account.id));
    setSelectedIds((ids) => e.target.checked ? [...new Set([...ids, ...visible])] : ids.filter((id) => !visible.has(id)));
  };

  const handleSelectOne = (id) => {
    setSelectedIds(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  };

  const handleDoubleClick = (id, field, value) => {
    setEditingCell({ id, field });
    setInputText(value || '');
  };

  const handleSaveEdit = async (id, field) => {
    try {
      const payload = {};
      if (field === 'pass' || field === 'password') payload.password = inputText;
      else if (field === 'twoFA' || field === 'two_fa') payload.two_fa = inputText;
      else if (field === 'username') payload.username = inputText;
      else if (field === 'platform') payload.platform = inputText;
      else if (field === 'status') payload.status = inputText;
      else if (field === 'note') payload.note = inputText;
      else payload[field] = inputText;

      await api(`/api/v1/account/update/${id}`, jsonBody('PUT', payload));
      setEditingCell({ id: null, field: null });
      await fetchAccounts();
    } catch (error) { alert(`Không lưu được tài khoản: ${error.message}`); }
  };

  const handleDeviceChange = async (accId, newDeviceId) => {
    try {
      await api(`/api/v1/account/update/${accId}`, jsonBody('PUT', { assigned_device: newDeviceId }));
      await fetchAccounts();
    } catch (error) { alert(`Không gán được tài khoản: ${error.message}`); }
  };

  const handleStatusChange = async (accId, newStatus) => {
    try {
      await api(`/api/v1/account/update/${accId}`, jsonBody('PUT', { status: newStatus }));
      await fetchAccounts();
    } catch (error) { alert(`Không cập nhật được trạng thái: ${error.message}`); }
  };

  const handlePlatformChange = async (accId, newPlatform) => {
    try {
      await api(`/api/v1/account/update/${accId}`, jsonBody('PUT', { platform: newPlatform }));
      await fetchAccounts();
    } catch (error) { alert(`Không cập nhật được nền tảng: ${error.message}`); }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) {
      alert('Vui lòng chọn ít nhất 1 tài khoản để xóa!');
      return;
    }

    if (window.confirm(`Xóa vĩnh viễn ${selectedIds.length} tài khoản đã chọn khỏi CSDL Backend?`)) {
      try {
        await api('/api/v1/account/batch-delete', jsonBody('POST', { ids: selectedIds }));
          setSelectedIds([]);
          await fetchAccounts();
          alert(`Đã xóa vĩnh viễn ${selectedIds.length} tài khoản!`);
      } catch (err) {
        console.error('Delete error:', err);
        alert(`Không xóa được tài khoản: ${err.message}`);
      }
    }
  };

  const getPlatformBadge = (plat) => {
    const p = String(plat || 'TIKTOK').toUpperCase();
    if (p === 'FACEBOOK') return 'bg-blue-600/20 text-blue-400 border border-blue-500/30';
    if (p === 'ZALO') return 'bg-sky-500/20 text-sky-400 border border-sky-500/30';
    if (p === 'YOUTUBE') return 'bg-red-600/20 text-red-400 border border-red-500/30';
    if (p === 'INSTAGRAM') return 'bg-purple-600/20 text-purple-400 border border-purple-500/30';
    return 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30';
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
        <button
          onClick={() => setIsImportOpen(!isImportOpen)}
          className="w-full px-4 md:px-5 py-3 flex items-center justify-between hover:bg-slate-800/50 transition cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs md:text-sm font-semibold text-slate-200">
            <PlusCircle size={18} className="text-cyan-400" />
            <span>Thêm Tài Khoản Hàng Loạt (Import Đa Nền Tảng)</span>
          </div>
          {isImportOpen ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
        </button>

        {isImportOpen && (
          <div className="p-4 md:p-5 border-t border-slate-800 space-y-3 bg-slate-950/40">
            <div className="flex items-center gap-3">
              <label className="text-xs text-slate-400">Chọn Nền tảng mặc định:</label>
              <select
                value={importPlatform}
                onChange={(e) => setImportPlatform(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-xs px-3 py-1.5 rounded text-cyan-300 outline-none focus:border-cyan-500"
              >
                <option value="TIKTOK">TikTok</option>
                <option value="FACEBOOK">Facebook</option>
                <option value="ZALO">Zalo</option>
                <option value="YOUTUBE">YouTube</option>
                <option value="INSTAGRAM">Instagram</option>
                <option value="OTHER">Khác</option>
              </select>
              <span className="text-xs text-slate-500 italic">Định dạng: user|pass|2fa hoặc user|pass|2fa|platform</span>
            </div>
            <textarea
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              className="w-full h-28 p-3 bg-slate-950 border border-slate-800 rounded font-mono text-xs md:text-sm text-cyan-300 outline-none focus:border-cyan-500"
              placeholder="user1|pass1|2fa1&#10;user2|pass2|2fa2|FACEBOOK&#10;user3|pass3|2fa3|ZALO"
            />
            <button
              onClick={handleImport}
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-xs md:text-sm font-semibold rounded transition cursor-pointer text-white"
            >
              Xác Nhận Import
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
              placeholder="Tìm kiếm tài khoản..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 md:py-2 bg-slate-950 border border-slate-800 rounded text-xs md:text-sm text-slate-200 outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Filter size={16} className="text-slate-400 hidden sm:block" />
          
          <select
            aria-label="Lọc nền tảng"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-xs px-2.5 py-1.5 md:py-2 rounded text-cyan-300 outline-none focus:border-cyan-500"
          >
            <option value="ALL">Tất cả nền tảng</option>
            <option value="TIKTOK">TikTok</option>
            <option value="FACEBOOK">Facebook</option>
            <option value="ZALO">Zalo</option>
            <option value="YOUTUBE">YouTube</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="OTHER">Khác</option>
          </select>

          <select
            aria-label="Lọc trạng thái tài khoản"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-xs px-2.5 py-1.5 md:py-2 rounded text-slate-200 outline-none focus:border-cyan-500"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="LIVE">LIVE (Hoạt động)</option>
            <option value="WRONG_USER">WRONG_USER (Sai tài khoản)</option>
            <option value="WRONG_PASS">WRONG_PASS (Sai mật khẩu)</option>
            <option value="WRONG_2FA">WRONG_2FA (Sai 2FA)</option>
            <option value="TOO_FREQUENT">TOO_FREQUENT (Thử lại sau)</option>
            <option value="LOCKED">DIE / BANNED (Khóa)</option>
            <option value="EMPTY">Chưa có trạng thái</option>
            {extraStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>

          <select
            aria-label="Lọc máy được gán"
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-xs px-2.5 py-1.5 md:py-2 rounded text-slate-200 outline-none focus:border-cyan-500"
          >
            <option value="ALL">Tất cả máy</option>
            <option value="UNASSIGNED">Chưa gán</option>
            {devices.map((d) => (
              <option key={d.id} value={d.device_id || d.device_name || d.name}>
                {d.device_name || d.name || d.device_id} ({d.device_id})
              </option>
            ))}
            {orphanDevices.map((assigned) => <option key={assigned} value={assigned}>{assigned} (không còn trong danh sách máy)</option>)}
          </select>

          {selectedIds.length > 0 && (
            <select
              aria-label="Đổi trạng thái hàng loạt"
              defaultValue=""
              onChange={async (e) => {
                const newStatus = e.target.value;
                if (!newStatus) return;
                try {
                  await api('/api/v1/account/batch-update', jsonBody('POST', {
                    account_ids: selectedIds,
                    status: newStatus
                  }));
                  await fetchAccounts();
                  setAssignmentNotice(`Đã cập nhật trạng thái ${newStatus} cho ${selectedIds.length} tài khoản.`);
                } catch (err) {
                  alert(`Lỗi cập nhật hàng loạt: ${err.message}`);
                }
                e.target.value = '';
              }}
              className="bg-slate-950 border border-slate-700 text-cyan-300 text-xs px-2.5 py-1.5 md:py-2 rounded outline-none cursor-pointer"
            >
              <option value="" disabled>Đổi trạng thái ({selectedIds.length} Acc)...</option>
              <option value="LIVE">LIVE (Hoạt động)</option>
              <option value="WRONG_USER">WRONG_USER (Sai tài khoản)</option>
              <option value="WRONG_PASS">WRONG_PASS (Sai mật khẩu)</option>
              <option value="WRONG_2FA">WRONG_2FA (Sai 2FA)</option>
              <option value="TOO_FREQUENT">TOO_FREQUENT (Thử lại sau)</option>
              <option value="BANNED">BANNED (Bị khóa)</option>
              <option value="DIE">DIE (Chết)</option>
            </select>
          )}
          {selectedIds.length > 0 && (
            <button onClick={() => { setTargetDeviceIds([]); setDistributionError(''); setIsDistributeOpen(true); }} disabled={!devices.length} className="px-3 py-2 bg-cyan-600 disabled:opacity-40 text-white text-xs rounded">Chia đều {selectedIds.length} Acc</button>
          )}
          {selectedIds.length > 0 && (
            <button
              onClick={handleDeleteSelected}
              className="px-3 py-1.5 md:py-2 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded transition flex items-center gap-1.5 cursor-pointer shadow-lg animate-fade-in"
            >
              <Trash2 size={14} /> Xóa {selectedIds.length} Acc
            </button>
          )}
        </div>
      </div>

      <div className="p-4 md:p-5 bg-slate-900 rounded-xl border border-slate-800 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-xs md:text-md font-semibold text-slate-200">
            Danh Sách Tài Khoản ({filteredAccounts.length}/{accounts.length}) · Đã chọn {selectedIds.length}
          </h3>
          <span className="text-xs text-slate-500 italic hidden sm:inline">
            *Nhấp đúp chuột vào Username, Pass hoặc 2FA để chỉnh sửa trực tiếp
          </span>
        </div>
        {selectedIds.some((id) => !filteredAccounts.some((account) => account.id === id)) && <p className="text-xs text-amber-300">Có {selectedIds.filter((id) => !filteredAccounts.some((account) => account.id === id)).length} tài khoản đã chọn nằm ngoài bộ lọc hiện tại.</p>}
        {selectedIds.length > 0 && <button onClick={() => setSelectedIds([])} className="text-xs text-cyan-300 underline">Bỏ chọn tất cả</button>}
        {assignmentNotice && <p role="status" className="text-xs text-green-300">{assignmentNotice}</p>}

        {filteredAccounts.length === 0 ? (
          <p className="text-center py-6 text-slate-500 text-sm">Không tìm thấy tài khoản phù hợp với bộ lọc.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs md:text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
                  <th className="p-2.5 md:p-3 w-8 text-center">
                    <input
                      type="checkbox"
                      onChange={handleSelectAll}
                      aria-label="Chọn tất cả tài khoản đang hiển thị"
                      checked={filteredAccounts.length > 0 && filteredAccounts.every((account) => selectedSet.has(account.id))}
                      className="rounded accent-cyan-500 cursor-pointer"
                    />
                  </th>
                  <th className="p-2.5 md:p-3">Nền Tảng</th>
                  <th className="p-2.5 md:p-3">Username</th>
                  <th className="p-2.5 md:p-3">Mật khẩu</th>
                  <th className="p-2.5 md:p-3">2FA Secret</th>
                  <th className="p-2.5 md:p-3">Máy Được Gán</th>
                  <th className="p-2.5 md:p-3 text-center">Trạng Thái</th>
                  <th className="p-2.5 md:p-3 text-center">Login Lần Cuối</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredAccounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-slate-800/30">
                    <td className="p-2.5 md:p-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedSet.has(acc.id)}
                        aria-label={`Chọn tài khoản ${acc.username}`}
                        onChange={() => handleSelectOne(acc.id)}
                        className="rounded accent-cyan-500 cursor-pointer"
                      />
                    </td>
                    <td className="p-2.5 md:p-3">
                      <select
                        value={acc.platform || 'TIKTOK'}
                        onChange={(e) => handlePlatformChange(acc.id, e.target.value)}
                        aria-label={`Nền tảng tài khoản ${acc.username}`}
                        className={`text-[10px] md:text-xs px-2 py-0.5 rounded font-bold uppercase cursor-pointer outline-none ${getPlatformBadge(acc.platform)}`}
                      >
                        <option value="TIKTOK" className="bg-slate-900 text-cyan-300">TIKTOK</option>
                        <option value="FACEBOOK" className="bg-slate-900 text-blue-400">FACEBOOK</option>
                        <option value="ZALO" className="bg-slate-900 text-sky-400">ZALO</option>
                        <option value="YOUTUBE" className="bg-slate-900 text-red-400">YOUTUBE</option>
                        <option value="INSTAGRAM" className="bg-slate-900 text-purple-400">INSTAGRAM</option>
                        <option value="OTHER" className="bg-slate-900 text-slate-300">OTHER</option>
                      </select>
                    </td>
                    <td
                      className="p-2.5 md:p-3 font-mono font-bold text-cyan-400 cursor-pointer hover:bg-slate-800/60 rounded transition"
                      onDoubleClick={() => handleDoubleClick(acc.id, 'username', acc.username)}
                      title="Nhấp đúp để đổi username"
                    >
                      {editingCell.id === acc.id && editingCell.field === 'username' ? (
                        <input
                          type="text"
                          value={inputText}
                          onChange={(e) => setInputText(e.target.value)}
                          onBlur={() => handleSaveEdit(acc.id, 'username')}
                          onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(acc.id, 'username')}
                          autoFocus
                          className="bg-slate-950 border border-cyan-500 px-2 py-0.5 rounded text-xs outline-none text-cyan-300 w-full"
                        />
                      ) : (
                        acc.username
                      )}
                    </td>
                    
                    <td
                      className="p-2.5 md:p-3 font-mono text-slate-400 cursor-pointer hover:bg-slate-800/60 rounded transition"
                      onDoubleClick={() => handleDoubleClick(acc.id, 'pass', acc.pass || acc.password)}
                    >
                      {editingCell.id === acc.id && editingCell.field === 'pass' ? (
                        <input
                          type="text"
                          value={inputText}
                          onChange={(e) => setInputText(e.target.value)}
                          onBlur={() => handleSaveEdit(acc.id, 'pass')}
                          onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(acc.id, 'pass')}
                          autoFocus
                          className="bg-slate-950 border border-cyan-500 px-2 py-0.5 rounded text-xs outline-none text-cyan-300 w-full"
                        />
                      ) : (
                        acc.pass || acc.password || <span className="text-slate-600 italic">Trống</span>
                      )}
                    </td>

                    <td
                      className="p-2.5 md:p-3 font-mono text-slate-400 cursor-pointer hover:bg-slate-800/60 rounded transition"
                      onDoubleClick={() => handleDoubleClick(acc.id, 'twoFA', acc.twoFA || acc.two_fa)}
                    >
                      {editingCell.id === acc.id && editingCell.field === 'twoFA' ? (
                        <input
                          type="text"
                          value={inputText}
                          onChange={(e) => setInputText(e.target.value)}
                          onBlur={() => handleSaveEdit(acc.id, 'twoFA')}
                          onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(acc.id, 'twoFA')}
                          autoFocus
                          className="bg-slate-950 border border-cyan-500 px-2 py-0.5 rounded text-xs outline-none text-cyan-300 w-full"
                        />
                      ) : (
                        acc.twoFA || acc.two_fa || <span className="text-slate-600 italic">Trống</span>
                      )}
                    </td>

                    <td className="p-2.5 md:p-3">
                      <select
                        value={devices.find((device) => device.device_id === accountAssignment(acc) || (device.device_name || device.name) === accountAssignment(acc))?.device_id || accountAssignment(acc) || 'Chưa gán'}
                        onChange={(e) => handleDeviceChange(acc.id, e.target.value)}
                        className="bg-slate-950 border border-slate-800 text-xs px-2 py-1 rounded text-slate-300 outline-none focus:border-cyan-500 cursor-pointer w-full max-w-[140px]"
                      >
                        <option value="Chưa gán">Chưa gán</option>
                        {accountAssignment(acc) && accountAssignment(acc) !== 'Chưa gán' && !devices.some((device) => device.device_id === accountAssignment(acc) || (device.device_name || device.name) === accountAssignment(acc)) && <option value={accountAssignment(acc)}>{accountAssignment(acc)} (máy cũ)</option>}
                        {devices.map((d) => (
                          <option key={d.id} value={d.device_id || d.device_name || d.name}>
                            {d.device_name || d.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="p-2.5 md:p-3 text-center">
                      <select
                        value={acc.status || 'LIVE'}
                        onChange={(e) => handleStatusChange(acc.id, e.target.value)}
                        aria-label={`Trạng thái tài khoản ${acc.username}`}
                        className={`text-[10px] md:text-xs px-2 py-1 rounded font-bold outline-none cursor-pointer border ${
                          acc.status === 'LIVE'
                            ? 'bg-green-500/20 text-green-400 border-green-500/30'
                            : acc.status === 'TOO_FREQUENT'
                            ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
                            : acc.status === 'WRONG_USER' || acc.status === 'WRONG_PASS' || acc.status === 'WRONG_2FA'
                            ? 'bg-orange-500/20 text-orange-400 border-orange-500/30'
                            : 'bg-red-500/20 text-red-400 border-red-500/30'
                        }`}
                      >
                        <option value="LIVE" className="bg-slate-900 text-green-400">LIVE</option>
                        <option value="WRONG_USER" className="bg-slate-900 text-orange-400">WRONG_USER</option>
                        <option value="WRONG_PASS" className="bg-slate-900 text-orange-400">WRONG_PASS</option>
                        <option value="WRONG_2FA" className="bg-slate-900 text-orange-400">WRONG_2FA</option>
                        <option value="TOO_FREQUENT" className="bg-slate-900 text-yellow-400">TOO_FREQUENT</option>
                        <option value="BANNED" className="bg-slate-900 text-red-400">BANNED</option>
                        <option value="DIE" className="bg-slate-900 text-red-400">DIE</option>
                        {extraStatuses.map((st) => (
                          <option key={st} value={st} className="bg-slate-900 text-slate-300">{st}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2.5 md:p-3 text-center text-[11px] text-slate-300 whitespace-nowrap">
                      {acc.last_login ? (
                        <span className="text-cyan-400 font-mono font-medium">{acc.last_login}</span>
                      ) : (
                        <span className="text-slate-500 italic">Chưa login</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {isDistributeOpen && <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
        <div role="dialog" aria-modal="true" aria-label="Chia đều tài khoản" className="w-full max-w-lg max-h-[85vh] overflow-auto rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-4">
          <h3 className="font-bold text-slate-100">Chia đều {selectedIds.length} tài khoản đã chọn</h3>
          <p className="text-xs text-slate-400">Chọn máy nhận tài khoản. Chỉ đổi máy gán của các tài khoản đã chọn; chênh lệch mỗi máy tối đa 1 tài khoản. Tài khoản đang có trên máy nhưng không được chọn sẽ giữ nguyên.</p>
          <div className="flex gap-3 text-xs"><button disabled={isDistributing} onClick={() => setTargetDeviceIds(devices.map((device) => device.device_id).filter(Boolean))} className="text-cyan-300 underline">Chọn tất cả máy</button><button disabled={isDistributing} onClick={() => setTargetDeviceIds([])} className="text-slate-400 underline">Bỏ chọn máy</button></div>
          <div className="space-y-2">
            {devices.filter((device) => device.device_id).map((device) => <label key={device.device_id} className="flex gap-3 items-center p-2 rounded bg-slate-950 text-sm text-slate-200">
              <input type="checkbox" disabled={isDistributing} checked={targetDeviceIds.includes(device.device_id)} onChange={(event) => setTargetDeviceIds((ids) => event.target.checked ? [...ids, device.device_id] : ids.filter((id) => id !== device.device_id))} />
              <span>{device.device_name || device.name || device.device_id} <span className="text-xs text-slate-500">({device.device_id})</span></span>
              <span className="ml-auto text-cyan-300">{preview.find((row) => row.device_id === device.device_id)?.count ?? '—'} acc</span>
            </label>)}
          </div>
          <p className="text-xs text-slate-400">Đã chọn {targetDeviceIds.length} máy · tổng {selectedIds.length} tài khoản.</p>
          {distributionError && <p role="alert" className="text-sm text-red-300">{distributionError}</p>}
          <div className="flex justify-end gap-2"><button disabled={isDistributing} onClick={() => setIsDistributeOpen(false)} className="px-3 py-2 text-sm bg-slate-800 rounded">Hủy</button><button onClick={handleDistribute} disabled={isDistributing || !targetDeviceIds.length || !selectedIds.length} className="px-3 py-2 text-sm bg-cyan-600 disabled:opacity-40 rounded text-white">{isDistributing ? 'Đang chia…' : 'Xác nhận chia đều'}</button></div>
        </div>
      </div>}
    </div>
  );
}
