import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterAccounts, distributionPreview } from '../src/utils/accountFilters.js';

const devices = [{ device_id: 'DEV_1', device_name: 'Phone One' }, { device_id: 'DEV_10', device_name: 'Phone Ten' }];
const accounts = [
  { id: 1, username: 'one', status: 'LIVE', assignedDevice: 'DEV_1' },
  { id: 2, username: 'two', status: 'banned', assigned_device: 'Phone One' },
  { id: 3, username: 'three', status: 'DIE', assigned_device: 'DEV_10' },
  { id: 4, username: 'four', status: 'CUSTOM', assigned_device: null },
];
test('status and exact machine filters combine and support legacy assignments', () => {
  assert.deepEqual(filterAccounts(accounts, devices, '', 'LOCKED', 'ALL').map((a) => a.id), [2, 3]);
  assert.deepEqual(filterAccounts(accounts, devices, '', 'ALL', 'DEV_1').map((a) => a.id), [1, 2]);
  assert.deepEqual(filterAccounts(accounts, devices, 'TWO', 'LOCKED', 'DEV_1').map((a) => a.id), [2]);
  assert.deepEqual(filterAccounts(accounts, devices, '', 'CUSTOM', 'UNASSIGNED').map((a) => a.id), [4]);
});
test('distribution previews are balanced and include zero-count targets', () => {
  assert.deepEqual(distributionPreview(7, ['a', 'b', 'c']).map((r) => r.count), [3, 2, 2]);
  assert.deepEqual(distributionPreview(2, ['a', 'b', 'c']).map((r) => r.count), [1, 1, 0]);
  assert.deepEqual(distributionPreview(2, []), []);
});
