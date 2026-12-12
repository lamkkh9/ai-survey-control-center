import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectScenario, parseScenario, scenarioLimits } from '../src/data/scenarios.js';

function documentWithNodes(count) {
  const nodes = Array.from({ length: count }, (_, index) => ({
    id: 'node-' + index,
    type: index === 0 ? 'START' : index === count - 1 ? 'STOP' : 'READ_SCREEN',
    title: 'Bước ' + (index + 1),
    desc: 'Dữ liệu kiểm thử',
    x: (index % 40) * 265,
    y: Math.floor(index / 40) * 150,
  }));
  const edges = nodes.slice(1).map(({ id }, index) => ({ from: nodes[index].id, to: id }));
  return { version: 1, name: 'Kịch bản lớn', nodes, edges };
}

test('imports and validates the full 2,000-node path with coordinates outside the former canvas', () => {
  const input = documentWithNodes(scenarioLimits.nodes);
  const scenario = parseScenario(JSON.stringify(input));
  const result = inspectScenario(scenario);
  assert.deepEqual(result.errors, []);
  assert.equal(result.path.length, 2000);
  assert.equal(result.path.at(-1).type, 'STOP');
  assert.equal(result.path.at(-1).x, input.nodes.at(-1).x);
  assert.equal(result.path.at(-1).y, input.nodes.at(-1).y);
});

test('rejects graphs outside the node, edge and coordinate bounds', () => {
  assert.throws(() => parseScenario(JSON.stringify(documentWithNodes(scenarioLimits.nodes + 1))), /2\.000 node/);
  const invalid = documentWithNodes(2);
  const tooManyEdges = { ...invalid, edges: Array(scenarioLimits.edges + 1).fill(invalid.edges[0]) };
  assert.throws(() => parseScenario(JSON.stringify(tooManyEdges)), /2\.000 đường nối/);
  invalid.nodes[0].x = scenarioLimits.coordinate + 1;
  assert.throws(() => parseScenario(JSON.stringify(invalid)), /Node không hợp lệ/);
});
