import type {UserSettings} from '@/generated/prisma/client';
import { db } from './db';
import { todayIn } from './tasks';
import { nutritionTargets } from './nutrition-targets';
export async function moduleData(userId: string, timezone: string, scope: 'all'|'water'|'nutrition'|'car' = 'all', loadedSettings?: UserSettings|null) {
  // Module pages fetch full records separately; avoid unrelated summary queries.
  const waterScope=scope==='all'||scope==='water',nutritionScope=scope==='all'||scope==='nutrition',overviewScope=scope==='all';
  const today = todayIn(timezone);
  const date = new Date(today);
  const month = new Date(`${today.slice(0, 7)}-01`);
  const weekStart=new Date(`${today}T00:00:00Z`);weekStart.setUTCDate(weekStart.getUTCDate()-weekStart.getUTCDay());
  const weekEnd=new Date(weekStart);weekEnd.setUTCDate(weekEnd.getUTCDate()+6);
  const [storedSettings, water, waterWeekEntries, nutrition, fuel, vehicles,vehicleCount,policies,tests,paused] = await Promise.all([
    loadedSettings === undefined ? db.userSettings.findUnique({ where: { userId } }) : loadedSettings && {...loadedSettings},
    waterScope ? db.waterEntry.aggregate({ where: { userId, date }, _sum: { amountMl: true } }) : { _sum: {amountMl: null} },
    waterScope ? db.waterEntry.findMany({where:{userId,date:{gte:weekStart,lte:weekEnd}},select:{date:true,amountMl:true}}) : [],
    nutritionScope ? db.nutritionEntry.aggregate({ where: { userId, date }, _sum: { calories: true, proteinG: true, carbsG:true, fatG:true } }) : {_sum:{calories:null,proteinG:null,carbsG:null,fatG:null}},
    overviewScope ? db.fuelEntry.findMany({ where: { userId, date: { gte: month, lte: date } }, select: { liters: true, pricePerLiter: true, totalCost:true } }) : [],
    overviewScope ? db.vehicle.findMany({where:{userId,archivedAt:null},orderBy:[{isPrimary:'desc'},{createdAt:'asc'}],select:{id:true,name:true,licensePlate:true,year:true,roadMonth:true,odometerKm:true},take:3}) : [],
    overviewScope ? db.vehicle.count({where:{userId,archivedAt:null}}) : 0,
    overviewScope ? db.vehiclePolicy.findMany({where:{userId},orderBy:{endDate:'desc'},select:{vehicleId:true,type:true,endDate:true}}) : [],
    overviewScope ? db.vehicleReminder.findMany({where:{userId,type:'Test'},orderBy:{expiryDate:'desc'},select:{vehicleId:true,expiryDate:true}}) : [],
    scope!=='car' ? db.reminderOverride.findMany({where:{userId,source:{in:['water','creatine']},enabled:false}}) : []
  ]);
  if(storedSettings){if(paused.some(o=>o.source==='water'))storedSettings.waterReminderEnabled=false;if(paused.some(o=>o.source==='creatine'))storedSettings.creatineReminderEnabled=false;}
  const targets=nutritionTargets(storedSettings);
  const settings=storedSettings?{...storedSettings,calorieGoal:storedSettings.nutritionGoalMode==='manual'?storedSettings.calorieGoal:targets?.calorieGoal??null,proteinGoalG:storedSettings.nutritionGoalMode==='manual'?storedSettings.proteinGoalG:targets?.proteinGoalG??null}:null;
  const waterWeek=Array.from({length:7},(_,index)=>{const day=new Date(weekStart);day.setUTCDate(day.getUTCDate()+index);const key=day.toISOString().slice(0,10);return {date:key,amountMl:waterWeekEntries.filter(entry=>entry.date.toISOString().slice(0,10)===key).reduce((sum,entry)=>sum+entry.amountMl,0)};});
  return { today, settings, waterMl: water._sum.amountMl ?? 0, waterWeek, calories: nutrition._sum.calories ?? 0,
    proteinG: Number(nutrition._sum.proteinG ?? 0), carbsG:Number(nutrition._sum.carbsG??0),fatG:Number(nutrition._sum.fatG??0), vehicleCount,vehicles,policies,tests,
    fuelCost: fuel.reduce((sum, entry) => sum + (entry.totalCost===null?Math.round(Number(entry.liters)*Number(entry.pricePerLiter)*100)/100:Number(entry.totalCost)), 0) };
}
