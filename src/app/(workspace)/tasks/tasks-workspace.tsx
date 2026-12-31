"use client";
import {eventChipStyle} from '@/lib/event-colors';
import {ChecklistEditor} from '@/components/checklist-editor';
import {TimePicker} from "@/components/time-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Check, Trash2, X, CheckCheck, CalendarDays, ListChecks, ChevronLeft, ChevronRight, LoaderCircle, RotateCcw } from "lucide-react";
import { TaskDTO, TaskInput, taskStatuses, taskPriorities, recurrences } from "@/lib/tasks";
import { copy } from "@/lib/copy";
import { MonthCalendar, sundayWeek, calendarOccurrence } from "@/components/month-calendar";
import {calendarEventStarts,type CancelledCalendarEvents} from "@/lib/calendar-occurrence";
import type { ModuleRecord } from "@/lib/modules";
import { IsraeliDatePicker } from "@/components/israeli-date-picker";

const blank: TaskInput = { title:"", description:"", status:"IN_PROGRESS", priority:"MEDIUM", startDate:null, endDate:null, recurrence:"NONE", recurrenceDays:[], recurrenceUntil:null, startTime:null, endTime:null, color:null, category:null, showOnCalendar:false, reminderMinutes:null };
type Filter = "All" | "Today" | "Day" | "Week" | "Upcoming" | "Overdue" | "Completed" | "Deleted";
const filterLabels: Record<Filter,string> = { All:"פתוחות", Today:"היום", Day:"ליום שנבחר", Week:"שבוע", Upcoming:"משימות עתידיות", Overdue:"באיחור", Completed:"משימות שהסתיימו", Deleted:"משימות שנמחקו" };
const quickFilters = ["Today","Overdue","All"] as const;
const extraFilters = ["Day","Week","Upcoming","Completed","Deleted"] as const;
const dateLabel = new Intl.DateTimeFormat("he-IL",{dateStyle:"medium",timeZone:"UTC"});
const priorityOrder: Record<TaskDTO["priority"],number> = {URGENT:0,HIGH:1,MEDIUM:2,LOW:3};
const recurrenceLabels: Record<string,string> = { NONE:"ללא חזרתיות", DAILY:"יומי", WEEKLY:"שבועי", MONTHLY:"חודשי", YEARLY:"שנתי", CUSTOM:"מותאם אישית" };
const days = [{v:0,l:"א׳"},{v:1,l:"ב׳"},{v:2,l:"ג׳"},{v:3,l:"ד׳"},{v:4,l:"ה׳"},{v:5,l:"ו׳"},{v:6,l:"ש׳"}];
const taskOccurs=(task:TaskDTO,date:string)=>calendarOccurrence(task as unknown as Record<string,unknown>,date).occurs;
function shiftDate(date:string,days:number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate()+days);
  return value.toISOString().slice(0,10);
}
function startOfWeek(date:string) {
  return shiftDate(date,-new Date(`${date}T00:00:00Z`).getUTCDay());
}
const isOpen = (task:TaskDTO) => task.status!=="DONE" && task.status!=="CANCELLED";
function closeOnBackdrop(event:React.MouseEvent<HTMLDialogElement>){if(event.target===event.currentTarget)event.currentTarget.close();}

export function TasksWorkspace({ initialTasks, events,eventTypes,cancelledEvents,today, initiallyOpen, movieName }: { initialTasks:TaskDTO[]; events:ModuleRecord[];eventTypes:ModuleRecord[];cancelledEvents:CancelledCalendarEvents;today:string;initiallyOpen:boolean;movieName?:string }) {
  const router=useRouter();
  const [selecting,setSelecting]=useState(false);
  const [view,setView]=useState<"calendar"|"tasks">("calendar");
  const [filter,setFilter]=useState<Filter>("Today"), [query,setQuery]=useState(""), [priority,setPriority]=useState("ALL");
  const [weekStart,setWeekStart]=useState(()=>startOfWeek(today));
  const [editing,setEditing]=useState<TaskDTO|null>(null), [form,setForm]=useState<TaskInput>(blank), [busy,setBusy]=useState(false), [ready,setReady]=useState(false), [error,setError]=useState(""), [notice,setNotice]=useState("");
  const [removing,setRemoving]=useState<TaskDTO|null>(null),[selected,setSelected]=useState<Set<string>>(new Set());
  const [calendarDate,setCalendarDate]=useState(today);
  const [createEventKey,setCreateEventKey]=useState(0),[manageEventTypesKey,setManageEventTypesKey]=useState(0);
  const [editorVersion,setEditorVersion]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null), deleteDialog=useRef<HTMLDialogElement>(null);
  const taskViewButton=useRef<HTMLButtonElement>(null);

  useEffect(()=>setReady(true),[]);
  useEffect(()=>{if(initiallyOpen){openEditor();router.replace("/tasks",{scroll:false});}},[initiallyOpen,router]);
  const selectedWeekDates=Array.from({length:7},(_,index)=>shiftDate(weekStart,index));
  const week=sundayWeek(selectedWeekDates[6]);
  const weeklyEvents=filter==='Week'?events.flatMap(event=>
    [...new Set(selectedWeekDates.flatMap(date=>calendarEventStarts(event,date)))].map(date=>({event,date}))
  ):[];
  const activeTasks=useMemo(()=>initialTasks.filter(t=>!t.deletedAt),[initialTasks]);
  const isOverdue=(task:TaskDTO)=>isOpen(task)&&!!task.startDate&&task.recurrence==="NONE"&&(task.endDate??task.startDate)<today;
  const openTasks=activeTasks.filter(isOpen);
  const todayCount=openTasks.filter(task=>taskOccurs(task,today)).length;
  const overdueCount=openTasks.filter(isOverdue).length;
  const weekLabel=`${dateLabel.format(new Date(weekStart))} – ${dateLabel.format(new Date(selectedWeekDates[6]))}`;
  const queryText=query.trim().toLowerCase();
  const visible=(filter==="Deleted"?initialTasks.filter(task=>task.deletedAt):filter==="Completed"?activeTasks.filter(task=>task.status==="DONE"):openTasks)
    .filter(task=>{
      if ((priority!=="ALL"&&task.priority!==priority)||!`${task.title} ${task.description}`.toLowerCase().includes(queryText)) return false;
      switch (filter) {
        case "Today": return taskOccurs(task,today);
        case "Day": return taskOccurs(task,calendarDate);
        case "Week": return selectedWeekDates.some(date=>taskOccurs(task,date));
        case "Upcoming": return Boolean(task.startDate&&task.startDate>today);
        case "Overdue": return isOverdue(task);
        default: return true;
      }
    })
    .sort((a,b)=>{
      const priorityDelta=priorityOrder[a.priority]-priorityOrder[b.priority];
      const dateDelta=(a.startDate??"9999-12-31").localeCompare(b.startDate??"9999-12-31");
      return (filter==="Today"||filter==="Day"?priorityDelta||dateDelta:dateDelta||priorityDelta)
        ||(a.startTime??"99").localeCompare(b.startTime??"99");
    });
  const groups: {title:string; tasks:TaskDTO[]}[] = [
    {title:'היום',tasks:[]},
    {title:'באיחור',tasks:[]},
    {title:'ללא תאריך',tasks:[]},
    {title:'מתוזמנות',tasks:[]},
  ];
  for (const task of visible) {
    const group = taskOccurs(task,today) ? 0 : isOverdue(task) ? 1 : !task.startDate ? 2 : 3;
    groups[group].tasks.push(task);
  }
  const displayedGroups = filter==='All' ? groups.filter(group=>group.tasks.length) : [{title:'',tasks:visible}];
  function selectFilter(next:Filter) {
    setSelected(new Set());
    setFilter(next);
  }
  function openTaskView(next:Filter) {
    selectFilter(next);
    setView("tasks");
    taskViewButton.current?.focus();
  }



  async function mutate(url:string,method:string,data?:TaskInput){setBusy(true);setError("");setNotice("");try{const response=await fetch(url,{method,headers:{"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});const result=await response.json();if(!response.ok)throw new Error(result.error);router.refresh();return true;}catch(e){setError(e instanceof Error?e.message:"לא ניתן להתחבר. השינויים לא נשמרו.");return false;}finally{setBusy(false);}}
  function normalized(taskForm:TaskInput):TaskInput{return {...taskForm,status:taskForm.status==="TODO"?"IN_PROGRESS":taskForm.status,endDate:taskForm.startDate,endTime:null,reminderMinutes:taskForm.startTime?(taskForm.reminderMinutes??0):null};}
  function openEditor(task:TaskDTO|null=null){const creationDate=view==="tasks"&&filter==="Today"?today:calendarDate;setEditing(task);setError("");setEditorVersion(value=>value+1);setForm(task?{title:task.title,description:task.description,status:task.status==="TODO"?"IN_PROGRESS":task.status,priority:task.priority,startDate:task.startDate,endDate:task.startDate,recurrence:task.recurrence,recurrenceDays:task.recurrenceDays,recurrenceUntil:task.recurrenceUntil,startTime:task.startTime,endTime:null,color:task.color,category:task.category,showOnCalendar:task.showOnCalendar,reminderMinutes:task.startTime?(task.reminderMinutes??0):null,checklist:task.checklist??[]}:{...blank,startDate:creationDate,endDate:creationDate,showOnCalendar:true,recurrenceDays:[]});dialog.current?.showModal();}
  async function submit(event:React.FormEvent){event.preventDefault();if(form.startTime&&!form.startDate){setError("כדי לקבל התראה יש לבחור גם תאריך משימה.");return;}if(await mutate(editing?`/api/tasks/${editing.id}`:"/api/tasks",editing?"PATCH":"POST",normalized(form))){dialog.current?.close();setNotice(editing?"המשימה עודכנה.":"המשימה נוספה.");}}
  async function complete(task:TaskDTO){const payload:TaskInput={title:task.title,description:task.description,status:task.status==="DONE"?"IN_PROGRESS":"DONE",priority:task.priority,startDate:task.startDate,endDate:task.endDate,startTime:task.startTime,endTime:task.endTime,color:task.color,category:task.category,showOnCalendar:task.showOnCalendar,recurrence:task.recurrence,recurrenceDays:task.recurrenceDays,recurrenceUntil:task.recurrenceUntil,reminderMinutes:task.reminderMinutes};if(await mutate(`/api/tasks/${task.id}`,"PATCH",payload))setNotice(task.status==="DONE"?"המשימה נפתחה מחדש.":"המשימה הסתיימה.");}
  async function restore(task:TaskDTO){if(await mutate(`/api/tasks/${task.id}/restore`,"POST"))setNotice("המשימה שוחזרה.");}
  async function bulk(action:'delete'|'restore'|'status',status?:TaskInput['status']){if(!selected.size)return;setBusy(true);setError('');try{const response=await fetch('/api/tasks/bulk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,ids:[...selected],...(status?{status}:{})})});const body=await response.json();if(!response.ok)throw new Error(body.error);setSelected(new Set());setNotice(action==='delete'?'המשימות שנבחרו נמחקו.':action==='restore'?'המשימות שנבחרו שוחזרו.':'הסטטוס עודכן בכל המשימות שנבחרו.');router.refresh();}catch(e){setError(e instanceof Error?e.message:'הפעולה נכשלה.');}finally{setBusy(false);}}
  function moveWeek(delta:number){setWeekStart(value=>shiftDate(value,delta*7));selectFilter("Week");}

  return <div className="tasks-workspace">
    <header className="page-heading compact-heading"><div><h1>משימות ואירועים</h1></div></header>
    <div className="time-primary-actions">
      <button className="button primary" disabled={!ready} onClick={()=>openEditor()}>יצירת משימה <Plus size={18}/></button>
      <button className="button secondary" disabled={!ready} onClick={()=>{if(view==="tasks"&&filter==="Today")setCalendarDate(today);setCreateEventKey(v=>v+1);}}>יצירת אירוע <Plus size={18}/></button>
      <button type="button" className="button secondary" aria-haspopup="dialog" disabled={!ready} onClick={()=>setManageEventTypesKey(v=>v+1)}>בנק אירועים <CalendarDays size={18} aria-hidden="true"/></button>
    </div>
    <div className="task-view-switch" role="group" aria-label="תצוגה">
      <button type="button" aria-pressed={view==="calendar"} onClick={()=>setView("calendar")}><CalendarDays size={17}/>לוח שנה</button>
      <button type="button" ref={taskViewButton} aria-pressed={view==="tasks"} onClick={()=>setView("tasks")}><ListChecks size={17}/>משימות <span aria-label="משימות פתוחות להיום">{todayCount}</span></button>
    </div>
    <MonthCalendar movieName={movieName} visible={view==="calendar"} tasks={activeTasks} events={events} eventTypes={eventTypes} cancelledEvents={cancelledEvents} today={today} selectedDate={calendarDate} onSelectDate={setCalendarDate} createEventKey={createEventKey} manageEventTypesKey={manageEventTypesKey}
        onWeek={start=>{setWeekStart(start);openTaskView("Week");}}
        onDayTasks={()=>openTaskView(calendarDate===today?"Today":"Day")} onTaskClick={openEditor}/>
    <section className="task-panel" id="task-list" hidden={view!=="tasks"}>
      <div className="task-filter-bar">
        <div className="task-tabs" role="group" aria-label="סינון משימות">
          {quickFilters.map((item,index)=><button type="button" key={item} aria-pressed={filter===item} className={filter===item?"selected":""} onClick={()=>selectFilter(item)}>{filterLabels[item]} <span>{[todayCount,overdueCount,openTasks.length][index]}</span></button>)}
        </div>
        <label className="task-extra-filter"><span>תצוגות נוספות</span><select aria-label="תצוגות נוספות" value={quickFilters.some(item=>item===filter)?"":filter} onChange={e=>selectFilter(e.target.value as Filter)}>
          <option value="" disabled>תצוגות נוספות</option>{extraFilters.map(item=><option key={item} value={item}>{filterLabels[item]}</option>)}
        </select></label>
      </div>
      <div className="task-panel-heading">
        <h2>{filter==="Week"?"משימות השבוע":filter==="Day"?dateLabel.format(new Date(calendarDate)):filter==="Today"?"משימות להיום":filter==="All"?"משימות פתוחות":filterLabels[filter]}</h2>
        {filter==="Week"&&<div className="week-switcher"><button className="icon-button" aria-label="השבוע הקודם" onClick={()=>moveWeek(-1)}><ChevronRight/></button><strong>{weekLabel}</strong><button className="icon-button" aria-label="השבוע הבא" onClick={()=>moveWeek(1)}><ChevronLeft/></button></div>}
      </div>
      <div className="task-toolbar">
        <label className="search-field"><Search size={18}/><input aria-label="חיפוש משימות" placeholder="חיפוש משימה…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <details className="task-tools"><summary>אפשרויות</summary><div>
          <select aria-label="סינון לפי חשיבות" value={priority} onChange={e=>setPriority(e.target.value)}><option value="ALL">כל רמות החשיבות</option>{taskPriorities.map(p=><option key={p} value={p}>{copy.priority[p]}</option>)}</select>
          <button type="button" className="button ghost" aria-pressed={selecting} onClick={()=>{setSelecting(!selecting);setSelected(new Set());}}>{selecting?"סיום בחירה":"בחירה מרובה"}</button>
        </div></details>
      </div>
      {selected.size>0&&<div className="bulk-actions"><strong>{selected.size} משימות נבחרו</strong>{filter==="Deleted"?<button className="button secondary" disabled={busy} onClick={()=>void bulk('restore')}><RotateCcw size={16}/>שחזור המשימות</button>:<><select defaultValue="" aria-label="עדכון סטטוס למשימות שנבחרו" onChange={e=>{if(e.target.value)void bulk('status',e.target.value as TaskInput['status']);e.target.value='';}}><option value="">שינוי סטטוס…</option>{taskStatuses.map(status=><option key={status} value={status}>{copy.status[status]}</option>)}</select><button className="button danger" disabled={busy} onClick={()=>void bulk('delete')}>מחיקה <Trash2 size={16}/></button></>}<button className="button ghost" onClick={()=>setSelected(new Set())}>ביטול בחירה</button></div>}<div className="feedback" aria-live="polite">{notice}</div>{error&&!dialog.current?.open&&!deleteDialog.current?.open&&<p className="error-text panel-error">{error}</p>}
      {visible.length>0 && <div className="task-list">
        {displayedGroups.map(group=><section className="task-group" key={group.title}>
          {group.title&&<h3 className="task-group-title">{group.title}<span>{group.tasks.length}</span></h3>}
          {group.tasks.map(task=>{
            const done=task.status==="DONE", overdue=isOverdue(task), checked=selected.has(task.id);
            return <article className={["task-row",done?"is-done":"",overdue?"is-overdue":"",task.deletedAt?"is-deleted":"",checked?"selected-row":""].join(" ")} key={task.id}>
              <div className="task-row-controls">
                {selecting&&<button type="button" role="checkbox" aria-checked={checked} aria-label={`בחירת ${task.title} לפעולה מרובה`} className={`modern-check selection-check ${checked?"checked":""}`} onClick={()=>setSelected(current=>{
                  const next=new Set(current);
                  if (next.has(task.id)) next.delete(task.id);
                  else next.add(task.id);
                  return next;
                })}><i/></button>}
                {!task.deletedAt&&<button type="button" className={`task-check ${done?"checked":""}`} disabled={busy||!ready} onClick={()=>complete(task)} aria-label={`${done?"פתיחת":"סיום"} ${task.title}`}>{done&&<Check size={15}/>}</button>}
              </div>
              <div className="task-content">
                <h3>{task.deletedAt?task.title:<button type="button" className="task-title-button" onClick={()=>openEditor(task)}>{task.title}</button>}</h3>
                {task.description&&<p>{task.description}</p>}
                <div className="task-meta">
                  {task.startDate&&<span><CalendarDays size={13}/>{task.startDate===today?"היום":dateLabel.format(new Date(task.startDate))}{task.startTime?` · התראה ${task.startTime}`:""}</span>}
                  {task.recurrence!=="NONE"&&<span>{recurrenceLabels[task.recurrence]}</span>}
                  {!task.showOnCalendar&&<span>לא מוצג בלוח</span>}
                </div>
              </div>
              <span className={`badge ${task.deletedAt?"deleted-badge":done?"completed-badge":overdue?"overdue-badge":`priority-${task.priority.toLowerCase()}`}`}>
                {task.deletedAt?"נמחקה":done?"הושלמה":overdue?"באיחור":copy.priority[task.priority]}
              </span>
              <div className="row-actions">{task.deletedAt?
                <button type="button" className="button ghost restore-button" disabled={busy} onClick={()=>restore(task)}><RotateCcw size={16}/>שחזור</button>:
                <button type="button" className="icon-button" disabled={busy} aria-label={`מחיקת ${task.title}`} onClick={()=>{setRemoving(task);deleteDialog.current?.showModal();}}><Trash2 size={16}/></button>
              }</div>
            </article>;
          })}
        </section>)}
      </div>}
      {!visible.length&&!weeklyEvents.length&&<div className="tasks-empty">
        <CheckCheck size={30}/>
        <h3>{queryText||priority!=="ALL"?"אין משימות שמתאימות לסינון":filter==="Today"?"אין משימות פתוחות להיום":filter==="Overdue"?"אין משימות באיחור":"אין משימות ברשימה הזאת"}</h3>
      </div>}
      {filter==="Week"&&weeklyEvents.length>0&&<div className="weekly-events"><h3>אירועים בשבוע {week}</h3>
        {weeklyEvents.map(({event,date})=><article className="event-item" data-cancelled={cancelledEvents[event.id]?.includes(date)||undefined} style={eventChipStyle(String(event.color??"#813a40"))} key={event.id+date}>
          <CalendarDays size={16}/><div><strong>{String(event.title)}</strong><small>{dateLabel.format(new Date(date))}{event.time?` · ${event.time}`:""} · {String(event.type??"אירוע")}{cancelledEvents[event.id]?.includes(date)?" · בוטל":""}</small></div>
        </article>)}
      </div>}
    </section>
    <dialog ref={dialog} className="modal task-editor-modal" onClick={closeOnBackdrop}><form onSubmit={submit}><div className="modal-heading"><div><span className="eyebrow">משימות</span><h2>{editing?"עריכת משימה":"יצירת משימה"}</h2></div><button type="button" className="icon-button" aria-label="סגירה" onClick={()=>dialog.current?.close()}><X/></button></div><h3 className="form-section-title">פרטי המשימה</h3><label>שם משימה<input autoFocus required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label className="task-description">תיאור משימה <span className="optional">(לא חובה)</span><textarea rows={2} maxLength={5000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><h3 className="form-section-title">פרמטרים ותזכורת</h3><div className="form-grid"><label>סטטוס משימה<select value={form.status} onChange={e=>setForm({...form,status:e.target.value as TaskInput["status"]})}>{taskStatuses.map(s=><option value={s} key={s}>{copy.status[s]}</option>)}</select></label><label>חשיבות המשימה<select value={form.priority} onChange={e=>setForm({...form,priority:e.target.value as TaskInput["priority"]})}>{taskPriorities.map(p=><option value={p} key={p}>{copy.priority[p]}</option>)}</select></label></div><div className="form-grid task-schedule-grid"><label>תאריך המשימה <span className="optional">(לא חובה)</span><IsraeliDatePicker label="תאריך המשימה" value={form.startDate} onChange={value=>setForm({...form,startDate:value,endDate:value})}/></label><label>שעת התראה <span className="optional">(לא חובה)</span><TimePicker label="שעת התראה" value={form.startTime??""} onChange={raw=>{const value=raw||null;setForm({...form,startTime:value,reminderMinutes:value?0:null});}}/></label></div><div className="form-grid recurrence-options"><label className="option-field recurrence-control"><span>חזרתיות</span><select value={form.recurrence} onChange={e=>{const recurrence=e.target.value as TaskInput["recurrence"];const chosenDate=recurrence!=="NONE"&&!form.startDate?today:form.startDate;setForm({...form,recurrence,startDate:chosenDate,endDate:chosenDate,recurrenceDays:recurrence==="CUSTOM"&&!form.recurrenceDays.length?[new Date(String(chosenDate??today)+"T00:00:00Z").getUTCDay()]:form.recurrenceDays});}}>{recurrences.map(value=><option key={value} value={value}>{recurrenceLabels[value]}</option>)}</select></label><label className="option-field calendar-visibility"><span>הצג בלוח השנה</span><button type="button" role="switch" aria-checked={form.showOnCalendar} className={form.showOnCalendar?'on':''} onClick={()=>setForm({...form,showOnCalendar:!form.showOnCalendar})}><i/></button></label>{form.recurrence!=="NONE"&&<label>חזרה עד <span className="optional">(לא חובה)</span><IsraeliDatePicker label="חזרה עד" value={form.recurrenceUntil} min={form.startDate} onChange={value=>setForm({...form,recurrenceUntil:value})}/></label>}</div>{form.recurrence==="CUSTOM"&&<fieldset className="weekday-picker"><legend>ימים בשבוע</legend>{days.map(day=><label key={day.v}><input type="checkbox" checked={form.recurrenceDays.includes(day.v)} onChange={()=>setForm({...form,recurrenceDays:form.recurrenceDays.includes(day.v)?form.recurrenceDays.filter(v=>v!==day.v):[...form.recurrenceDays,day.v]})}/>{day.l}</label>)}</fieldset>}{form.startTime&&!form.startDate&&<p className="error-text">כדי לקבל התראה יש לבחור גם תאריך משימה.</p>}{error&&<p className="error-text">{error}</p>}<ChecklistEditor key={editorVersion} items={form.checklist??[]} onChange={checklist=>setForm(current=>({...current,checklist}))} disabled={busy}/><div className="modal-actions">{editing&&<button type="button" className="button danger" onClick={()=>{dialog.current?.close();setRemoving(editing);deleteDialog.current?.showModal();}}><Trash2 size={16}/>מחיקה</button>}<button type="button" className="button secondary" onClick={()=>dialog.current?.close()}>ביטול</button><button className="button primary" disabled={busy||(!!form.startTime&&!form.startDate)}>{busy&&<LoaderCircle className="spin" size={16}/>}שמירה</button></div></form></dialog>
    <dialog ref={deleteDialog} className="modal small-modal" onClick={closeOnBackdrop}><div className="modal-heading"><div><span className="eyebrow">משימות</span><h2>למחוק את המשימה?</h2></div><button type="button" className="icon-button" aria-label="סגירה" onClick={()=>deleteDialog.current?.close()}><X/></button></div><p>המשימה „{removing?.title}” תועבר למשימות שנמחקו עד סוף החודש.</p><div className="modal-actions"><button className="button secondary" onClick={()=>deleteDialog.current?.close()}>ביטול</button><button className="button danger" disabled={busy} onClick={async()=>{if(removing&&await mutate(`/api/tasks/${removing.id}`,"DELETE")){deleteDialog.current?.close();setNotice("המשימה נמחקה.");}}}>מחיקה</button></div></dialog>
  </div>;
}
