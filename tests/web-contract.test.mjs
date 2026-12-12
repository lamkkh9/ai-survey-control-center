import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const require = createRequire(import.meta.url);
const source = fs.readFileSync('src/App.jsx', 'utf8');
const entry = 'src/.web-test-entry.jsx';
const bundle = 'tests/.web-test-bundle.cjs';
let editor;
try {
  fs.writeFileSync(entry, source + '\nexport { ACTION_LIBRARY, CARD_FORM_SCHEMA, buildDefaultConfig, parseScenarioDocument, validateScenario, buildScenarioDocument, SYSTEM_VARIABLE_DEFAULTS, ensureSystemVariables, getOutPorts, executionIssues, runParseJson, LOCATOR_KINDS, applyCounterOp, splitCharacters, getNodeTargetVars };\n');
  buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: bundle, external: ['react', 'react-dom', 'lucide-react'], logLevel: 'error' });
  editor = require('./.web-test-bundle.cjs');
} finally {
  for(const file of [entry, bundle]) if(fs.existsSync(file)) fs.unlinkSync(file);
}
test('loop limits match Android and reject fractional or excessive counts', () => {
  for (const [type, key] of [['LOOP_FOR', 'count'], ['LOOP_WHILE', 'maxLoops']]) {
    const cfg = { ...editor.buildDefaultConfig(type), conditions: [{ left: '1', op: '==', right: '1' }] };
    for (const value of ['1000000', '1.5', '-1']) {
      assert.ok(editor.CARD_FORM_SCHEMA[type].validate({ ...cfg, [key]: value }).some(message => message.includes('100000')));
    }
    for (const value of ['100000', '{{limit}}']) {
      assert.deepEqual(editor.CARD_FORM_SCHEMA[type].validate({ ...cfg, [key]: value }), []);
    }
  }
});

test('default app no-code sample opens and saves in the editor with no execution issues', () => {
  const doc = JSON.parse(fs.readFileSync('examples/default-app-nocode.json', 'utf8'));
  const parsed = editor.parseScenarioDocument(doc);
  const saved = editor.buildScenarioDocument(parsed);
  assert.deepEqual(editor.validateScenario(parsed.nodes, parsed.edges, parsed.variables.map(v => v.name)).errors, []);
  assert.deepEqual(editor.executionIssues(parsed.nodes, parsed.edges), []);
  assert.ok(saved.nodes.some(node => node.type === 'BREAK_LOOP'));
});

test('private repaired auto_tiktok has valid card configs and complete loop wiring', { skip: !fs.existsSync('.local-backups/auto_tiktok-repaired.json') }, () => {
  const parsed = editor.parseScenarioDocument(JSON.parse(fs.readFileSync('.local-backups/auto_tiktok-repaired.json', 'utf8')));
  assert.deepEqual(editor.validateScenario(parsed.nodes, parsed.edges, parsed.variables.map(v => v.name)).errors, []);
  assert.deepEqual(editor.executionIssues(parsed.nodes, parsed.edges), []);
});

test('server settings are reserved Runtime defaults on import even when no card uses them', () => {
  const parsed = editor.parseScenarioDocument(JSON.parse(fs.readFileSync('examples/scenario-e2e.json', 'utf8')));
  const vars = new Map(parsed.variables.map(v => [v.name, v]));
  for (const name of ['open_link_delay','video_load_delay','watch_time_min','watch_time_max','rest_time_minutes','views_before_rest','max_views_per_video','default_scenario_id','open_link_delay_ms','video_load_delay_ms','watch_time_min_ms','watch_time_max_ms','rest_time_ms']) {
    assert.equal(vars.get(name)?.type, 'Runtime');
    assert.equal(vars.get(name)?.value, '');
  }
  assert.equal(vars.get('settings').value, '{}');
  assert.equal(vars.get('settings_json').value, '{}');
});

test('COUNTER remainder computes multiples and rejects zero divisors', () => {
  assert.equal(editor.applyCounterOp('r', '10', '%', '5'), '0');
  assert.equal(editor.applyCounterOp('r', '11', '%', '5'), '1');
  assert.throws(() => editor.applyCounterOp('r', '10', '%', '0'));
  assert.ok(editor.CARD_FORM_SCHEMA.COUNTER.fields.find(f => f.key === 'op').options.some(o => o.id === '%'));
  assert.ok(editor.CARD_FORM_SCHEMA.COUNTER.validate({ op: '%', value: '0' }).length);
});

test('HTTP URL accepts a complete leading variable without truncating its name', () => {
  const cfg = editor.buildDefaultConfig('HTTP_REQUEST');
  for (const url of ['{{server_ip}}/api/v1/video/uncompleted', '{{a_very_long_backend_url_variable}}/videos', '{{video_url}}', '  {{server_ip}}/api/v1/video/list  ', 'https://example.com/{{id}}', 'http://localhost:9999']) {
    assert.deepEqual(editor.CARD_FORM_SCHEMA.HTTP_REQUEST.warn({ ...cfg, url }), [], url);
  }
  for (const url of ['example.com/{{id}}', 'ftp://example.com', '{{server_ip}/videos']) {
    assert.ok(editor.CARD_FORM_SCHEMA.HTTP_REQUEST.warn({ ...cfg, url }).some(message => message.includes('URL')), url);
  }
});

test('all 36 cards have forms and unique types', () => {
  assert.equal(editor.ACTION_LIBRARY.length, 36);
  assert.equal(new Set(editor.ACTION_LIBRARY.map((card) => card.type)).size, 36);
  for(const card of editor.ACTION_LIBRARY) assert.ok(editor.CARD_FORM_SCHEMA[card.type]);
});
test('all locator forms expose four choices while old locator documents are preserved', () => {
  assert.deepEqual(editor.LOCATOR_KINDS.map((kind) => kind.id), ['xpath', 'text', 'resourceId', 'resourceIdPattern']);
  const example = JSON.parse(fs.readFileSync('examples/scenario-e2e.json', 'utf8'));
  const node = example.nodes.find((n) => n.type === 'HTTP_REQUEST');
  node.type = 'ELEMENT_EXISTS';
  node.config = { ...editor.buildDefaultConfig('ELEMENT_EXISTS'), locator: { kind: 'accessibilityId', value: 'Legacy description' } };
  const saved = editor.buildScenarioDocument(editor.parseScenarioDocument(example));
  assert.deepEqual(saved.nodes.find((n) => n.id === node.id).config.locator, node.config.locator);
});
test('BREAK_LOOP has only ERROR wire because success follows the active loop XONG', () => {
  assert.deepEqual(editor.getOutPorts('BREAK_LOOP'), ['ERROR']);
  const config = editor.buildDefaultConfig('BREAK_LOOP');
  assert.ok(config.waitBefore);
  assert.ok(config.waitAfter);
  assert.ok(editor.CARD_FORM_SCHEMA.BREAK_LOOP.fields[0].label.includes('XONG'));
});
test('dynamic JSON path syntax is checked and missing index is explicit in strict mode', () => {
  const schema = editor.CARD_FORM_SCHEMA.PARSE_JSON;
  const cfg = { ...editor.buildDefaultConfig('PARSE_JSON'), source: '{{accounts}}', extract: [{ path: '[{{acc_so}}].[username]', targetVar: 'USERNAME' }] };
  assert.ok(schema.validate(cfg).some((message) => message.includes('sai cú pháp')));
  cfg.extract[0].path = '[{{acc_so}}].username';
  assert.deepEqual(schema.validate(cfg), []);
  const vars = { accounts: '[{"username":"first"}]', acc_so: '1', USERNAME: 'keep' };
  const strict = editor.runParseJson(cfg, vars);
  assert.equal(strict.port, 'ERROR');
  assert.equal(strict.vars.USERNAME, 'keep');
  assert.equal(editor.runParseJson({ ...cfg, missingPath: 'empty' }, vars).vars.USERNAME, '');
  assert.equal(editor.runParseJson(cfg, { ...vars, acc_so: '0' }).vars.USERNAME, 'first');
});
test('missing loop back-edge blocks execution but intentional BREAK_LOOP is valid', () => {
  const nodes = [{ id: 's', type: 'START' }, { id: 'for', type: 'LOOP_FOR' }, { id: 'log', type: 'LOG' }, { id: 'end', type: 'END' }];
  const edges = [{ from: 's', to: 'for', fromPort: 'TRUE' }, { from: 'for', to: 'log', fromPort: 'LAP' }, { from: 'for', to: 'end', fromPort: 'XONG' }];
  assert.ok(editor.executionIssues(nodes, edges).some((issue) => issue.nodeId === 'log'));
  assert.deepEqual(editor.executionIssues(nodes, [...edges, { from: 'log', to: 'for', fromPort: 'TRUE' }]), []);
  assert.deepEqual(editor.executionIssues(nodes.map((n) => n.id === 'log' ? { ...n, type: 'BREAK_LOOP' } : n), edges), []);
});
test('unused system variables are always present on import and save without sample credentials', () => {
  const document = { schemaVersion: 2, name: 'Unused defaults', nodes: [{ id: 'start', type: 'START', x: 0, y: 0 }], edges: [], variables: [{ name: 'CUSTOM', type: 'Static', value: 'keep' }, { name: 'password', type: 'Static', value: 'stale-password' }] };
  const parsed = editor.parseScenarioDocument(document);
  const saved = editor.buildScenarioDocument({ ...parsed, variables: [{ name: 'CUSTOM', type: 'Static', value: 'keep' }] });
  for (const defaults of editor.SYSTEM_VARIABLE_DEFAULTS) {
    assert.deepEqual(parsed.variables.find((v) => v.name === defaults.name), defaults);
    assert.deepEqual(saved.variables.find((v) => v.name === defaults.name), defaults);
  }
  assert.equal(saved.variables.find((v) => v.name === 'CUSTOM').value, 'keep');
  assert.equal(parsed.variables.find((v) => v.name === 'password').value, '');
  assert.equal(saved.variables.find((v) => v.name === 'selected_apps').value, '[]');
  assert.equal(new Set(saved.variables.map((v) => v.name)).size, saved.variables.length);
  assert.deepEqual(editor.ensureSystemVariables(saved.variables), saved.variables);
});
test('all 36 card configs survive JSON save and reload without losing fields', () => {
  const nodes = [{ id: 'start', type: 'START', x: 0, y: 0 }, ...editor.ACTION_LIBRARY.map((card, i) => ({
    id: 'card-' + i, type: card.type, x: i * 20, y: 50,
    config: editor.buildDefaultConfig(card.type),
  }))];
  nodes.find((node) => node.type === 'SUB_START').config.name = 'audit_sub';
  const document = editor.buildScenarioDocument({ name: '35 card transport audit', nodes, edges: [], variables: [] });
  const reloaded = editor.buildScenarioDocument(editor.parseScenarioDocument(JSON.parse(JSON.stringify(document))));
  for (const original of document.nodes.filter((node) => node.config)) {
    assert.deepEqual(reloaded.nodes.find((node) => node.id === original.id).config, original.config, original.type);
  }
  fs.mkdirSync('tests/fixtures', { recursive: true });
  fs.writeFileSync('tests/fixtures/all-card-configs.json', JSON.stringify(document, null, 2) + '\n');
});
test('E2E example survives editor migration and can be saved without errors', () => {
  const example = JSON.parse(fs.readFileSync('examples/scenario-e2e.json', 'utf8'));
  const parsed = editor.parseScenarioDocument(example);
  const result = editor.validateScenario(parsed.nodes, parsed.edges, parsed.variables.map((v) => v.name));
  assert.deepEqual(result.errors, []);
  const exported = editor.buildScenarioDocument(parsed);
  assert.equal(exported.schemaVersion, 2);
  assert.equal(exported.nodes.length, example.nodes.length);
  assert.deepEqual(exported.edges, example.edges);
});
test('user-entered deeplink and variables survive save/load in LAUNCH_APP', () => {
  const example = JSON.parse(fs.readFileSync('examples/scenario-e2e.json', 'utf8'));
  const launch = example.nodes.find((node) => node.type === 'HTTP_REQUEST');
  launch.type = 'LAUNCH_APP';
  launch.config = { launchMode: 'deeplink', package: 'com.example.app', deeplink: 'demo://video/{{video_id}}', activity: '' };
  example.variables.push({ name: 'video_id', type: 'Static', value: '123' });
  const parsed = editor.parseScenarioDocument(example);
  const exported = editor.buildScenarioDocument(parsed);
  const saved = exported.nodes.find((node) => node.id === launch.id);
  assert.equal(saved.config.launchMode, 'deeplink');
  assert.equal(saved.config.deeplink, 'demo://video/{{video_id}}');
  assert.equal(saved.config.package, 'com.example.app');
  const schema = editor.CARD_FORM_SCHEMA.LAUNCH_APP;
  assert.deepEqual(schema.fields.find((field) => field.key === 'launchMode').options.map((option) => option.id), ['app', 'deeplink']);
  assert.ok(schema.fields.find((field) => field.key === 'deeplink').show(saved.config));
  assert.equal(schema.fields.find((field) => field.key === 'activity').show(saved.config), false);
  assert.deepEqual(schema.validate(saved.config), []);
  assert.ok(schema.validate({ ...saved.config, deeplink: 'missing-scheme' }).length);
});

test('character splitting accepts user sizes and preserves Unicode and whitespace', () => {
  for (const [size, expected] of [[1, ['A', 'B', 'C', 'D', 'E']], [2, ['AB', 'CD', 'E']], [3, ['ABC', 'DE']], [4, ['ABCD', 'E']], [9, ['ABCDE']]]) {
    assert.deepEqual(editor.splitCharacters('ABCDE', String(size)), expected);
  }
  assert.deepEqual(editor.splitCharacters('Đặng🙂字', 1), ['Đ', 'ặ', 'n', 'g', '🙂', '字']);
  assert.deepEqual(editor.splitCharacters(' A\nB ', 2), [' A', '\nB', ' ']);
  assert.deepEqual(editor.splitCharacters('', 2), []);
  for (const size of ['0', '-1', '1.5', '100001', '', 'bad']) assert.throws(() => editor.splitCharacters('abc', size));
});

test('character mode validates only its active fields and survives save/load', () => {
  const schema = editor.CARD_FORM_SCHEMA.SPLIT_TEXT;
  const config = { ...editor.buildDefaultConfig('SPLIT_TEXT'), mode: 'characters', source: '{{source}}', chunkSize: '{{size}}', targetVar: 'chunk', countVar: 'total', delimiter: '' };
  assert.deepEqual(schema.validate(config), []);
  assert.ok(schema.fields.find((field) => field.key === 'chunkSize').show(config));
  assert.equal(schema.fields.find((field) => field.key === 'delimiter').show(config), false);
  assert.deepEqual(editor.getNodeTargetVars({ type: 'SPLIT_TEXT', config }), ['chunk', 'total']);
  for (const extra of [{ chunkSize: '0' }, { chunkSize: '1.5' }, { targetVar: '' }, { countVar: 'chunk' }, { mode: 'bad' }]) assert.ok(schema.validate({ ...config, ...extra }).length);
  const doc = JSON.parse(fs.readFileSync('examples/split-characters.json', 'utf8'));
  const parsed = editor.parseScenarioDocument(doc);
  assert.deepEqual(editor.validateScenario(parsed.nodes, parsed.edges, parsed.variables.map((v) => v.name)).errors, []);
  assert.deepEqual(editor.executionIssues(parsed.nodes, parsed.edges), []);
  const saved = editor.buildScenarioDocument(parsed);
  const split = saved.nodes.find((node) => node.type === 'SPLIT_TEXT');
  assert.equal(split.config.mode, 'characters');
  assert.equal(split.config.chunkSize, '{{so_ky_tu}}');
  assert.equal(split.config.targetVar, 'ky_tu');
  const old = editor.buildDefaultConfig('SPLIT_TEXT');
  delete old.mode;
  assert.deepEqual(schema.validate(old), []);
});
