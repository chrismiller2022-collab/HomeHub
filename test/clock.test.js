import { test } from 'node:test';
import assert from 'node:assert/strict';

// A frame set to London in a New York household.
process.env.TZ = 'Europe/London';
var { setZone, at, clock, ymd, fmtTime } = await import('../public/js/util.js');

test('times and days follow the household, whatever the device is set to', function () {
  assert.equal(setZone('America/New_York'), true);
  assert.equal(setZone('America/New_York'), false);
  assert.equal(fmtTime(at('2026-12-27T12:31:00Z')), '7:31 AM');
  assert.equal(ymd(at('2026-12-28T02:05:00Z')), '2026-12-27'); // 9:05 PM, still the 27th
  assert.equal(fmtTime(at('2026-07-01T12:00:00Z')), '8:00 AM');
  // Across the spring change (2 AM -> 3 AM on March 14, 2027).
  assert.equal(fmtTime(at('2027-03-14T06:59:00Z')), '1:59 AM');
  assert.equal(fmtTime(at('2027-03-14T07:00:00Z')), '3:00 AM');
  assert.ok(Math.abs(clock() - Date.now()) > 3600e3);
});

test('half-hour zones work, and an unknown zone is ignored', function () {
  setZone('Asia/Kolkata');
  assert.equal(fmtTime(at('2026-12-27T12:31:00Z')), '6:01 PM');
  assert.equal(setZone('Nowhere/Nothing'), false);
  assert.equal(fmtTime(at('2026-12-27T12:31:00Z')), '6:01 PM');
});
