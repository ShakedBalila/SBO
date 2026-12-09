import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { moduleData } from '@/lib/module-data';
import { ModuleWorkspace } from '@/components/module-workspace';
import { getIsraelFuelPrice } from '@/lib/fuel-price';
import { rebuildFuelCycles, type FuelCycle } from '@/lib/fuel-cycles';
import { NutritionWorkspace } from '@/components/nutrition-workspace';
export default async function ModulePage({ params,searchParams }: { params: Promise<{ module: string }>;searchParams:Promise<{vehicle?:string}> }) {
  const module = (await params).module;
  if(module==='vehicle')redirect('/car');
  if(['overview','dashboard'].includes(module))redirect('/tasks');
  if (module !== 'water' && module !== 'car' && module !== 'nutrition') notFound();
  const user = await requireUser();
  const summaryPromise = moduleData(user.id, user.settings?.timezone ?? 'Asia/Jerusalem', module);
  if(module==='nutrition'){
    const [summary,entries,foods,preferences]=await Promise.all([summaryPromise,
      db.nutritionEntry.findMany({where:{userId:user.id},orderBy:[{date:'desc'},{createdAt:'desc'}],take:1000}),
      db.userFood.findMany({where:{userId:user.id},orderBy:{updatedAt:'desc'},take:500}),
      db.foodPreference.findMany({where:{userId:user.id},take:500})
    ]);
    const preferenceMap=new Map(preferences.map(item=>[item.foodKey,item]));
    return <NutritionWorkspace today={summary.today} entries={entries.map(row=>({id:row.id,name:row.name,meal:row.meal,date:row.date.toISOString().slice(0,10),calories:row.calories,proteinG:Number(row.proteinG),carbsG:Number(row.carbsG),fatG:Number(row.fatG),quantity:Number(row.quantity),unit:row.unit,barcode:row.barcode,foodKey:row.foodKey,source:row.source}))} settings={{calorieGoal:summary.settings?.calorieGoal??null,proteinGoalG:summary.settings?.proteinGoalG??null,nutritionGoalMode:summary.settings?.nutritionGoalMode??'auto',age:summary.settings?.age??null,sex:summary.settings?.sex??null,heightCm:summary.settings?.heightCm??null,weightKg:Number(summary.settings?.weightKg??0)||null,weeklyWorkouts:summary.settings?.weeklyWorkouts??null,weightGoal:summary.settings?.weightGoal??null,creatineReminderEnabled:summary.settings?.creatineReminderEnabled??false,creatineReminderTime:summary.settings?.creatineReminderTime??'09:00'}} personalFoods={foods.map(food=>{const preference=preferenceMap.get(`user:${food.id}`);return{rawId:food.id,id:`user:${food.id}`,name:food.name,brand:food.brand,barcode:food.barcode,servingName:preference?.lastServingName??food.servingName,servingGrams:Number(preference?.lastServingGrams??food.servingGrams),lastQuantity:Number(preference?.lastQuantity??0)||null,lastUnit:(preference?.lastUnit==='servings'?'servings':preference?.lastUnit==='grams'?'grams':null) as 'grams'|'servings'|null,calories:food.caloriesPer100,proteinG:Number(food.proteinPer100G),carbsG:Number(food.carbsPer100G),fatG:Number(food.fatPer100G),source:'המאגר האישי שלי'};})}/>;
  }
  const [summary, water, vehicles, fuel, policies, reminders, expenses, fuelPrice] = await Promise.all([summaryPromise,
    module === 'water' ? db.waterEntry.findMany({ where: { userId: user.id }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 2000 }) : [],
    module === 'car' ? db.vehicle.findMany({ where: { userId: user.id }, orderBy: [{isPrimary:'desc'},{createdAt:'asc'}] }) : [],
    module === 'car' ? db.fuelEntry.findMany({ where: { userId: user.id }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] }) : [],
    module === 'car' ? db.vehiclePolicy.findMany({ where: { userId: user.id }, orderBy: { endDate: 'asc' } }) : [],
    module === 'car' ? db.vehicleReminder.findMany({ where: { userId: user.id }, orderBy: { dueDate: 'asc' } }) : [],
    module === 'car' ? db.vehicleExpense.findMany({ where: { userId: user.id }, orderBy: [{ date:'desc' },{ createdAt:'desc' }] }) : [],
    module === 'car' ? getIsraelFuelPrice() : null
  ]);
  const fuelCycles=new Map<string,FuelCycle>();
  for(const vehicle of vehicles){try{for(const [id,cycle] of rebuildFuelCycles(fuel.filter(row=>row.vehicleId===vehicle.id)))fuelCycles.set(id,cycle);}catch{/* Invalid legacy sequences stay unclassified until edited. */}}
  return <ModuleWorkspace key={user.id} initialVehicleId={(await searchParams).vehicle} module={module} summary={{ today: summary.today, waterMl: summary.waterMl,
    calories: summary.calories, proteinG: summary.proteinG, fuelCost: summary.fuelCost,
    waterGoalMl: summary.settings?.waterGoalMl ?? null, calorieGoal: summary.settings?.calorieGoal ?? null,
    proteinGoalG: summary.settings?.proteinGoalG ?? null, currency: summary.settings?.currency ?? 'ILS',
    age:summary.settings?.age??null,sex:summary.settings?.sex??null,heightCm:summary.settings?.heightCm??null,weightKg:Number(summary.settings?.weightKg??0)||null,activityLevel:summary.settings?.activityLevel??null,weightGoal:summary.settings?.weightGoal??null,timezone:summary.settings?.timezone??'Asia/Jerusalem',
    waterDayStart:summary.settings?.waterDayStart??'08:00',waterDayEnd:summary.settings?.waterDayEnd??'20:00',waterPaceIntervalHours:summary.settings?.waterPaceIntervalHours??2,
    waterReminderEnabled:summary.settings?.waterReminderEnabled??false,waterReminderStart:summary.settings?.waterReminderStart??'08:00',waterReminderEnd:summary.settings?.waterReminderEnd??'16:00',waterReminderIntervalMinutes:summary.settings?.waterReminderIntervalMinutes??60,vehicleReminderEnabled:summary.settings?.vehicleReminderEnabled??false }}
    water={water.map(row => ({ id: row.id, date: row.date.toISOString().slice(0, 10), amountMl: row.amountMl, createdAt:row.createdAt.toISOString() }))}
    vehicles={vehicles.map(row => ({ id: row.id, isPrimary:row.isPrimary,archivedAt:row.archivedAt?.toISOString()??null,name: row.name, licensePlate: row.licensePlate, year: row.year, roadMonth:row.roadMonth, odometerKm: row.odometerKm, fuelTankLiters: Number(row.fuelTankLiters ?? 0) || null,acquisitionDate:row.acquisitionDate?.toISOString().slice(0,10)??null }))}
    fuel={fuel.map(row => {const cycle=fuelCycles.get(row.id);return { id: row.id, vehicleId: row.vehicleId, date: row.date.toISOString().slice(0, 10), estimatedRangeKm: row.estimatedRangeKm, actualDistanceKm: row.actualDistanceKm,distanceMode:row.distanceMode,distanceSource:row.distanceSource,distanceConfirmedAt:row.distanceConfirmedAt?.toISOString()??null,cycleStatus:cycle?.cycleStatus??null,includedRefuelIds:cycle?.includedRefuelIds.join(',')??'',createdAt:row.createdAt.toISOString(), currentOdometerKm:row.currentOdometerKm, liters: Number(row.liters), pricePerLiter: Number(row.pricePerLiter), totalCost:Number(row.totalCost??Number(row.liters)*Number(row.pricePerLiter)), dashboardKmPerLiter:row.dashboardKmPerLiter===null?null:Number(row.dashboardKmPerLiter),isFullTank:row.isFullTank, cycleDistanceKm:cycle?.cycleDistanceKm??null,cycleFuelLiters:cycle?.cycleFuelLiters??null,cycleKmPerLiter:cycle?.cycleKmPerLiter??null,previousFullRefuelId:cycle?.previousFullRefuelId??null,notes:row.notes };})}
    nutrition={[]}
    policies={policies.map(row => ({ id: row.id, vehicleId: row.vehicleId, type: row.type, provider: row.provider, annualCost: Number(row.annualCost), startDate: row.startDate.toISOString().slice(0,10), endDate: row.endDate.toISOString().slice(0,10),reminderDays:row.reminderDays,reminderTime:row.reminderTime }))}
    reminders={reminders.map(row => ({ id: row.id, vehicleId: row.vehicleId, type: row.type, title: row.title, dueDate: row.dueDate.toISOString().slice(0,10),expiryDate:row.expiryDate?.toISOString().slice(0,10)??row.dueDate.toISOString().slice(0,10), cost: Number(row.cost ?? 0) || null,licenseFee:Number(row.licenseFee??0),testFee:Number(row.testFee??0),reminderDays:row.reminderDays,reminderTime:row.reminderTime, notes: row.notes }))}
    expenses={expenses.map(row=>({id:row.id,vehicleId:row.vehicleId,type:row.type,title:row.title,amount:Number(row.amount),washType:row.washType,location:row.location,serviceOdometerKm:row.serviceOdometerKm,ownershipPeriod:row.ownershipPeriod,paidBy:row.paidBy,totalServiceCost:row.totalServiceCost===null?null:Number(row.totalServiceCost),userPaidAmount:row.userPaidAmount===null?null:Number(row.userPaidAmount),sourceProof:row.sourceProof,nextServiceDate:row.nextServiceDate?.toISOString().slice(0,10)??null,reminderDays:row.reminderDays,reminderTime:row.reminderTime,date:row.date.toISOString().slice(0,10),notes:row.notes}))}
    fuelPrice={fuelPrice}/>
}
