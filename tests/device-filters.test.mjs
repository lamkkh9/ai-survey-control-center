import test from 'node:test';
import assert from 'node:assert/strict';
import { filterDevices } from '../src/utils/device-filters.js';
test('device search combines accent-insensitive name/id with status', () => {
 const devices=[{device_name:'Điện thoại A',device_id:'ABC123',status:'ACTIVE'},{name:'Samsung B',device_id:'ABC456',status:'OFFLINE'},{device_name:'Điện thoại C',device_id:'C789',status:'IDLE'}];
 assert.deepEqual(filterDevices(devices,'dien thoai','ACTIVE'),[devices[0]]);
 assert.deepEqual(filterDevices(devices,'abc','OFFLINE'),[devices[1]]);
 assert.deepEqual(filterDevices(devices,'THOAI abc'),[devices[0]]);
 assert.deepEqual(filterDevices(devices,'ABC123','IDLE'),[]);
 assert.equal(filterDevices(devices).length,3);
 assert.deepEqual(filterDevices([], 'abc'),[]);
});

test('device filter supports group filtering and search in group name', () => {
 const devices=[
   {device_name:'Máy 1', device_id:'DEV1', status:'ACTIVE', group_name:'Box TikTok'},
   {device_name:'Máy 2', device_id:'DEV2', status:'ACTIVE', group_name:'Box Facebook'},
   {device_name:'Máy 3', device_id:'DEV3', status:'OFFLINE'}, // defaults to Mặc định
 ];
 assert.deepEqual(filterDevices(devices, '', 'ALL', 'Box TikTok'), [devices[0]]);
 assert.deepEqual(filterDevices(devices, '', 'ALL', 'Box Facebook'), [devices[1]]);
 assert.deepEqual(filterDevices(devices, '', 'ALL', 'Mặc định'), [devices[2]]);
 assert.deepEqual(filterDevices(devices, 'facebook'), [devices[1]]);
});
