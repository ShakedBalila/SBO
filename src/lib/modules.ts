import { z } from 'zod';
import { checklistSchema } from './checklist.ts';
export const recordDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, 'Choose a valid date.');
export const waterInput = z.object({ amountMl: z.number().int().min(1).max(10000), date: recordDate }).strict();
const clockTime=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/,'יש לבחור שעה תקינה.');
const wholeHour=z.string().regex(/^([01]\d|2[0-3]):00$/,'יש לבחור שעה עגולה.');
const optionalReminderDays=z.preprocess(value=>value===''||value===null?null:Number(value),z.number().int().min(0).max(365).nullable());
export const waterReminderInput=z.object({enabled:z.boolean(),startTime:clockTime,endTime:clockTime,intervalMinutes:z.number().int().min(15).max(720)}).strict().refine(value=>value.endTime>value.startTime,'שעת הסיום חייבת להיות מאוחרת משעת ההתחלה.');
export const vehicleReminderSettingsInput=z.object({enabled:z.boolean()}).strict();
export const creatineReminderInput=z.object({enabled:z.boolean(),time:clockTime}).strict();
export const vehicleInput = z.object({
  name: z.string().trim().min(1, 'יש להזין סוג רכב.').max(100),
  licensePlate: z.string().trim().regex(/^\d{2}-\d{3}-\d{2}$|^\d{3}-\d{2}-\d{3}$/,'מבנה מספר לוחית הרישוי אינו מתאים לתאריך העלייה לכביש.'),
  year: z.number().int().min(1900).max(2100),
  roadMonth: z.coerce.number().int().min(1).max(12),
  odometerKm: z.number().int().min(0).max(10000000)
  , fuelTankLiters: z.number().positive().max(1000).nullable().default(null), acquisitionDate:recordDate.nullable().default(null)
}).strict().superRefine((value,ctx)=>{const modern=value.year>2017||(value.year===2017&&value.roadMonth>6),matches=modern?/^\d{3}-\d{2}-\d{3}$/.test(value.licensePlate):/^\d{2}-\d{3}-\d{2}$/.test(value.licensePlate);if(!matches)ctx.addIssue({code:'custom',path:['licensePlate'],message:'מספר לוחית הרישוי אינו מתאים לתאריך העלייה לכביש.'});});
export const fuelInput = z.object({
  clientRequestId:z.string().uuid().optional(),
  vehicleId: z.string().min(1), date: recordDate,
  estimatedRangeKm: z.number().int().min(1).max(100000).nullable().default(null),
  actualDistanceKm: z.number().int().min(0).max(100000).nullable().default(null),
  distanceSource:z.enum(['TRIP_A','MANUAL','ODOMETER_CONFIRMED']).default('TRIP_A'),
  distanceConfirmed:z.boolean().default(false),
  distanceMode:z.enum(['odometer','trip']).default('odometer'),
  currentOdometerKm: z.number().int().min(0).max(10000000).nullable().default(null),
  liters: z.number().positive().max(10000),
  pricePerLiter: z.number().min(0).max(10000).default(0),
  totalCost: z.number().min(0).max(1000000).nullable().default(null),
  customPricePerLiter: z.number().positive().max(10000).nullable().default(null),
  dashboardKmPerLiter: z.number().positive().max(200).nullable().default(null),
  isFullTank: z.boolean(),
  notes: z.string().trim().max(1000).default('')
}).strict().refine(v=>v.totalCost!==null||v.customPricePerLiter!==null||v.pricePerLiter>0,'יש להזין סכום ששולם או מחיר לליטר.');
export const fuelDistanceInput=z.object({startRefuelId:z.string().min(1).max(64),source:z.enum(['TRIP_A','MANUAL','ODOMETER_CONFIRMED']),actualDistanceKm:z.number().int().positive().max(100000),confirmed:z.literal(true)}).strict();
export const policyInput = z.object({ vehicleId: z.string().min(1), type: z.enum(['Mandatory', 'Comprehensive', 'Third party']), provider: z.string().trim().max(100).default(''), annualCost: z.number().min(0).max(1000000), startDate: recordDate, endDate: recordDate, reminderDays:optionalReminderDays.default(null),reminderTime:clockTime.default('09:00') }).strict().refine(value=>value.endDate>=value.startDate,'תאריך סיום הביטוח חייב להיות לאחר תאריך ההתחלה.');
export const reminderInput = z.object({ vehicleId: z.string().min(1), type: z.literal('Test'), title: z.string().trim().min(1).max(150).default('טסט'), dueDate: recordDate, expiryDate:recordDate, cost: z.number().min(0).max(1000000).nullable().default(null), licenseFee:z.number().min(0).max(1000000),testFee:z.number().min(0).max(1000000),reminderDays:optionalReminderDays.default(null),reminderTime:clockTime.default('09:00'), notes: z.string().trim().max(2000).default('') }).strict().refine(value=>value.expiryDate>=value.dueDate,'תאריך גמר הטסט חייב להיות לאחר תאריך הביצוע.');
const recurrence = z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM']);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'יש לבחור צבע תקין.').transform(value=>value.toLowerCase());
export const eventInput = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.string().trim().min(1).max(30).default('אחר'),
  date: recordDate,
  endDate: recordDate.nullable().default(null),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null),
  allDay: z.boolean().default(true),
  color: color.default('#4f7cff'),
  eventTypeId: z.string().min(1).nullable().default(null),
  recurrence: recurrence.default('NONE'),
  recurrenceDays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  recurrenceUntil: recordDate.nullable().default(null),
  reminderMinutes: z.number().int().min(0).max(10080).nullable().default(null),
  notes: z.string().trim().max(2000).default(''),
  checklist: checklistSchema.optional()
}).strict()
  .refine(value => !value.endDate || value.endDate >= value.date, 'תאריך הסיום חייב להיות לאחר תאריך ההתחלה.')
  .refine(value => value.recurrence !== 'CUSTOM' || value.recurrenceDays.length > 0, 'יש לבחור לפחות יום אחד לחזרתיות מותאמת.');
export const eventTypeInput = z.object({name:z.string().trim().min(1).max(80),color:color.default('#4f7cff')}).strict();
export const nutritionInput = z.object({
  name: z.string().trim().min(1, 'Enter a food or meal name.').max(200),
  meal: z.string().trim().max(20).default('Other'),
  calories: z.number().int().min(0).max(100000),
  proteinG: z.number().min(0).max(10000),
  carbsG: z.number().min(0).max(10000).default(0),
  fatG: z.number().min(0).max(10000).default(0),
  quantity: z.number().positive().max(10000).default(1),
  unit: z.string().trim().min(1).max(30).default('מנה'),
  barcode: z.string().trim().max(40).default(''),
  foodKey: z.string().trim().max(160).nullable().default(null),
  source: z.string().trim().max(30).default('manual'),
  preferenceQuantity: z.number().positive().max(10000).nullable().default(null),
  preferenceUnit: z.enum(['grams','servings']).nullable().default(null),
  preferenceServingGrams: z.number().positive().max(10000).nullable().default(null),
  preferenceServingName: z.string().trim().max(40).nullable().default(null),
  date: recordDate
}).strict();
export const expenseInput = z.object({ vehicleId: z.string().min(1), type: z.enum(['Maintenance', 'Repair', 'Test', 'Parking', 'Tolls', 'Other']), title: z.string().trim().min(1).max(150), amount: z.number().min(0).max(1000000), date: recordDate, serviceOdometerKm:z.number().int().min(0).max(10000000).nullable().default(null),ownershipPeriod:z.enum(['BEFORE_PURCHASE','CURRENT_OWNERSHIP','UNKNOWN','UNKNOWN_LEGACY']).default('UNKNOWN_LEGACY'),paidBy:z.enum(['USER','PREVIOUS_OWNER','THIRD_PARTY','UNKNOWN','UNKNOWN_LEGACY']).default('UNKNOWN_LEGACY'),totalServiceCost:z.number().min(0).max(1000000).nullable().default(null),userPaidAmount:z.number().min(0).max(1000000).nullable().default(null),sourceProof:z.string().trim().max(500).default(''),nextServiceDate:recordDate.nullable().default(null),reminderDays:optionalReminderDays.default(null),reminderTime:clockTime.default('09:00'), notes: z.string().trim().max(2000).default('') }).strict().refine(value=>value.reminderDays===null||value.nextServiceDate!==null,'יש להזין מועד לטיפול הבא כדי להפעיל התראה.').refine(value=>value.paidBy!=='USER'||value.userPaidAmount!==null||value.totalServiceCost!==null||value.amount>0,'יש להזין כמה שילמת בפועל.');
export const carWashInput=z.object({vehicleId:z.string().min(1),date:recordDate,amount:z.number().min(0.01).max(1000000).refine(value=>Math.abs(value*100-Math.round(value*100))<0.0000001,'עלות השטיפה צריכה להיות בשתי ספרות אחרי הנקודה לכל היותר'),washType:z.enum(['','Exterior','InteriorExterior','Premium','Detailing','Other']).default(''),location:z.string().trim().max(200).default(''),notes:z.string().trim().max(2000).default('')}).strict();
export const goalInput = z.object({
  waterGoalMl: z.number().int().min(1).max(20000).nullable().optional(),
  waterDayStart: wholeHour.optional(),
  waterDayEnd: wholeHour.optional(),
  waterPaceIntervalHours: z.union([z.literal(2), z.literal(4)]).optional(),
  calorieGoal: z.number().int().min(1).max(20000).nullable().optional(),
  proteinGoalG: z.number().int().min(1).max(2000).nullable().optional(),
  nutritionGoalMode: z.enum(['auto','manual']).optional(),
  age: z.number().int().min(13).max(120).nullable().optional(),
  sex: z.enum(['male', 'female']).nullable().optional(),
  heightCm: z.number().int().min(100).max(250).nullable().optional(),
  weightKg: z.number().min(30).max(400).nullable().optional(),
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']).nullable().optional(),
  weeklyWorkouts: z.number().int().min(0).max(5).nullable().optional(),
  weightGoal: z.enum(['lose', 'maintain', 'gain']).nullable().optional()
}).strict().refine(input => Object.keys(input).length > 0, 'Enter a goal.').refine(input => !input.waterDayStart || !input.waterDayEnd || input.waterDayEnd > input.waterDayStart, 'שעת הסיום חייבת להיות מאוחרת משעת ההתחלה.');
export type RecordKind = 'car-washes' | 'water' | 'vehicles' | 'fuel' | 'nutrition' | 'policies' | 'reminders' | 'expenses' | 'events' | 'event-types';
export type ModuleValue = string | number | boolean | null | number[];
export type ModuleRecord = { id: string; [key: string]: ModuleValue };
