export const memoryTabs = [
  ['profile', 'Profile Memory'],
  ['session', 'Session Memory'],
  ['semantic', 'Semantic Memory'],
  ['knowledge', 'Knowledge Memory'],
];

export const memoryStatusLabels = { confirmed: 'Đã xác nhận', pending: 'Chờ kiểm tra', checked: 'Đã kiểm tra' };

export function selectMemory(store) {
  const profiles = store.profiles.flatMap((profile) => {
    const fields = [
      ['region', 'Khu vực', profile.region, profile.confirmed],
      ['device', 'Thiết bị', profile.device, profile.confirmed],
      ['confirmedInfo', 'Thông tin xác nhận', profile.confirmedInfo, profile.confirmed],
    ];
    return fields.filter(([, , value]) => value).map(([key, label, value, confirmed]) => ({
      id: profile.id + ':' + key, type: 'profile', title: profile.name + ' · ' + label,
      value, source: profile.id, confirmed,
    }));
  });
  const sessions = [...store.sessions].reverse().flatMap((session) => [
    {
      id: session.id + ':summary', type: 'session', title: session.id + ' · Tổng hợp',
      value: session.questions + ' câu đã phân tích · ' + session.deviceId,
      source: session.id, confirmed: session.status === 'completed',
    },
    ...(session.answers ?? []).map(({ questionId, answer }) => ({
      id: session.id + ':' + questionId, type: 'session', title: 'Câu trả lời · ' + questionId,
      value: answer, source: session.id, confirmed: session.status === 'completed',
    })),
  ]);
  const semantic = store.questions.slice(0, 4).map((question) => ({
    id: 'SEMANTIC-' + question.id, type: 'semantic', title: question.prompt,
    value: 'Câu chọn một · ' + question.options.join(' / '), source: 'Survey Simulator · ' + question.id, confirmed: false,
  }));
  const platformsById = new Map(store.platforms.map(({ id, name }) => [id, name]));
  const knowledge = store.surveys.map((survey) => ({
    id: 'KNOWLEDGE-' + survey.id, type: 'knowledge', title: survey.title,
    value: survey.duration + ' phút · ' + (platformsById.get(survey.platformId) ?? survey.platformId) + ' · ' + survey.reward,
    source: survey.id + ' · ' + survey.provider, confirmed: true,
  }));
  return [...profiles, ...sessions, ...semantic, ...knowledge].map((entry) => {
    const check = store.memoryChecks[entry.id];
    const checkedAt = check?.value === entry.value ? check.at : null;
    return { ...entry, checkedAt, status: checkedAt ? 'checked' : entry.confirmed ? 'confirmed' : 'pending' };
  });
}
