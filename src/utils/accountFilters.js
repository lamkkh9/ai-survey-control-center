export const accountAssignment = (account) => String(account.assignedDevice || account.assigned_device || '').trim();
export const isUnassignedAccount = (account) => ['', 'Chưa gán'].includes(accountAssignment(account));
export const filterAccounts = (accounts, devices, search, status, device, platform = 'ALL') => {
  const query = search.trim().toLowerCase();
  const target = devices.find((item) => item.device_id === device);
  return accounts.filter((account) => {
    const state = String(account.status || '').trim().toUpperCase();
    const assignment = accountAssignment(account);
    const plat = String(account.platform || 'TIKTOK').trim().toUpperCase();
    return (!query || String(account.username || '').toLowerCase().includes(query) || String(account.pass || account.password || '').toLowerCase().includes(query)) &&
      (status === 'ALL' || (status === 'LOCKED' ? ['DIE', 'BANNED'].includes(state) : status === 'EMPTY' ? !state : state === status)) &&
      (device === 'ALL' || (device === 'UNASSIGNED' ? isUnassignedAccount(account) : assignment === device || (target && assignment === (target.device_name || target.name)))) &&
      (platform === 'ALL' || plat === platform);
  });
};
export const distributionPreview = (accountCount, deviceIds) => deviceIds.map((device_id, index) => ({
  device_id, count: Math.floor(accountCount / deviceIds.length) + (index < accountCount % deviceIds.length ? 1 : 0),
}));
