#!/usr/bin/env node
// Sinh tài liệu quy chuẩn web ↔ app TỪ CHÍNH App.jsx, để luôn khớp với code.
//   node tools/gen-contract.mjs <đường dẫn App.jsx> [thư mục xuất] [--stub-lucide]
// Cần: esbuild (đã có sẵn nếu dùng Vite). Biến môi trường ESBUILD_PATH để chỉ đường dẫn esbuild khác.
// Xuất: SCENARIO_CONTRACT.md · scenario.schema.json · scenario-test-vectors.json
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const stubLucide = process.argv.includes('--stub-lucide');
const srcPath = path.resolve(args[0] || 'src/App.jsx');
const outDir = path.resolve(args[1] || '.');
const esbuild = require(process.env.ESBUILD_PATH || 'esbuild');

// ---------- 1. nạp App.jsx (xuất mọi const/function cấp module để đọc) ----------
const src = fs.readFileSync(srcPath, 'utf8');
const names = [...new Set([...src.matchAll(/^(?:const|function) ([A-Za-z_][A-Za-z0-9_]*)/gm)].map((m) => m[1]))].filter((n) => n !== 'App');
const entry = path.join(path.dirname(srcPath), '.contract-entry.jsx');
const bundle = path.join(outDir, '.contract-bundle.cjs');
const tmpFiles = [entry, bundle];
let A;
try {
  fs.writeFileSync(entry, `${src}\nexport { ${names.join(', ')} };\n`);
  const alias = {};
  if (stubLucide) {
    const icons = (/import\s*\{([^}]*)\}\s*from\s*'lucide-react'/.exec(src) || [, ''])[1].split(',').map((s) => s.trim()).filter(Boolean);
    const stub = path.join(os.tmpdir(), 'lucide-stub.cjs');
    fs.writeFileSync(stub, `const C = () => null;\n${icons.map((i) => `exports.${i} = C;`).join('\n')}\n`);
    alias['lucide-react'] = stub;
    tmpFiles.push(stub);
  }
  esbuild.buildSync({
    entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: bundle, loader: { '.jsx': 'jsx' }, logLevel: 'error',
    external: ['react', 'react-dom', ...(stubLucide ? [] : ['lucide-react'])], alias,
  });
  A = require(bundle);
} finally {
  tmpFiles.forEach((f) => { try { fs.unlinkSync(f); } catch { /* bỏ qua */ } });
}

const j = (v) => JSON.stringify(v);
const sortIds = (s) => [...s].sort();
const attempt = (fn) => { try { return { value: fn() }; } catch (e) { return { error: e.message }; } };
const lib = new Map(A.ACTION_LIBRARY.map((a) => [a.type, a]));
const cardTypes = [...new Set([...A.ACTION_LIBRARY.map((a) => a.type)])];
const portsOf = (t) => A.getOutPorts(t);
const kindOf = (t, key) => (A.CARD_FORM_SCHEMA[t].fields.find((f) => f.key === key) || {}).kind;
const fieldExplanation = (f, defaults) => {
  const label = typeof f.label === 'function' ? f.label(defaults) : f.label;
  const hint = typeof f.hint === 'function' ? f.hint(defaults) : f.hint;
  const options = f.options?.map((option) => `${option.id}: ${option.label}`).join('; ');
  return [label, hint, options].filter(Boolean).join('. ');
};
const mdCell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`)].join('\n');

// ---------- 2. JSON Schema ----------
const waitDef = { type: 'object', required: ['min', 'max', 'random'], properties: { min: { type: 'string' }, max: { type: 'string' }, random: { type: 'boolean' } } };
const defs = {
  wait: waitDef,
  locator: { type: 'object', required: ['kind', 'value'], properties: { kind: { enum: [...A.LOCATOR_KINDS.map((k) => k.id), ...(A.LEGACY_LOCATOR_KINDS || [])] }, value: { type: 'string' } } },
  point: { type: 'object', required: ['x', 'y'], properties: { x: { type: 'string' }, y: { type: 'string' } } },
  area: { type: 'object', required: ['x1', 'y1', 'x2', 'y2'], properties: { x1: { type: 'string' }, y1: { type: 'string' }, x2: { type: 'string' }, y2: { type: 'string' } } },
  range: { type: 'object', required: ['min', 'max'], properties: { min: { type: 'string' }, max: { type: 'string' } } },
  condition: { type: 'object', required: ['left', 'op', 'right'], properties: { left: { type: 'string' }, op: { enum: A.COMPARE_OPS.map((o) => o.id) }, right: { type: 'string' } } },
  conditionGroup: { type: 'object', required: ['conditions', 'joinOp'], properties: { conditions: { type: 'array', minItems: 1, items: { $ref: '#/definitions/condition' } }, joinOp: { enum: ['AND', 'OR'] } } },
  extractRow: { type: 'object', required: ['path', 'targetVar'], properties: { path: { type: 'string' }, targetVar: { type: 'string' }, condition: { $ref: '#/definitions/conditionGroup' } } },
};
const propFor = (t, key, def) => {
  if (key === 'waitBefore' || key === 'waitAfter') return { $ref: '#/definitions/wait' };
  if (key === 'joinOp') return { enum: ['AND', 'OR'] };
  if (key === 'conditions') return { type: 'array', minItems: 1, items: { $ref: '#/definitions/condition' } };
  const f = A.CARD_FORM_SCHEMA[t].fields.find((x) => x.key === key);
  switch (f && f.kind) {
    case 'select': return { type: 'string', enum: f.options.map((o) => o.id) };
    case 'checkbox': return { type: 'boolean' };
    case 'locator': return { $ref: '#/definitions/locator' };
    case 'point': return { $ref: '#/definitions/point' };
    case 'area': return { $ref: '#/definitions/area' };
    case 'range': return { $ref: '#/definitions/range' };
    case 'multicheck': return { type: 'array', items: { type: 'string' } };
    case 'splitFields': return { type: 'array', items: { type: 'object', required: ['varName'], properties: { varName: { type: 'string' } } } };
    case 'extractList': return { type: 'array', items: { $ref: '#/definitions/extractRow' } };
    case 'headers': return { type: 'array', items: { type: 'object', required: ['name', 'value'], properties: { name: { type: 'string' }, value: { type: 'string' } } } };
    default: return { type: typeof def === 'boolean' ? 'boolean' : 'string' };
  }
};
const allOf = [];
cardTypes.forEach((t) => {
  const d = A.buildDefaultConfig(t);
  const properties = {};
  Object.keys(d).forEach((k) => {
    properties[k] = propFor(t, k, d[k]);
    const explanation = fieldExplanation(A.CARD_FORM_SCHEMA[t].fields.find((f) => f.key === k) || {}, d);
    if (explanation) properties[k].description = explanation;
  });
  const required = Object.keys(d).filter((k) => k === 'waitBefore' || k === 'waitAfter' || A.CARD_FORM_SCHEMA[t].fields.some((f) => f.key === k && f.required === true && !f.show));
  defs[`config_${t}`] = { type: 'object', required, properties };
  allOf.push({ if: { properties: { type: { const: t } }, required: ['type'] }, then: { required: ['config'], properties: { config: { $ref: `#/definitions/config_${t}` } } } });
});
const schema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: `Tài liệu kịch bản (schemaVersion ${A.SCENARIO_SCHEMA_VERSION})`,
  description: 'Tự sinh từ App.jsx bởi tools/gen-contract.mjs. Điều kiện hiển thị (show) và bắt buộc có điều kiện được mô tả ở SCENARIO_CONTRACT.md, không biểu diễn ở đây.',
  type: 'object',
  required: ['schemaVersion', 'name', 'nodes', 'edges', 'variables'],
  properties: {
    schemaVersion: { type: 'integer', minimum: 2, maximum: A.SCENARIO_SCHEMA_VERSION },
    id: { type: ['string', 'number', 'null'] },
    name: { type: 'string', minLength: 1 },
    updatedAt: { type: 'string' },
    nodes: { type: 'array', items: { type: 'object', required: ['id', 'type'], properties: { id: { type: 'string' }, type: { enum: ['START', ...cardTypes] }, category: { type: 'string' }, title: { type: 'string' }, desc: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' } }, allOf } },
    edges: { type: 'array', items: { type: 'object', required: ['id', 'from', 'fromPort', 'to'], properties: { id: { type: 'string' }, from: { type: 'string' }, fromPort: { enum: Object.keys(A.PORT_DEFS).filter((p) => p !== 'IN') }, to: { type: 'string' } } } },
    variables: { type: 'array', items: { type: 'object', required: ['name', 'type', 'value'], properties: { name: { type: 'string', pattern: '^(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+$' }, type: { type: 'string' }, value: { type: 'string' } } } },
  },
  definitions: defs,
};

// ---------- 3. Test vectors ----------
const V = {};
const vars1 = { id: '7', package: 'com.x', empty: null, name: 'bob', coin: '5' };
V.interpolate = [
  ['am start -d "https://t/video/{{id}}" {{package}}'], ['{"a":1}'], ['{"a":{"b":1}}'], ['{"user":"{{name}}","coin":{{coin}}}'], ['video/{id}'],
  ['x {{khong_co}} y'], ['{{ id }}'], ['user_{{id}}'], ['a {{empty}}'], ['{{id}}{{id}}'],
].map(([text]) => ({ text, vars: vars1, ...(() => { const r = attempt(() => A.interpolate(text, vars1)); return r.error ? { error: r.error } : { expect: r.value }; })() }));
const cnt = [
  ['n', null, '=', 'abc'], ['n', null, '+', '1'], ['n', '5', '+', '3'], ['n', 'abc', '+', '123'], ['n', null, '-', '2'], ['n', '6', '*', '7'], ['n', '7', '/', '2'],
  ['n', '0.1', '+', '0.2'], ['n', '7', '/', '0'], ['score', 'abc', '*', '2'], ['n', '5', '-', 'x'], ['n', '', '+', 'abc'], ['n', '-3', '*', '-2'],
];
V.counter = cnt.map(([name, current, op, value]) => ({ name, current, op, value, ...(() => { const r = attempt(() => A.applyCounterOp(name, current === null ? undefined : current, op, value)); return r.error ? { error: r.error } : { expect: r.value }; })() }));
const cmp = [['9', '<', '10'], ['a9', '<', 'a10'], ['1.0', '==', '1'], ['hello world', 'contains', 'lo w'], ['abc', 'startsWith', 'ab'], ['abc', 'endsWith', 'ab'], ['a', '!=', 'b'], ['10', '>=', '10'], ['', '==', ''], ['2', '>', '10'], ['abc', '<', 'abd']];
V.compare = cmp.map(([left, op, right]) => ({ left, op, right, expect: A.compareValues(left, op, right) }));
const cs = [{ left: '{{n}}', op: '>=', right: '3' }, { left: '{{s}}', op: 'contains', right: 'ok' }];
V.conditions = [{ n: 3, s: 'ok!' }, { n: 2, s: 'ok!' }, { n: 3 }].flatMap((vars) => ['AND', 'OR'].map((joinOp) => ({ conditions: cs, joinOp, vars, ...(() => { const r = attempt(() => A.evaluateConditions(cs, joinOp, vars)); return r.error ? { error: r.error } : { expect: r.value }; })() })));
V.splitLine = [['user1||2faa', '|', ['user', 'pass', 'two_fa']], ['|a|b', '|', ['user', 'pass', 'two_fa']], ['a|b|', '|', ['user', 'pass', 'two_fa']], ['a', '|', ['user', 'pass', 'two_fa']], [' a | b | c ', '|', ['user', 'pass', 'two_fa']], ['a b c', ' ', ['user', 'pass', 'two_fa']], ['a|b|c|d', '|', ['x', 'y']]]
  .map(([line, delimiter, names]) => ({ line, delimiter, names, expect: A.splitLine(line, delimiter, names) }));
V.splitLines = ['a|b\n\nc|d\r\n  \n', '', '\n\n', 'x'].map((source) => ({ source, expect: A.getSplitLines(source) }));
V.splitCharacters = [['ABCDE', '1'], ['ABCDE', '2'], ['ABCDE', '3'], ['ABCDE', '4'], ['ABCDE', '9'],
  ['', '2'], ['Đặng🙂字', '1'], ['A🙂B🙂C', '2'], [' A\nB ', '2'], ['a\u0301b', '1'],
  ['abc', '0'], ['abc', '-1'], ['abc', '1.5'], ['abc', '100001'], ['abc', ''], ['abc', 'two']]
  .map(([source, chunkSize]) => ({ source, chunkSize, ...(() => {
    const result = attempt(() => A.splitCharacters(source, chunkSize));
    return result.error ? { error: result.error } : { expect: result.value };
  })() }));
const RESP = { status: 'success', total_accounts: 50, settings: { watch_time_min: 3 }, accounts: [{ id: 3, username: 'user_a', password: 'pass_a', two_fa: 'AAAA', status: 'TOO_FREQUENT' }, { id: 24, username: 'user_b', password: 'pass_b', two_fa: 'BBBB', status: 'LIVE' }], nothing: null, flag: true };
V.path = ['status', 'total_accounts', 'settings', 'settings.watch_time_min', 'accounts[1].username', 'accounts[9].username', 'accounts.username', 'nothing', 'flag', 'khong.co', 'accounts', 'accounts[0]'].map((p) => ({ json: RESP, path: p, expect: A.stringifyExtracted(A.getByPath(RESP, p)) }));
V.pathSyntax = ['a', 'a.b', 'a[0]', 'a[0].b', '[0]', '[0][1]', 'a.b[2].c', '', 'a..b', 'a[', 'a[x]', '.a', 'a b', 'a.'].map((p) => ({ path: p, valid: A.isValidPath(p) }));
const liveCond = { conditions: [{ left: '{{acc_status}}', op: '==', right: 'LIVE' }], joinOp: 'AND' };
const rowsAcc = [{ path: '[{{i}}].status', targetVar: 'acc_status', condition: liveCond }, { path: '[{{i}}].username', targetVar: 'user' }, { path: '[{{i}}].password', targetVar: 'pass' }, { path: '[{{i}}].two_fa', targetVar: 'two_fa' }];
V.extract = [
  { json: RESP, rows: [{ path: 'accounts', targetVar: 'accounts' }, { path: 'total_accounts', targetVar: 'total' }, { path: 'khong.co', targetVar: 'nothing' }], vars: {} },
  ...[0, 1, 2].map((i) => ({ json: RESP.accounts, rows: rowsAcc, vars: { i: String(i), acc_status: '', user: '', pass: '', two_fa: '' } })),
  { json: RESP.accounts, rows: [{ path: '[0].status', targetVar: 's', condition: { conditions: [{ left: '{{s}}', op: '==', right: 'LIVE' }, { left: '{{s}}', op: 'contains', right: 'FREQ' }], joinOp: 'OR' } }, { path: '[0].id', targetVar: 'id' }], vars: {} },
].map((v) => ({ ...v, expect: A.runExtract(v.json, v.rows, v.vars) }));
const accountsText = JSON.stringify(RESP.accounts);
V.parseJson = [
  { source: '{{accounts}}', vars: { accounts: accountsText, i: '1', acc_status: '', user: '', pass: '', two_fa: '' } },
  { source: '{{accounts}}', vars: { accounts: '{hỏng', i: '0', user: 'giữ' } },
  { source: '[1,2', vars: {} },
].map((c) => { const cfg = { source: c.source, extract: rowsAcc }; const r = A.runParseJson(cfg, c.vars); return { config: cfg, vars: c.vars, expectPort: r.port, expectVars: r.port === 'TRUE' ? r.vars : c.vars }; });
const httpCfg = { url: 'https://api.example.com/video/{{id}}', method: 'POST', headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }, { name: '', value: 'bỏ' }], body: '{"user":"{{name}}","coin":{{coin}},"meta":{"a":1}}', timeoutMs: '10000' };
V.httpRequest = [{ config: httpCfg, vars: { id: '7', token: 'T', name: 'bob', coin: '5' } }, { config: { ...httpCfg, method: 'GET' }, vars: { id: '7', token: 'T', name: 'bob', coin: '5' } }]
  .map((c) => ({ ...c, expect: JSON.parse(JSON.stringify(A.buildHttpRequest(c.config, c.vars))) }));
V.varSyntaxUpgrade = [['am start {package} -d {"a":1} {x} {id}'], ['{{id}} {id}'], ['Text: "{PASSWORD}"'], ['{ id }'], ['{id}}']].map(([text]) => ({ text, knownVariables: ['id', 'package', 'PASSWORD'], expect: A.upgradeVarText(text, new Set(['id', 'package', 'PASSWORD'])) }));

// vòng lặp
const N = (id, type) => ({ id, type });
let eid = 0;
const E = (from, fromPort, to) => ({ id: `e${++eid}`, from, fromPort, to });
const loopCases = (() => {
  const S = N('S', 'START');
  const mk = (name, nodes, edges) => { const r = A.analyzeLoops(nodes, edges); return { name, nodes, edges, expect: { bodies: Object.fromEntries([...r.bodies].map(([k, v]) => [k, sortIds(v)])), backEdges: sortIds(r.backEdges), exitEdges: sortIds(r.exitEdges), intrusions: r.intrusions.map((i) => ({ edge: i.edge.id, loop: i.loopId })), openLoops: r.openLoops } }; };
  const out = [];
  eid = 0; out.push(mk('đơn giản', [S, N('A', 'LOOP_FOR'), N('p', 'KEY_HOME'), N('q', 'KEY_BACK'), N('r', 'KEY_HOME')], [E('S', 'TRUE', 'A'), E('A', 'LAP', 'p'), E('p', 'TRUE', 'q'), E('q', 'TRUE', 'A'), E('A', 'XONG', 'r')]));
  eid = 0; out.push(mk('thoát bằng rẽ nhánh', [S, N('A', 'LOOP_FOR'), N('chk', 'IF_COMPARE'), N('q', 'KEY_BACK'), N('out', 'KEY_HOME'), N('end', 'KEY_HOME')], [E('S', 'TRUE', 'A'), E('A', 'LAP', 'chk'), E('chk', 'TRUE', 'out'), E('chk', 'FALSE', 'q'), E('q', 'TRUE', 'A'), E('A', 'XONG', 'end'), E('out', 'TRUE', 'end')]));
  eid = 0; out.push(mk('bỏ qua vòng này', [S, N('A', 'LOOP_FOR'), N('chk', 'IF_COMPARE'), N('work', 'KEY_BACK')], [E('S', 'TRUE', 'A'), E('A', 'LAP', 'chk'), E('chk', 'TRUE', 'A'), E('chk', 'FALSE', 'work'), E('work', 'TRUE', 'A')]));
  eid = 0; out.push(mk('dây từ ngoài vào giữa thân', [S, N('A', 'LOOP_FOR'), N('p', 'KEY_HOME'), N('q', 'KEY_BACK'), N('r', 'KEY_HOME')], [E('S', 'TRUE', 'A'), E('A', 'LAP', 'p'), E('p', 'TRUE', 'q'), E('q', 'TRUE', 'A'), E('A', 'XONG', 'r'), E('r', 'TRUE', 'q')]));
  const nest = [S, N('A', 'LOOP_FOR'), N('B', 'LOOP_WHILE'), N('x', 'IF_COMPARE'), N('y', 'KEY_HOME'), N('z', 'KEY_BACK'), N('end', 'KEY_HOME')];
  eid = 0; out.push(mk('lồng nhau, thoát cả hai vòng', nest, [E('S', 'TRUE', 'A'), E('A', 'LAP', 'B'), E('B', 'LAP', 'x'), E('x', 'TRUE', 'B'), E('x', 'FALSE', 'z'), E('B', 'XONG', 'y'), E('y', 'TRUE', 'A'), E('z', 'TRUE', 'end'), E('A', 'XONG', 'end')]));
  eid = 0; out.push(mk('lồng nhau, thoát vòng trong rồi tiếp vòng ngoài', nest, [E('S', 'TRUE', 'A'), E('A', 'LAP', 'B'), E('B', 'LAP', 'x'), E('x', 'TRUE', 'B'), E('x', 'FALSE', 'z'), E('B', 'XONG', 'y'), E('y', 'TRUE', 'A'), E('z', 'TRUE', 'y'), E('A', 'XONG', 'end')]));
  eid = 0; out.push(mk('thân không quay lại', [S, N('A', 'LOOP_FOR'), N('p', 'KEY_HOME'), N('end', 'KEY_BACK')], [E('S', 'TRUE', 'A'), E('A', 'LAP', 'p'), E('p', 'TRUE', 'end'), E('A', 'XONG', 'end')]));
  return out;
})();
V.loops = loopCases;

// vuốt ngẫu nhiên: giới hạn theo kích thước màn hình (kiểm chứng bằng lấy mẫu)
const m = A.SWIPE_SAFE_MARGIN; const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
V.swipeRandom = { note: 'Mọi điểm (x,y) làm tròn nguyên; sai số làm tròn ±1. "start/end" là tọa độ trên TRỤC vuốt, "cross" là trục còn lại.', cases: [] };
[[1080, 2400], [720, 1280], [1440, 3200]].forEach(([W, H]) => ['up', 'down', 'left', 'right'].forEach((direction) => {
  const vertical = direction === 'up' || direction === 'down';
  const [size, lo, hi, sizeC, loC, hiC] = vertical ? [H, H * m.y, H * (1 - m.y), W, W * m.x, W * (1 - m.x)] : [W, W * m.x, W * (1 - m.x), H, H * m.y, H * (1 - m.y)];
  const positive = direction === 'down' || direction === 'right';
  const zone = size * A.SWIPE_START_ZONE;
  const sMin = positive ? lo : Math.max(lo, size - zone); const sMax = positive ? Math.min(hi, zone) : hi;
  const eOf = (s) => clamp(s + (positive ? 1 : -1) * size * A.SWIPE_LENGTH_RATIO, lo, hi);
  const c = { screen: { W, H }, direction, axis: vertical ? 'y' : 'x', start: { min: sMin, max: sMax }, end: { min: Math.min(eOf(sMin), eOf(sMax)), max: Math.max(eOf(sMin), eOf(sMax)) }, cross: { min: loC, max: hiC }, maxCrossDrift: sizeC * A.SWIPE_CROSS_JITTER, length: size * A.SWIPE_LENGTH_RATIO };
  for (let i = 0; i < 4000; i++) {
    const r = A.computeRandomSwipe(W, H, direction);
    const [s, e, cs0, ce] = vertical ? [r.from.y, r.to.y, r.from.x, r.to.x] : [r.from.x, r.to.x, r.from.y, r.to.y];
    const ok = s >= c.start.min - 1 && s <= c.start.max + 1 && e >= c.end.min - 1 && e <= c.end.max + 1 && cs0 >= loC - 1 && cs0 <= hiC + 1 && ce >= loC - 1 && ce <= hiC + 1 && Math.abs(ce - cs0) <= c.maxCrossDrift + 1 && (positive ? e > s : e < s);
    if (!ok) throw new Error(`Giới hạn vuốt ngẫu nhiên không khớp hàm tham chiếu: ${j(c)} với ${j(r)}`);
  }
  V.swipeRandom.cases.push(c);
}));
V.scrollUntil = [{ maxScrolls: 10, visibleAfterScrolls: 3 }, { maxScrolls: 4, visibleAfterScrolls: null }, { maxScrolls: 5, visibleAfterScrolls: 0 }, { maxScrolls: 0, visibleAfterScrolls: null }, { maxScrolls: 3, visibleAfterScrolls: 3 }, { maxScrolls: 3, visibleAfterScrolls: 4 }]
  .map((c) => { let n = 0; const r = A.scrollUntil({ maxScrolls: c.maxScrolls, direction: 'up', screen: { W: 1080, H: 2400 }, isVisible: () => c.visibleAfterScrolls !== null && n >= c.visibleAfterScrolls, doSwipe: () => { n += 1; } }); return { ...c, checkBeforeFirst: A.SCROLL_CHECK_BEFORE_FIRST, expect: r }; });
let st = { linePackage: '', lineVideoCount: '', lineStatus: '' };
V.overlay = [{ linePackage: 'com.zhiliaoapp.musically', lineVideoCount: '{{i}}/{{tong}}', lineStatus: 'Mở app' }, { linePackage: '', lineVideoCount: '', lineStatus: 'Đang xem video' }, { lineVideoCount: '{{i}}/{{tong}}' }]
  .map((cfg, k) => { const vars = { i: String(12 + k), tong: '50' }; st = A.applyOverlayUpdate(st, cfg, vars); return { config: cfg, vars, expectState: st }; });
V.logFormat = { pattern: '^\\[\\d{2}:\\d{2}:\\d{2}\\] \\[.+\\] .+$', example: A.formatDeviceLog('Samsung SM-J730G', 'Đã đăng nhập bob', new Date(2026, 9, 4, 14, 5, 9)) };
V.waitSemantics = { note: 'random=false → chờ đúng min; random=true → số nguyên ngẫu nhiên trong [min,max]; giá trị sau khi thay biến phải là số ≥ 0, ngược lại lỗi card.' };
const vectors = { schemaVersion: A.SCENARIO_SCHEMA_VERSION, note: 'Tự sinh từ App.jsx. Mỗi mục: đầu vào + kết quả mong đợi (expect) hoặc lỗi mong đợi (error). Biến "null" nghĩa là biến tồn tại nhưng chưa có giá trị (counter.current=null: chưa có biến).', ...V };

// ---------- 4. Tài liệu Markdown ----------
const constNames = [
  ['SCENARIO_SCHEMA_VERSION', 'Phiên bản định dạng hiện tại'], ['DEFAULT_WAIT_BEFORE_MS', 'Mặc định "Chờ trước khi làm" (ms)'], ['DEFAULT_WAIT_AFTER_MS', 'Mặc định "Chờ sau khi làm" (ms)'],
  ['SWIPE_SAFE_MARGIN', 'Vùng an toàn khi vuốt ngẫu nhiên (tỉ lệ màn hình, mỗi mép)'], ['SWIPE_START_ZONE', 'Điểm bắt đầu nằm trong phần này của màn hình'], ['SWIPE_LENGTH_RATIO', 'Độ dài vuốt / kích thước màn hình theo hướng vuốt'],
  ['SWIPE_CROSS_JITTER', 'Độ lệch tối đa theo trục còn lại (tỉ lệ màn hình)'], ['DEFAULT_HOLD_MS', 'Thời gian ấn giữ mặc định (ms)'], ['DEFAULT_TYPE_DELAY_MS', 'Nghỉ giữa các ký tự khi gõ (ms, min–max)'],
  ['SCAN_INTERVAL_MS', 'Chu kỳ quét phần tử khi chờ (ms)'], ['DEFAULT_ELEMENT_TIMEOUT_MS', 'Chờ phần tử xuất hiện mặc định (ms)'], ['DEFAULT_MAX_SCROLLS', 'Số lần cuộn tối đa mặc định'],
  ['DEFAULT_MAX_LOOPS', 'Số vòng tối đa mặc định của While'], ['DEFAULT_LOOP_START', 'Số bắt đầu của biến đếm vòng ở For mới'], ['LEGACY_LOOP_START', 'Số bắt đầu khi thiếu `startAt` (kịch bản cũ)'],
  ['DEFAULT_HTTP_TIMEOUT_MS', 'Chờ phản hồi HTTP mặc định (ms)'], ['EXTRACT_KEEP_BLOCKING_ROW_VALUE', 'Dòng chứa điều kiện chặn có giữ giá trị vừa lấy không'], ['SCROLL_CHECK_BEFORE_FIRST', 'Cuộn tới khi thấy: kiểm tra trước lần cuộn đầu'],
  ['OVERLAY_CLEAR_ON_FINISH', 'Overlay tắt khi kịch bản kết thúc (kể cả dừng do lỗi)'],
].filter(([n]) => A[n] !== undefined);

const portRows = Object.entries(A.PORT_DEFS).map(([id, d]) => [id, d.label || '(không nhãn)', d.optional ? 'có' : 'không', d.title || '']);
const autoPorts = table(['Mã cổng (`fromPort`)', 'Nhãn', 'Tùy chọn (không dây = dừng)', 'Ý nghĩa'], portRows)
  + '\n\n`IN` là cổng vào của mọi card (trừ `START` và `SUB_START`), không xuất hiện trong `fromPort`. Card không khai báo riêng có cổng: `' + A.getOutPorts('__default__').join('`, `') + '`; `START` và `SUB_START` chỉ có `TRUE`.';

const groups = [];
cardTypes.forEach((t) => { const g = lib.get(t).group; if (!groups.includes(g)) groups.push(g); });
const cardMd = ['## 4.1. Card START', '', 'Điểm vào của kịch bản. Cổng ra: `TRUE`. Không có `config`.', ''];
groups.forEach((g) => {
  cardMd.push(`## 4.x. Nhóm ${g.replace(/^\d+\.\s*/, '')}`, '');
  cardTypes.filter((t) => lib.get(t).group === g).forEach((t) => {
    const sc = A.CARD_FORM_SCHEMA[t]; const d = A.buildDefaultConfig(t);
    cardMd.push(`### \`${t}\` — ${lib.get(t).title}`, '', `${lib.get(t).desc}. Cổng ra: ${portsOf(t).map((p) => `\`${p}\``).join(', ')}.`, '');
    const rows = Object.keys(d).filter((k) => k !== 'waitBefore' && k !== 'waitAfter').map((k) => {
      const f = sc.fields.find((x) => x.key === k) || {};
      const req = f.required === true ? (f.show ? 'khi trường hiện' : 'có') : typeof f.required === 'function' ? 'có điều kiện' : 'không';
      const note = f.kind === 'select' ? `một trong: ${f.options.map((o) => '`' + o.id + '`').join(', ')}` : f.numeric ? 'số (hoặc biến)' : k === 'conditions' ? 'đi cùng `joinOp`' : '';
      return [`\`${k}\``, f.kind || (k === 'joinOp' ? 'select' : 'giá trị'), req, '`' + j(d[k]) + '`', note];
    });
    cardMd.push(rows.length ? table(['Khóa `config`', 'kind', 'Bắt buộc', 'Mặc định', 'Ghi chú'], rows) : '_Chỉ có `waitBefore`, `waitAfter`._', '');
    const explanations = sc.fields.filter((f) => f.key && !f.key.startsWith('_')).map((f) => {
      const explanation = fieldExplanation(f, d);
      return explanation ? `- \`${f.key}\`: ${explanation}` : '';
    }).filter(Boolean);
    if (explanations.length) cardMd.push('Ý nghĩa các trường và lựa chọn:', '', ...explanations, '');
  });
});
const legacyKeys = Object.keys(A.LEGACY_MIGRATIONS || {});
const legacyRows = legacyKeys.map((k) => { const r = attempt(() => A.migrateNode({ id: 'x', type: k, title: '', desc: '', extra: '' })); return [`\`${k}\``, r.value ? `\`${r.value.type}\`` : '(không chuyển được)']; });
const autoLegacy = table(['`type` cũ', 'Chuyển thành'], legacyRows);

let md = fs.readFileSync(path.join(here, 'contract-template.md'), 'utf8');
const sub = (key, val) => { if (!md.includes(`<!--AUTO:${key}-->`)) throw new Error(`Thiếu marker ${key} trong mẫu`); md = md.split(`<!--AUTO:${key}-->`).join(val); };
sub('schemaVersion', String(A.SCENARIO_SCHEMA_VERSION));
sub('ports', autoPorts);
sub('ops', A.COMPARE_OPS.map((o) => `\`${o.id}\` (${o.label})`).join(' · '));
sub('cards', cardMd.join('\n').replace('## 4.x.', '## 4.x.'));
sub('constants', table(['Hằng số', 'Giá trị', 'Ý nghĩa'], constNames.map(([n, d]) => [`\`${n}\``, '`' + j(A[n]) + '`', d])));
sub('legacy', autoLegacy);
sub('removed', A.REMOVED_CARD_TYPES ? [...A.REMOVED_CARD_TYPES].map((x) => '`' + x + '`').join(', ') : '(không có)');
md = md.replace(/## 4\.x\. /g, (() => { let n = 1; return () => `## 4.${++n}. `; })());

// ---------- 5. Ghi file ----------
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'SCENARIO_CONTRACT.md'), md);
fs.writeFileSync(path.join(outDir, 'scenario.schema.json'), JSON.stringify(schema, null, 2) + '\n');
fs.writeFileSync(path.join(outDir, 'scenario-test-vectors.json'), JSON.stringify(vectors, null, 2) + '\n');
console.log(`Đã sinh: SCENARIO_CONTRACT.md (${md.split('\n').length} dòng), scenario.schema.json (${cardTypes.length} loại card), scenario-test-vectors.json (${Object.keys(V).length} nhóm).`);
