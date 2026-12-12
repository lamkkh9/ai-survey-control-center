export const profileFields = [
  ['name', 'Tên hồ sơ demo', 'text', true],
  ['birthDate', 'Ngày sinh', 'date'],
  ['region', 'Khu vực', 'text', true],
  ['occupation', 'Nghề nghiệp'],
  ['income', 'Thu nhập'],
  ['family', 'Gia đình'],
  ['education', 'Trình độ học vấn'],
  ['device', 'Thiết bị'],
  ['vehicle', 'Phương tiện'],
  ['habits', 'Thói quen tiêu dùng'],
  ['confirmedInfo', 'Thông tin đã xác nhận'],
];

export function profileAge(birthDate, asOf) {
  if (!birthDate) return '—';
  const years = Number(asOf.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return years - Number(asOf.slice(5) < birthDate.slice(5));
}

export function validateProfile(value, asOf) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Hồ sơ phải là một đối tượng.');
  const allowed = new Set([...profileFields.map(([key]) => key), 'confirmed']);
  if (Object.keys(value).some((key) => !allowed.has(key))) throw new Error('Hồ sơ có trường ngoài định dạng demo.');
  const fields = {};
  for (const [key, label, , required] of profileFields) {
    const raw = value[key] ?? '';
    if (typeof raw !== 'string' || raw.trim().length > 160 || (required && !raw.trim())) {
      throw new Error(label + ' phải là văn bản hợp lệ, tối đa 160 ký tự.');
    }
    fields[key] = raw.trim();
  }
  if (fields.birthDate) {
    const date = fields.birthDate;
    const parsed = new Date(date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+parsed) ||
      parsed.toISOString().slice(0, 10) !== date || date < '1900-01-01' || date > asOf) {
      throw new Error('Ngày sinh phải hợp lệ và không sau ngày dữ liệu demo.');
    }
  }
  if (value.confirmed != null && typeof value.confirmed !== 'boolean') throw new Error('Trạng thái xác nhận phải là true hoặc false.');
  return { ...fields, confirmed: value.confirmed ?? false };
}

export function parseProfileFile(text, asOf) {
  const document = JSON.parse(text);
  if (document?.version !== 1 || !Array.isArray(document.profiles) ||
    document.profiles.length < 1 || document.profiles.length > 200) {
    throw new Error('Tệp JSON cần version 1 và từ 1 đến 200 hồ sơ.');
  }
  return document.profiles.map((profile, index) => {
    try {
      return validateProfile(profile, asOf);
    } catch (error) {
      throw new Error('Hồ sơ ' + (index + 1) + ' · ' + error.message);
    }
  });
}

export function exportProfileFile(profiles) {
  return JSON.stringify({
    version: 1,
    profiles: profiles.map((profile) => ({
      ...Object.fromEntries(profileFields.map(([key]) => [key, profile[key] ?? ''])),
      confirmed: profile.confirmed,
    })),
  }, null, 2);
}
