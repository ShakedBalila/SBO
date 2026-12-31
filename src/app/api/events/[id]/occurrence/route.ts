import {z} from 'zod';
import {accountSession} from '@/lib/account-security';
import {calendarEventStarts} from '@/lib/calendar-occurrence';
import {db} from '@/lib/db';
import {apiError,checkOrigin,HttpError,jsonBody} from '@/lib/http';
import {recordDate} from '@/lib/modules';

const occurrenceInput=z.object({date:recordDate,cancelled:z.boolean()}).strict();

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
  try{
    checkOrigin(request);
    const {userId}=await accountSession();
    const {id}=await params;
    const {date,cancelled}=occurrenceInput.parse(await jsonBody(request));
    const event=await db.calendarEvent.findFirst({
      where:{id,userId},select:{date:true,endDate:true,recurrence:true,recurrenceDays:true,recurrenceUntil:true},
    });
    if(!event||!calendarEventStarts({
      ...event,date:event.date.toISOString().slice(0,10),
      endDate:event.endDate?.toISOString().slice(0,10),
      recurrenceUntil:event.recurrenceUntil?.toISOString().slice(0,10),
    },date).includes(date))throw new HttpError(404,'לא נמצא מופע של האירוע בתאריך הזה.');

    const key={eventId:id,date:new Date(date)};
    if(cancelled){
      await db.calendarEventOccurrence.upsert({
        where:{eventId_date:key},create:key,update:{cancelled:true,restoredAt:null},
      });
    }else{
      await db.calendarEventOccurrence.updateMany({
        where:{...key,cancelled:true},data:{cancelled:false,restoredAt:new Date()},
      });
    }
    return Response.json({cancelled});
  }catch(error){return apiError(error);}
}
