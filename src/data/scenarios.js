export const scenarioLimits = { nodes: 2000, edges: 2000, coordinate: 1000000, fileBytes: 8 * 1024 * 1024 };
export const scenarioTypes = {
  START: ['Start', 'Bắt đầu kịch bản', 'START'],
  READ_SCREEN: ['Read Screen', 'Đọc màn hình mẫu', 'UI'],
  DETECT_QUESTION: ['Detect Question', 'Nhận diện câu hỏi', 'UI'],
  LOAD_PROFILE: ['Load Profile', 'Đọc hồ sơ demo', 'SYSTEM'],
  LOAD_MEMORY: ['Load Memory', 'Đọc bộ nhớ phiên', 'SYSTEM'],
  AI_ANALYZE: ['AI Analyze', 'Tạo gợi ý mô phỏng', 'LOGIC'],
  VALIDATE: ['Validate', 'Kiểm tra dữ liệu mẫu', 'LOGIC'],
  USER_REVIEW: ['User Review', 'Chờ xác nhận thủ công', 'LOGIC'],
  EXECUTE_TEST_ACTION: ['Execute Test Action', 'Mô phỏng chọn đáp án', 'UI'],
  VERIFY: ['Verify', 'Kiểm tra kết quả mẫu', 'LOGIC'],
  NEXT_PAGE: ['Next Page', 'Mô phỏng chuyển trang', 'UI'],
  SAVE_SESSION: ['Save Session', 'Ghi kết quả vào nhật ký Dry Run', 'SYSTEM'],
  STOP: ['Stop', 'Kết thúc kịch bản', 'START'],
};

export const makeScenarioNode = (type, id, x, y) => ({
  id, type, x, y, title: scenarioTypes[type][0], desc: scenarioTypes[type][1], category: scenarioTypes[type][2],
});

const initialNodes = Object.keys(scenarioTypes).map((type, index) => {
  const row = Math.floor(index / 3);
  const col = row % 2 === 0 ? index % 3 : 2 - index % 3;
  return makeScenarioNode(type, 'node-' + (index + 1), 28 + col * 270, 28 + row * 155);
});

export const initialScenario = {
  name: 'Kiểm tra trải nghiệm ứng dụng',
  nodes: initialNodes,
  edges: initialNodes.slice(1).map((node, index) => ({ from: initialNodes[index].id, to: node.id })),
};

const validId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const boundedText = (value, limit) => typeof value === 'string' && value.length <= limit;
export function parseScenario(text) {
  const data = JSON.parse(text);
  if (data?.version !== 1 || !boundedText(data.name, 100) ||
      !Array.isArray(data.nodes) || data.nodes.length > scenarioLimits.nodes || !Array.isArray(data.edges) || data.edges.length > scenarioLimits.edges) {
    throw new Error('JSON cần version 1, tên kịch bản và tối đa 2.000 node và 2.000 đường nối.');
  }
  const ids = new Set();
  const nodes = data.nodes.map((node) => {
    if (!node || !validId(node.id) || ids.has(node.id) || !Object.hasOwn(scenarioTypes, node.type) ||
        !boundedText(node.title, 80) || typeof node.desc !== 'string' || node.desc.length > 240 ||
        ![node.x, node.y].every((position) => Number.isFinite(position) && position >= 0 && position <= scenarioLimits.coordinate)) {
      throw new Error('Node không hợp lệ hoặc có ID trùng.');
    }
    ids.add(node.id);
    return { ...makeScenarioNode(node.type, node.id, node.x, node.y), title: node.title, desc: node.desc };
  });
  const sources = new Set();
  const edges = data.edges.map((edge) => {
    if (!edge || !ids.has(edge.from) || !ids.has(edge.to) || sources.has(edge.from) || edge.from === edge.to) {
      throw new Error('Đường nối không hợp lệ hoặc một node có nhiều đường ra.');
    }
    sources.add(edge.from);
    return { from: edge.from, to: edge.to };
  });
  return { name: data.name.trim(), nodes, edges };
}

export function inspectScenario({ nodes, edges }) {
  const starts = nodes.filter(({ type }) => type === 'START');
  const stops = nodes.filter(({ type }) => type === 'STOP');
  const errors = [];
  if (starts.length !== 1) errors.push('Kịch bản cần đúng một node Start.');
  if (stops.length !== 1) errors.push('Kịch bản cần đúng một node Stop.');
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const next = new Map();
  for (const { from, to } of edges) {
    if (!byId.has(from) || !byId.has(to) || to === starts[0]?.id || byId.get(from)?.type === 'STOP' || next.has(from)) {
      errors.push('Có đường nối không hợp lệ.');
    }
    next.set(from, to);
  }
  const path = [];
  const visited = new Set();
  let current = starts[0]?.id;
  while (byId.has(current) && !visited.has(current)) {
    visited.add(current);
    const node = byId.get(current);
    path.push(node);
    if (node.type === 'STOP') break;
    current = next.get(current);
  }
  if (current && path.at(-1)?.type !== 'STOP' && visited.has(current)) errors.push('Kịch bản có vòng lặp.');
  if (path.at(-1)?.type !== 'STOP') errors.push('Luồng từ Start chưa đến Stop.');
  if (visited.size !== nodes.length) errors.push('Vẫn còn node ngoài luồng Start → Stop.');
  return { errors, path };
}

export function explainStep(type, { profile, question, device, session }) {
  const details = {
    START: 'Bắt đầu trên ' + device.name + ' (demo).',
    READ_SCREEN: 'Đã đọc màn hình khảo sát mẫu.',
    DETECT_QUESTION: question.prompt,
    LOAD_PROFILE: profile ? 'Đã đọc ' + profile.name + '.' : 'Kho demo chưa có hồ sơ.',
    LOAD_MEMORY: session ? session.id + ' · ' + session.questions + ' câu đã phân tích.' : 'Thiết bị chưa có lịch sử phiên.',
    AI_ANALYZE: 'Mock Provider gợi ý: ' + question.suggestion,
    VALIDATE: 'Gợi ý có trong lựa chọn của câu hỏi mẫu.',
    USER_REVIEW: 'Đã xác nhận tiếp tục Dry Run.',
    EXECUTE_TEST_ACTION: 'Mô phỏng chọn: ' + question.suggestion,
    VERIFY: 'Đã kiểm tra lựa chọn trong mô phỏng.',
    NEXT_PAGE: 'Mô phỏng chuyển sang câu tiếp theo.',
    SAVE_SESSION: 'Đã ghi kết quả bước vào nhật ký Dry Run.',
    STOP: 'Kết thúc Dry Run.',
  };
  return details[type];
}


