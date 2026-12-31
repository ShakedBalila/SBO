import { readChecklist } from '@/lib/checklist';
import { movies } from '@/lib/movies';
import { legacyMovieNames } from '@/lib/legacy-movie-names';
import {OnboardingPrompt} from '@/components/onboarding';
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { todayIn } from "@/lib/tasks";
import { TasksWorkspace } from "./tasks-workspace";
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ new?: string; movie?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const movie = params.movie ? movies.find(item=>item.id===params.movie||item.title===params.movie||item.legacyTitle===params.movie) : undefined;
  const movieName=movie?.name??(params.movie&&Object.hasOwn(legacyMovieNames,params.movie)?legacyMovieNames[params.movie]:undefined);
  const [tasks, events,eventTypes,hiddenLinks] = await Promise.all([
    db.task.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    db.calendarEvent.findMany({ where: { userId: user.id }, orderBy: { date: 'asc' }, take: 500, include:{occurrenceStatuses:{where:{cancelled:true},select:{date:true}}} }),
    db.eventType.findMany({where:{userId:user.id},orderBy:{createdAt:'asc'}}),
    db.workoutLink.findMany({where:{userId:user.id,hidden:true},select:{sourceKind:true,sourceId:true}})
  ]);
  const timezone=user.settings?.timezone??"Asia/Jerusalem";
  const hiddenTasks=new Set(hiddenLinks.filter(l=>l.sourceKind==='task').map(l=>l.sourceId));
  for(const task of tasks)if(hiddenTasks.has(task.id))task.showOnCalendar=false;
  const hiddenEvents=new Set(hiddenLinks.filter(l=>l.sourceKind==='event').map(l=>l.sourceId));
  const cancelledEvents=Object.fromEntries(events.filter(event=>event.occurrenceStatuses.length).map(event=>[event.id,event.occurrenceStatuses.map(status=>status.date.toISOString().slice(0,10))]));
  return <><OnboardingPrompt status={user.settings?.onboardingStatus??'complete'}/><TasksWorkspace cancelledEvents={cancelledEvents} initialTasks={tasks.map(t => ({ id:t.id,title:t.title,description:t.description,status:t.status,priority:t.priority,startDate:t.startDate?.toISOString().slice(0,10)??null,endDate:t.endDate?.toISOString().slice(0,10)??null,startTime:t.startTime,endTime:t.endTime,color:t.color,category:t.category,recurrence:t.recurrence,recurrenceDays:t.recurrenceDays,recurrenceUntil:t.recurrenceUntil?.toISOString().slice(0,10)??null,showOnCalendar:t.showOnCalendar,reminderMinutes:t.reminderMinutes,checklist:readChecklist(t.checklist),seriesId:t.seriesId,createdAt:t.createdAt.toISOString(),completedAt:t.completedAt?.toISOString()??null,deletedAt:t.deletedAt?.toISOString()??null }))} events={events.filter(e=>!hiddenEvents.has(e.id)).map(e => ({ id:e.id,title:e.title,type:e.type,date:e.date.toISOString().slice(0,10),endDate:e.endDate?.toISOString().slice(0,10)??null,time:e.time,endTime:e.endTime,allDay:e.allDay,color:e.color,eventTypeId:e.eventTypeId,recurrence:e.recurrence,recurrenceDays:e.recurrenceDays,recurrenceUntil:e.recurrenceUntil?.toISOString().slice(0,10)??null,reminderMinutes:e.reminderMinutes,notes:e.notes,checklist:JSON.stringify(readChecklist(e.checklist)) }))} eventTypes={eventTypes.map(type=>({id:type.id,name:type.name,color:type.color}))} today={todayIn(timezone)} initiallyOpen={params.new==="1"} movieName={movieName}/></>;
}


