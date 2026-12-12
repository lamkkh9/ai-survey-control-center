const normalize = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export function filterDevices(devices, search = '', status = 'ALL', group = 'ALL') {
  const words = normalize(search).trim().split(/\s+/).filter(Boolean);
  return devices.filter((device) =>
    (status === 'ALL' || String(device.status || '').toUpperCase() === status) &&
    (group === 'ALL' || String(device.group_name || 'Mặc định') === group) &&
    words.every((word) => normalize([device.device_name, device.name, device.device_id, device.group_name].join(' ')).includes(word)));
}
