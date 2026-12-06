import test from 'node:test';
import assert from 'node:assert/strict';
import {recentNotificationSlots} from '../src/lib/notification-schedule.ts';
test('late daily reminders keep their original occurrence time within the two-minute window',()=>{
 const slots=recentNotificationSlots(new Date('2026-12-06T08:01:30Z'),'Asia/Jerusalem');assert.equal(slots.some(s=>s.time==='10:00'&&s.date==='2026-12-06'),true);assert.equal(slots.some(s=>s.time==='10:02'),false);
 assert.equal(recentNotificationSlots(new Date('2026-12-06T08:02:00Z'),'Asia/Jerusalem').some(s=>s.time==='10:00'),false);
});
test('a midnight scheduler delay uses the previous date without inventing future alerts',()=>{
 const slots=recentNotificationSlots(new Date('2026-12-06T22:00:30Z'),'Asia/Jerusalem');assert.equal(slots.some(s=>s.date==='2026-12-06'&&s.time==='23:59'),true);assert.equal(slots.some(s=>s.date==='2026-12-07'&&s.time==='00:00'),true);
});
