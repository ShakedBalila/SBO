import assert from 'node:assert/strict';
import test from 'node:test';
import { weekEventSegments, calendarOccurrence, calendarEventStarts, occurrenceReminderAllowed } from '../src/lib/calendar-occurrence.ts';
import { nutritionTargets } from '../src/lib/nutrition-targets.ts';
import { eventInput, goalInput } from '../src/lib/modules.ts';
import {eventForeground,normalizeEventColor} from '../src/lib/event-colors.ts';

test('event ranges persist optional dates and reject reversed dates',()=>{
  assert.equal(eventInput.parse({title:'Trip',date:'2026-09-18',endDate:'2026-09-22'}).endDate,'2026-09-22');
  assert.equal(eventInput.parse({title:'Trip',date:'2026-09-18',endDate:null}).endDate,null);
  assert.equal(eventInput.safeParse({title:'Trip',date:'2026-09-18',endDate:'2026-09-17'}).success,false);
});
test('multi-day events form a single weekly bar and overlapping events use separate lanes',()=>{
  const week=['2026-09-13','2026-09-14','2026-09-15','2026-09-16','2026-09-17','2026-09-18','2026-09-19'];
  const events=[{id:'a',date:'2026-09-12',endDate:'2026-09-15'},{id:'b',date:'2026-09-14',endDate:'2026-09-18'},{id:'c',date:'2026-09-19',endDate:'2026-09-22'}];
  assert.deepEqual(weekEventSegments(events,week).map(({item,start,end,lane})=>({id:item.id,start,end,lane})),[{id:'a',start:0,end:2,lane:0},{id:'b',start:1,end:5,lane:1},{id:'c',start:6,end:6,lane:0}]);
  assert.equal(calendarOccurrence(events[0],'2026-09-16').occurs,false);
  assert.equal(calendarOccurrence({...events[0],recurrence:'WEEKLY'},'2026-09-20').occurs,true);
});
test('event status follows the occurrence start through a multi-day event and overlapping recurrences',()=>{
  const range={date:'2027-01-03',endDate:'2027-01-05'};
  assert.deepEqual(calendarEventStarts(range,'2027-01-05'),['2027-01-03']);
  assert.deepEqual(calendarEventStarts(range,'2027-01-06'),[]);
  const weekly={...range,recurrence:'WEEKLY',recurrenceUntil:'2027-01-10'};
  assert.deepEqual(calendarEventStarts(weekly,'2027-01-12'),['2027-01-10']);
  assert.deepEqual(calendarEventStarts(weekly,'2027-01-17'),[]);
  assert.deepEqual(calendarEventStarts({...range,recurrence:'DAILY'},'2027-01-04'),['2027-01-04','2027-01-03']);
});
test('restoring an occurrence only permits reminders scheduled after restoration',()=>{
  const restoredAt=new Date('2027-01-03T09:00:00Z');
  assert.equal(occurrenceReminderAllowed(undefined,restoredAt),true);
  assert.equal(occurrenceReminderAllowed({cancelled:true,restoredAt:null},new Date('2027-01-03T10:00:00Z')),false);
  const restored={cancelled:false,restoredAt};
  assert.equal(occurrenceReminderAllowed(restored,new Date('2027-01-03T08:00:00Z')),false);
  assert.equal(occurrenceReminderAllowed(restored,restoredAt),false);
  assert.equal(occurrenceReminderAllowed(restored,new Date('2027-01-03T10:00:00Z')),true);
});
test('automatic targets require a complete profile and respond to weekly workouts, weight and goal changes',()=>{
  assert.equal(nutritionTargets({age:30}),null);
  const profile={age:30,sex:'male',heightCm:180,weightKg:80,weeklyWorkouts:3,weightGoal:'maintain'};
  assert.deepEqual(nutritionTargets(profile),{bmr:1780,tdee:2670,calorieGoal:2670,proteinGoalG:128});
  assert.equal(nutritionTargets({...profile,weightGoal:'lose'})?.calorieGoal,2170);
  assert.equal(nutritionTargets({...profile,weightGoal:'gain'})?.proteinGoalG,144);
  assert.notEqual(nutritionTargets({...profile,weightKg:85})?.calorieGoal,2670);
  assert.notEqual(nutritionTargets({...profile,weeklyWorkouts:5})?.calorieGoal,2670);
  assert.equal(goalInput.safeParse({weeklyWorkouts:0}).success,true);
  assert.equal(goalInput.safeParse({weeklyWorkouts:6}).success,false);
});
test('event colors are canonical and retain their selected fill with adaptive contrast',()=>{
 assert.equal(eventInput.parse({title:'Bright',date:'2026-10-13',color:'#4F7CFF'}).color,'#4f7cff');
 assert.equal(normalizeEventColor('#EFF6FC'),'#eff6fc');assert.equal(eventForeground('#eff6fc'),'#071722');assert.equal(eventForeground('#162235'),'#ffffff');
});
