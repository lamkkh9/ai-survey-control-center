import test from 'node:test';
import assert from 'node:assert/strict';
import { imagePoint } from '../src/utils/remote-input.js';
test('remote pointer excludes letterbox and maps scaled device image', () => {
  const rect = {left:100, top:50, width:400, height:400};
  assert.equal(imagePoint(rect, 100, 200, 110, 200), null);
  assert.deepEqual(imagePoint(rect, 100, 200, 300, 250), {x:0.5,y:0.5,aspect:0.5});
  assert.deepEqual(imagePoint(rect, 100, 200, 200, 50), {x:0,y:0,aspect:0.5});
  assert.equal(imagePoint(rect, 0, 0, 300, 250), null);
  assert.deepEqual(imagePoint(rect, 200, 100, 300, 250), {x:0.5,y:0.5,aspect:2});
  assert.equal(imagePoint(rect, 200, 100, 300, 60), null);
});
