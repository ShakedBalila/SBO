import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarReminderGraceMs,calendarReminderKey,notificationIsDue,recentNotificationSlots,scheduledNotification} from '../src/lib/notification-schedule.ts';
test('late daily reminders keep their original occurrence time within the two-minute window',()=>{
 const slots=recentNotificationSlots(new Date('2026-12-06T08:01:30Z'),'Asia/Jerusalem');assert.equal(slots.some(s=>s.time==='10:00'&&s.date==='2026-12-06'),true);assert.equal(slots.some(s=>s.time==='10:02'),false);
 assert.equal(recentNotificationSlots(new Date('2026-12-06T08:02:00Z'),'Asia/Jerusalem').some(s=>s.time==='10:00'),false);
});
test('a midnight scheduler delay uses the previous date without inventing future alerts',()=>{
 const slots=recentNotificationSlots(new Date('2026-12-06T22:00:30Z'),'Asia/Jerusalem');assert.equal(slots.some(s=>s.date==='2026-12-06'&&s.time==='23:59'),true);assert.equal(slots.some(s=>s.date==='2026-12-07'&&s.time==='00:00'),true);
});

test('rescheduled events get a new delivery key and delayed dispatch preserves the local slot',()=>{
 const date='2026-12-21';
 const slot=(time:string)=>scheduledNotification({date,time,timeZone:'Asia/Jerusalem'});
 const first=slot('07:00'),second=slot('07:15');
 assert.equal(first.toISOString(),'2026-12-21T05:00:00.000Z');
 assert.notEqual(calendarReminderKey('event','same',date,first),calendarReminderKey('event','same',date,second));
 assert.equal(notificationIsDue(new Date('2026-12-21T05:04:30Z'),first,calendarReminderGraceMs),true);
 assert.equal(notificationIsDue(new Date('2026-12-21T05:05:00Z'),first,calendarReminderGraceMs),false);
});
