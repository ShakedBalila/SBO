import {purgeExpiredAccounts} from '@/lib/account-maintenance';
import {sendPush,type PushTarget} from '@/lib/push-delivery';
import { after, NextResponse } from "next/server";
import webpush from "web-push";
import { db } from "@/lib/db";
import { waterReminderDue } from "@/lib/water-reminders";
import { vehicleReminderDue } from "@/lib/vehicle-reminders";
import {notificationDiagnosticLocal,notificationIsDue,notificationLocalParts,scheduledNotification,recentNotificationSlots,calendarReminderGraceMs,calendarReminderKey} from '@/lib/notification-schedule';
import {calendarEventStarts,occurrenceReminderAllowed} from '@/lib/calendar-occurrence';

import {expireFoodPhotoDrafts} from '@/lib/food-photo-maintenance';

export const dynamic="force-dynamic";
const DAY=86400000;
function shift(value:string,days:number){const d=new Date(`${value}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function occurs(item:{start:string;end?:string|null;recurrence:string;days:number[];until?:string|null},date:string){const end=item.end??item.start,duration=Math.max(0,Math.round((new Date(`${end}T00:00:00Z`).getTime()-new Date(`${item.start}T00:00:00Z`).getTime())/DAY));for(let offset=0;offset<=duration;offset++){const anchor=shift(date,-offset);if(anchor<item.start||(item.until&&anchor>item.until))continue;const current=new Date(`${anchor}T00:00:00Z`),base=new Date(`${item.start}T00:00:00Z`);if(item.recurrence==="NONE"&&anchor===item.start)return true;if(item.recurrence==="DAILY")return true;if(item.recurrence==="WEEKLY"&&current.getUTCDay()===base.getUTCDay())return true;if(item.recurrence==="MONTHLY"&&current.getUTCDate()===base.getUTCDate())return true;if(item.recurrence==="YEARLY"&&current.getUTCMonth()===base.getUTCMonth()&&current.getUTCDate()===base.getUTCDate())return true;if(item.recurrence==="CUSTOM"&&item.days.includes(current.getUTCDay()))return true;}return false;}

async function deliver(subscriptions:PushTarget[],occurrenceKey:string,payload:object,diagnostic:{scheduledAt:Date;localDue:string;timeZone:string;source:string;leadMinutes:number}){let delivered=0;for(const sub of subscriptions)if(await sendPush(sub,occurrenceKey,payload,diagnostic))delivered++;return delivered;}

export async function POST(request:Request){
  if(!process.env.DISPATCH_SECRET||request.headers.get("authorization")!==`Bearer ${process.env.DISPATCH_SECRET}`)return NextResponse.json({error:"Unauthorized"},{status:401});
  const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,privateKey=process.env.VAPID_PRIVATE_KEY;
  if(!publicKey||!privateKey)return NextResponse.json({error:"Push keys are not configured"},{status:503});
  const current=new Date(),monthStart=new Date(Date.UTC(current.getUTCFullYear(),current.getUTCMonth(),1));
  after(async () => {
    const maintenance = await Promise.allSettled([
      purgeExpiredAccounts(),
      expireFoodPhotoDrafts(),
      db.task.deleteMany({where:{deletedAt:{lt:monthStart}}}),
    ]);
    if (maintenance.some(result => result.status === 'rejected')) console.error('SBO reminder maintenance failed');
  });
  webpush.setVapidDetails("mailto:sbo.notifications@gmail.com",publicKey,privateKey);
  const now=Date.now(),users=await db.user.findMany({where:{status:'active',settings:{notificationsEnabled:true},pushSubscriptions:{some:{enabled:true}}},include:{settings:true,pushSubscriptions:{where:{enabled:true}},tasks:{where:{deletedAt:null,reminderMinutes:{not:null},startTime:{not:null},status:{notIn:["DONE","CANCELLED"]}}},calendarEvents:{where:{reminderMinutes:{not:null},time:{not:null}}},vehicleExpenses:{where:{vehicle:{archivedAt:null},nextServiceDate:{not:null},reminderDays:{not:null}},include:{vehicle:{select:{name:true,remindersResumedAt:true}}}},vehiclePolicies:{where:{vehicle:{archivedAt:null},reminderDays:{not:null}},include:{vehicle:{select:{name:true,remindersResumedAt:true}}}},vehicleReminders:{where:{vehicle:{archivedAt:null},type:"Test",expiryDate:{not:null},reminderDays:{not:null}},include:{vehicle:{select:{name:true,remindersResumedAt:true}}}}}});
  let sent=0;
  for(const user of users){const overrides=await db.reminderOverride.findMany({where:{userId:user.id}});const suppressed=(source:string,id:string,scheduledAt?:Date)=>overrides.some(o=>o.source===source&&o.sourceId===id&&(!o.enabled||Boolean(scheduledAt&&o.resumedAt&&scheduledAt<o.resumedAt)));const zone=user.settings?.timezone??"Asia/Jerusalem",parts=notificationLocalParts(new Date(now),zone),today=`${parts.year}-${parts.month}-${parts.day}`;const items=[...user.tasks.filter(t=>t.startDate&&t.startTime&&t.reminderMinutes!==null).map(t=>({kind:"task",id:t.id,title:t.title,start:t.startDate!.toISOString().slice(0,10),end:t.endDate?.toISOString().slice(0,10),time:t.startTime!,reminder:t.reminderMinutes!,recurrence:t.recurrence,days:t.recurrenceDays,until:t.recurrenceUntil?.toISOString().slice(0,10)})),...user.calendarEvents.filter(e=>e.time).map(e=>({kind:"event",id:e.id,title:e.title,start:e.date.toISOString().slice(0,10),end:e.endDate?.toISOString().slice(0,10),time:e.time!,reminder:e.reminderMinutes??0,recurrence:e.recurrence,days:e.recurrenceDays,until:e.recurrenceUntil?.toISOString().slice(0,10)}))];
    for (const item of items) {
      if (suppressed(item.kind,item.id)) continue;
      for (let ahead=-1; ahead<=7; ahead++) {
        const date=shift(today,ahead);
        if (!occurs(item,date)) continue;
        const scheduledAt=scheduledNotification({date,time:item.time,timeZone:zone,leadMinutes:item.reminder});
        if (!notificationIsDue(new Date(now),scheduledAt,calendarReminderGraceMs) || suppressed(item.kind,item.id,scheduledAt)) continue;
        const checkOccurrence=item.kind==='event'?async ()=>{
          const starts=calendarEventStarts({date:item.start,endDate:item.end,recurrence:item.recurrence,recurrenceDays:item.days,recurrenceUntil:item.until},date);
          const statuses=await db.calendarEventOccurrence.findMany({
            where:{eventId:item.id,date:{in:starts.map(start=>new Date(start))}},
            select:{date:true,cancelled:true,restoredAt:true},
          });
          const byDate=new Map(statuses.map(status=>[status.date.toISOString().slice(0,10),status]));
          return starts.some(start=>occurrenceReminderAllowed(byDate.get(start),scheduledAt));
        }:undefined;
        if(checkOccurrence&&!await checkOccurrence())continue;
        const legacyKey=`${item.kind}:${item.id}:${date}`;
        const occurrenceKey=calendarReminderKey(item.kind,item.id,date,scheduledAt);
        // Older deployments used only the event date. Preserve deduplication for
        // an already delivered slot while allowing an explicit new alarm time.
        const previous=await db.pushDelivery.findMany({
          where:{occurrenceKey:legacyKey,scheduledAtUtc:scheduledAt,subscriptionId:{in:user.pushSubscriptions.map(sub=>sub.id)}},
          select:{subscriptionId:true},
        });
        const delivered=new Set(previous.map(row=>row.subscriptionId));
        for (const sub of user.pushSubscriptions) {
          if (delivered.has(sub.id)) continue;
          const ok = await sendPush(sub,occurrenceKey,{
            title:item.title,
            body:'',
            url:'/tasks',
            tag:occurrenceKey,
          },{
            scheduledAt,
            localDue:notificationDiagnosticLocal(date,item.time,zone,item.reminder),
            timeZone:zone,
            source:item.kind,
            leadMinutes:item.reminder,
          },false,undefined,calendarReminderGraceMs,checkOccurrence);
          if (ok) sent++;
        }
      }
    }

    const settings=user.settings;
    const recent=recentNotificationSlots(new Date(now),zone);
    if(settings?.waterReminderEnabled&&!suppressed('water',user.id))for(const slot of recent){
      const [hour,minute]=slot.time.split(':').map(Number);
      if(!waterReminderDue(hour,minute,settings.waterReminderStart,settings.waterReminderEnd,settings.waterReminderIntervalMinutes)||suppressed('water',user.id,slot.scheduledAt))continue;
      const occurrenceKey=`water:${slot.date}:${slot.time}:${settings.waterReminderIntervalMinutes}`;
      sent+=await deliver(user.pushSubscriptions,occurrenceKey,{title:'SBO · תזכורת מים',body:'אל תשכח לשתות מים',url:'/water',tag:'water-reminder'},{scheduledAt:slot.scheduledAt,localDue:notificationDiagnosticLocal(slot.date,slot.time,zone),timeZone:zone,source:'water',leadMinutes:0});
    }
    if(settings?.creatineReminderEnabled&&!suppressed('creatine',user.id))for(const slot of recent){
      if(slot.time!==settings.creatineReminderTime||suppressed('creatine',user.id,slot.scheduledAt))continue;
      const occurrenceKey=`creatine:${slot.date}:${settings.creatineReminderTime}`;
      sent+=await deliver(user.pushSubscriptions,occurrenceKey,{title:'SBO · תזכורת קראטין',body:'הגיע הזמן לקחת קראטין',url:'/workouts#creatine',tag:'creatine-reminder'},{scheduledAt:slot.scheduledAt,localDue:notificationDiagnosticLocal(slot.date,slot.time,zone),timeZone:zone,source:'creatine',leadMinutes:0});
    }
    if(settings?.vehicleReminderEnabled){
      const vehicleItems=[...user.vehicleExpenses.map(item=>({kind:'service',id:item.id,title:`טיפול קרוב: ${item.title}`,vehicle:item.vehicle.name,resumedAt:item.vehicle.remindersResumedAt,end:item.nextServiceDate!.toISOString().slice(0,10),days:item.reminderDays!,time:item.reminderTime})),...user.vehiclePolicies.map(item=>({kind:'policy',id:item.id,title:`ביטוח ${item.type==='Mandatory'?'חובה':item.type==='Comprehensive'?'מקיף':'צד ג׳'} מסתיים`,vehicle:item.vehicle.name,resumedAt:item.vehicle.remindersResumedAt,end:item.endDate.toISOString().slice(0,10),days:item.reminderDays!,time:item.reminderTime})),...user.vehicleReminders.map(item=>({kind:'test',id:item.id,title:'תוקף הטסט מסתיים',vehicle:item.vehicle.name,resumedAt:item.vehicle.remindersResumedAt,end:item.expiryDate!.toISOString().slice(0,10),days:item.reminderDays!,time:item.reminderTime}))];
      for(const item of vehicleItems){if(suppressed(item.kind,item.id))continue;const notifyDate=shift(item.end,-item.days);if(!vehicleReminderDue(new Date(now),item.end,item.days,item.time,zone))continue;const occurrenceKey=`car:${item.kind}:${item.id}:${item.end}`,scheduledAt=scheduledNotification({date:notifyDate,time:item.time,timeZone:zone});if(suppressed(item.kind,item.id,scheduledAt)||item.resumedAt&&scheduledAt<item.resumedAt)continue;sent+=await deliver(user.pushSubscriptions,occurrenceKey,{title:"SBO · תזכורת רכב",body:"פתח את SBO לצפייה בפרטים",url:'/car',tag:`car-${item.kind}-${item.id}`},{scheduledAt,localDue:notificationDiagnosticLocal(notifyDate,item.time,zone),timeZone:zone,source:`vehicle-${item.kind}`,leadMinutes:0});}
    }
  }
  return NextResponse.json({ok:true,sent});
}
