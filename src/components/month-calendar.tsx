"use client";
import {Fragment,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {ChevronLeft,ChevronRight,Plus,Trash2,X} from 'lucide-react';
import { TimePicker } from '@/components/time-picker';
import { ChecklistEditor } from '@/components/checklist-editor';
import { type ChecklistItem } from '@/lib/checklist';
import type {TaskDTO} from '@/lib/tasks';
import type {ModuleRecord} from '@/lib/modules';
import {IsraeliDatePicker} from '@/components/israeli-date-picker';
import {ColorWheelPicker} from '@/components/color-wheel-picker';
import {calendarEventStarts,calendarOccurrence,type CancelledCalendarEvents} from '@/lib/calendar-occurrence';
import {eventChipStyle} from '@/lib/event-colors';
export {calendarOccurrence} from '@/lib/calendar-occurrence';

export function sundayWeek(value:string){const date=new Date(`${value}T00:00:00Z`),start=new Date(Date.UTC(date.getUTCFullYear(),0,1));start.setUTCDate(start.getUTCDate()-start.getUTCDay());return Math.floor((date.getTime()-start.getTime())/604800000)+1;}
const recurrenceValues=['NONE','DAILY','WEEKLY','MONTHLY','YEARLY','CUSTOM'] as const;
const recurrenceLabels:Record<string,string>={NONE:'ללא חזרתיות',DAILY:'יומי',WEEKLY:'שבועי',MONTHLY:'חודשי',YEARLY:'שנתי',CUSTOM:'מותאם אישית'};
const longDate=new Intl.DateTimeFormat('he-IL',{dateStyle:'full',timeZone:'UTC'});
const weekdays=[{v:0,l:'א׳'},{v:1,l:'ב׳'},{v:2,l:'ג׳'},{v:3,l:'ד׳'},{v:4,l:'ה׳'},{v:5,l:'ו׳'},{v:6,l:'ש׳'}];
type EventForm={title:string;type:string;date:string;endDate:string|null;time:string|null;endTime:string|null;allDay:boolean;color:string;eventTypeId:string|null;recurrence:string;recurrenceDays:number[];recurrenceUntil:string|null;reminderMinutes:number|null;notes:string;checklist:ChecklistItem[]};
const emptyEvent=(date:string):EventForm=>({title:'',type:'אירוע',date,endDate:null,time:null,endTime:null,allDay:true,color:'#813a40',eventTypeId:null,recurrence:'NONE',recurrenceDays:[],recurrenceUntil:null,reminderMinutes:null,notes:'',checklist:[]});
function closeOnBackdrop(event:React.MouseEvent<HTMLDialogElement>){if(event.target===event.currentTarget)event.currentTarget.close();}
function CalendarTitle({title}:{title:string}){
 return <bdi className="calendar-item-title">{title.trim().split(/[ \t\r\n]+/).map((word,index)=>
   <Fragment key={index}>{index>0?' ':null}<span className="calendar-title-word">{word}</span></Fragment>
 )}</bdi>;
}
async function mutate(kind:string,data?:object,id?:string,remove=false){const response=await fetch(`/api/modules/${kind}${id?`/${id}`:''}`,{method:remove?'DELETE':id?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const body=await response.json();if(!response.ok)throw new Error(body.error??'לא ניתן לשמור.');}
export function MonthCalendar({movieName,tasks,events,eventTypes,cancelledEvents,today,selectedDate,onSelectDate,onWeek,onDayTasks,onTaskClick,createEventKey,manageEventTypesKey,visible}:{movieName?:string;tasks:TaskDTO[];events:ModuleRecord[];eventTypes:ModuleRecord[];cancelledEvents:CancelledCalendarEvents;today:string;selectedDate:string;onSelectDate:(date:string)=>void;onWeek:(weekStart:string)=>void;onDayTasks:()=>void;onTaskClick:(task:TaskDTO)=>void;createEventKey:number;manageEventTypesKey:number;visible:boolean}){
 const router=useRouter(),eventDialog=useRef<HTMLDialogElement>(null),managerDialog=useRef<HTMLDialogElement>(null);
 const [month,setMonth]=useState(today.slice(0,7)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[editing,setEditing]=useState<ModuleRecord|null>(null),[form,setForm]=useState<EventForm>(emptyEvent(today)),[holidays,setHolidays]=useState<ModuleRecord[]>([]);
 const [editingOccurrence,setEditingOccurrence]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 const [occurrenceWrites,setOccurrenceWrites]=useState<Record<string,boolean>>({});
 const isCancelled=(id:string,date:string)=>occurrenceWrites[`${id}:${date}`]??cancelledEvents[id]?.includes(date)??false;
 useEffect(()=>setOccurrenceWrites({}),[cancelledEvents]);

 const [lastEventColor,setLastEventColor]=useState('#813a40');
 const [typeEditing,setTypeEditing]=useState<ModuleRecord|null>(null),[typeForm,setTypeForm]=useState({name:'',color:'#813a40'});
 const typeFormHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
   if(!typeEditing)return;
   managerDialog.current?.scrollTo({top:0,behavior:'instant'});
   typeFormHeading.current?.focus({preventScroll:true});
 },[typeEditing]);
 const openedMovie=useRef<string | undefined>(undefined);
 useEffect(()=>{
   if(!movieName || openedMovie.current===movieName) return;
   openedMovie.current=movieName;
   openEvent(null,today);
   setForm(current=>({...current,title:"ערב סרט · "+movieName}));
   window.history.replaceState(null,"","/tasks");
 },[movieName,today]);
 useLayoutEffect(()=>{if(createEventKey>0)openEvent(null,selectedDate);},[createEventKey]);
 useEffect(()=>{if(manageEventTypesKey>0)managerDialog.current?.showModal();},[manageEventTypesKey]);
 const weeks=useMemo(()=>{const [year,m]=month.split('-').map(Number),first=new Date(Date.UTC(year,m-1,1)),start=new Date(first);start.setUTCDate(1-first.getUTCDay());const count=Math.ceil((first.getUTCDay()+new Date(Date.UTC(year,m,0)).getUTCDate())/7);return Array.from({length:count},(_,w)=>Array.from({length:7},(_,d)=>{const value=new Date(start);value.setUTCDate(start.getUTCDate()+w*7+d);return value.toISOString().slice(0,10);}));},[month]);
 const firstYear=Number(weeks[0][0].slice(0,4));
 const lastYear=Number(weeks[weeks.length-1][6].slice(0,4));
 useEffect(()=>{
   const controller=new AbortController();
   const years = firstYear===lastYear ? [firstYear] : [firstYear,lastYear];
   Promise.all(years.map(async value=>{
     const response=await fetch(`/api/calendar/holidays?year=${value}`,{signal:controller.signal});
     if(!response.ok)return [];
     const body=await response.json();
     return body.holidays??[];
   })).then(results=>{if(!controller.signal.aborted)setHolidays(results.flat());})
     .catch(()=>{if(!controller.signal.aborted)setHolidays([]);});
   return ()=>controller.abort();
 },[firstYear,lastYear]);

 const [editorVersion,setEditorVersion]=useState(0);
 const allEvents=useMemo(()=>[...holidays,...events],[holidays,events]);
 function move(delta:number){const date=new Date(`${month}-01T00:00:00Z`);date.setUTCMonth(date.getUTCMonth()+delta);const first=date.toISOString().slice(0,10);setMonth(first.slice(0,7));onSelectDate(first);}
 function openEvent(event:ModuleRecord|null,date=`${month}-01`){if(event?.system)return;setEditing(event);setEditingOccurrence(event?date:null);setNotice('');setError('');setForm(event?{title:String(event.title),type:String(event.type??'אירוע'),date:String(event.date),endDate:event.endDate?String(event.endDate):null,time:event.time?String(event.time):null,endTime:null,allDay:true,color:String(event.color??'#813a40'),eventTypeId:event.eventTypeId?String(event.eventTypeId):null,recurrence:String(event.recurrence??'NONE'),recurrenceDays:Array.isArray(event.recurrenceDays)?event.recurrenceDays:[],recurrenceUntil:event.recurrenceUntil?String(event.recurrenceUntil):null,reminderMinutes:event.time?Number(event.reminderMinutes??0):null,notes:String(event.notes??''),checklist:event.checklist?JSON.parse(String(event.checklist)) as ChecklistItem[]:[]}:{...emptyEvent(date),color:lastEventColor});eventDialog.current?.showModal();}
 function chooseType(id:string){
   const type=eventTypes.find(item=>item.id===id);
   setForm(current=>type
     ? {...current,eventTypeId:id,type:String(type.name),color:String(type.color)}
     : {...current,eventTypeId:null});
 }
 async function saveEvent(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{setLastEventColor(form.color);await mutate('events',{...form,endTime:null,allDay:true,reminderMinutes:form.time?(form.reminderMinutes??0):null},editing?.id);eventDialog.current?.close();router.refresh();}catch(err){setError(err instanceof Error?err.message:'לא ניתן לשמור.');}finally{setBusy(false);}}
 async function deleteEvent(){if(!editing)return;setBusy(true);try{await mutate('events',undefined,editing.id,true);eventDialog.current?.close();router.refresh();}catch(err){setError(err instanceof Error?err.message:'לא ניתן למחוק.');}finally{setBusy(false);}}
 async function changeOccurrenceStatus(){
   if(!editing||!editingOccurrence)return;
   const cancelled=!isCancelled(editing.id,editingOccurrence);
   setBusy(true);
   setError('');
   setNotice('');
   try{
     const response=await fetch(`/api/events/${editing.id}/occurrence`,{
       method:'PATCH',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({date:editingOccurrence,cancelled}),
     });
     if(!response.ok)throw new Error((await response.json()).error);
     setOccurrenceWrites(current=>({...current,[`${editing.id}:${editingOccurrence}`]:cancelled}));
     setNotice(cancelled?'המופע בוטל ונשאר בלוח השנה.':'המופע חזר להיות פעיל.');
     router.refresh();
   }catch(error){setError(error instanceof Error?error.message:'לא ניתן לעדכן את האירוע.');}
   finally{setBusy(false);}
 }
 function resetTypeForm(){
   setTypeEditing(null);
   setTypeForm({name:'',color:'#813a40'});
   setError('');
 }
 async function saveType(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await mutate('event-types',typeForm,typeEditing?.id);resetTypeForm();router.refresh();}catch(err){setError(err instanceof Error?err.message:'לא ניתן לשמור.');}finally{setBusy(false);}}
 function editType(type:ModuleRecord){
   setError('');
   setTypeEditing({...type});
   setTypeForm({name:String(type.name),color:String(type.color)});
 }
 const itemsByDate=useMemo(()=>{
   const calendarTasks=tasks.filter(task=>!task.deletedAt&&task.showOnCalendar);
   const days=new Set([...weeks.flat(),selectedDate]);
   return new Map([...days].map(date=>[date,{
     tasks:calendarTasks.filter(task=>calendarOccurrence(task as unknown as Record<string,unknown>,date).occurs),
     events:allEvents.flatMap(event=>calendarEventStarts(event,date).map(start=>({event,start})))
   }]));
 },[tasks,allEvents,weeks,selectedDate]);
 const dayItems=(date:string)=>itemsByDate.get(date)??{tasks:[],events:[]};
 const eventChecklist=(event:ModuleRecord):ChecklistItem[]=>event.checklist?JSON.parse(String(event.checklist)):[];


 const chosen=dayItems(selectedDate);
 const agenda=[
   ...chosen.tasks.map(task=>({id:task.id,title:task.title,time:task.startTime,notes:task.description,checklist:task.checklist??[],label:'משימה',cancelled:false,open:()=>onTaskClick(task)})),
   ...chosen.events.filter(({event})=>!event.system).map(({event,start})=>({id:`${event.id}:${start}`,title:String(event.title),time:String(event.time??''),notes:String(event.notes??''),checklist:eventChecklist(event),label:'אירוע',cancelled:isCancelled(event.id,start),open:()=>openEvent(event,start)}))
 ].sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
 return <><section className="calendar-panel" hidden={!visible}><div className="calendar-heading"><div><h2>לוח שנה חודשי</h2></div><div className="calendar-actions"><button className="button ghost" onClick={()=>{setMonth(today.slice(0,7));onSelectDate(today);}}>היום</button><button className="icon-button" aria-label="החודש הקודם" onClick={()=>move(-1)}><ChevronRight/></button><strong>{new Intl.DateTimeFormat('he-IL',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${month}-01`))}</strong><button className="icon-button" aria-label="החודש הבא" onClick={()=>move(1)}><ChevronLeft/></button></div></div>
 <div className="calendar-grid"><div className="week-title">שבוע</div><div className="day-title"><span>ראשון</span><b>א׳</b></div><div className="day-title"><span>שני</span><b>ב׳</b></div><div className="day-title"><span>שלישי</span><b>ג׳</b></div><div className="day-title"><span>רביעי</span><b>ד׳</b></div><div className="day-title"><span>חמישי</span><b>ה׳</b></div><div className="day-title"><span>שישי</span><b>ו׳</b></div><div className="day-title"><span>שבת</span><b>ש׳</b></div>{weeks.map(week=><div className="calendar-week" key={week[0]}>
   <button className="week-number"
     aria-label={`שבוע מ־${longDate.format(new Date(week[0]))}`} onClick={()=>onWeek(week[0])}>שבוע {sundayWeek(week[6])}</button>
   {week.map((date,index)=>{
     const items=dayItems(date);
     const dailyEvents=items.events.filter(({event})=>!event.system);
     return <div className={`calendar-day ${date.slice(0,7)!==month?'outside':''} ${date===today?'today':''}`}
       key={date} data-date={date} style={{gridColumn:index+2,gridRow:1}}
       onDoubleClick={()=>openEvent(null,date)}>
       <button type="button" className="day-number" aria-label={longDate.format(new Date(date))}
         aria-current={date===today?'date':undefined} aria-pressed={date===selectedDate}
         onClick={()=>{setMonth(date.slice(0,7));onSelectDate(date);}}>{Number(date.slice(8))}</button>
       <div className="calendar-holidays">
         {items.events.filter(({event})=>event.system).map(({event})=><div key={event.id} className="calendar-item holiday-item">◆ {String(event.title)}</div>)}
       </div>
       <div className="calendar-day-items">
         {items.tasks.map(task=><button key={task.id} type="button" className="calendar-item task-item" onClick={()=>onTaskClick(task)}>
           <CalendarTitle title={task.title}/>
         </button>)}
         {dailyEvents.map(({event,start})=>{
           const cancelled=isCancelled(event.id,start);
           return <button key={`${event.id}:${start}`} type="button" className="calendar-item event-item range-start range-end"
             data-cancelled={cancelled||undefined} style={eventChipStyle(String(event.color??'#813a40'))} onClick={()=>openEvent(event,start)}>
             {cancelled&&<span className="calendar-cancelled-label">בוטל</span>}
             <CalendarTitle title={String(event.title)}/>
             {cancelled&&event.time&&!String(event.title).includes(String(event.time))&&<time dir="ltr">{String(event.time)}</time>}
           </button>;
         })}
       </div>
     </div>;
   })}
 </div>)}</div>
   <section className="date-agenda" aria-live="polite">
     <div className="date-agenda-heading"><h3>{longDate.format(new Date(selectedDate))}</h3><button type="button" className="button secondary agenda-tasks" onClick={onDayTasks}>משימות ליום הזה</button></div>
     {chosen.events.filter(({event})=>event.system).map(({event})=><p key={event.id} className="agenda-holiday">{String(event.title)}</p>)}
     {agenda.map(item=><button type="button" key={item.label+item.id} onClick={item.open}>
       <strong>{item.title}</strong><small>{item.cancelled?'בוטל':item.label}</small>
       {item.cancelled&&item.time&&!item.title.includes(item.time)&&<time className="agenda-details" dir="ltr">{item.time}</time>}
       {(item.notes||item.checklist.length>0)&&<span className="agenda-details">
         {item.notes&&<span className="agenda-notes">{item.notes}</span>}
         {item.checklist.map(entry=><span key={entry.id} className="agenda-checklist-item" data-done={entry.done}>
           <span aria-hidden="true">{entry.done?'✓':'○'}</span><span className="sr-only">{entry.done?'הושלם: ':'ממתין: '}</span><bdi>{entry.text}</bdi>
         </span>)}
       </span>}
     </button>)}
     {!agenda.length&&!chosen.events.some(({event})=>event.system)&&<p>אין משימות או אירועים ליום הזה.</p>}
   </section>
 </section>
 <dialog className="modal event-editor-modal" ref={eventDialog} onClick={closeOnBackdrop} onClose={()=>setEditorVersion(value=>value+1)}><form onSubmit={saveEvent}><div className="modal-heading"><div><span className="eyebrow">אירועים</span><h2>{editing?'עריכת אירוע':'יצירת אירוע'}</h2></div><button type="button" className="icon-button" aria-label="סגירה" onClick={()=>eventDialog.current?.close()}><X/></button></div>{editing&&editingOccurrence&&<section className="event-occurrence-status" aria-label="מצב המופע">
   <p><strong>{isCancelled(editing.id,editingOccurrence)?'בוטל':'פעיל'}</strong> · {longDate.format(new Date(editingOccurrence))}{editing.time&&<> · <bdi dir="ltr">{String(editing.time)}</bdi></>}</p>
   <button type="button" className="button secondary" disabled={busy} onClick={changeOccurrenceStatus}>
     {isCancelled(editing.id,editingOccurrence)?'החזרת המופע לפעיל':'ביטול המופע'}
   </button>
   {notice&&<p role="status">{notice}</p>}
 </section>}<h3 className="form-section-title">פרטי האירוע</h3><label>סוג האירוע<select value={form.eventTypeId??''} onChange={e=>chooseType(e.target.value)}><option value="">+ אירוע חדש</option>{eventTypes.map(type=><option value={type.id} key={type.id}>{String(type.name)}</option>)}</select></label><label>שם אירוע<input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>תיאור <span className="optional">(לא חובה)</span><textarea rows={2} maxLength={2000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label><h3 className="form-section-title">מועדים ופרמטרים</h3><div className="form-grid event-date-range"><label>תחילת אירוע<IsraeliDatePicker required label="תחילת אירוע" value={form.date} onChange={value=>value&&setForm({...form,date:value})}/></label><label>תאריך סיום אירוע <span className="optional">(לא חובה)</span><IsraeliDatePicker label="תאריך סיום אירוע" value={form.endDate} min={form.date} onChange={value=>setForm({...form,endDate:value})}/></label></div><label>שעת התראה <span className="optional">(לא חובה)</span><TimePicker label="שעת התראה" value={form.time??''} onChange={value=>setForm({...form,time:value||null,reminderMinutes:value?0:null})}/></label><label>קטגוריה / סוג<input maxLength={80} value={form.type} onChange={e=>setForm({...form,type:e.target.value})}/></label><fieldset className="color-field"><legend>צבע האירוע</legend><ColorWheelPicker value={form.color} onChange={color=>setForm({...form,color})}/></fieldset><div className="form-grid"><label>חזרתיות<select value={form.recurrence} onChange={e=>setForm({...form,recurrence:e.target.value})}>{recurrenceValues.map(value=><option value={value} key={value}>{recurrenceLabels[value]}</option>)}</select></label>{form.recurrence!=='NONE'&&<label>חזרה עד <span className="optional">(לא חובה)</span><IsraeliDatePicker label="חזרה עד" value={form.recurrenceUntil} min={form.date} onChange={value=>setForm({...form,recurrenceUntil:value})}/></label>}</div>{form.recurrence==='CUSTOM'&&<fieldset className="weekday-picker"><legend>ימים בשבוע</legend>{weekdays.map(day=><label key={day.v}><input type="checkbox" checked={form.recurrenceDays.includes(day.v)} onChange={()=>setForm({...form,recurrenceDays:form.recurrenceDays.includes(day.v)?form.recurrenceDays.filter(v=>v!==day.v):[...form.recurrenceDays,day.v]})}/>{day.l}</label>)}</fieldset>}<ChecklistEditor key={editorVersion} items={form.checklist} onChange={checklist=>setForm(current=>({...current,checklist}))} disabled={busy}/>{error&&<p className="error-text">{error}</p>}<div className="modal-actions">{editing&&<button type="button" className="button danger" disabled={busy} onClick={deleteEvent}><Trash2 size={16}/>מחיקה</button>}<button type="button" className="button secondary" onClick={()=>eventDialog.current?.close()}>ביטול</button><button className="button primary" disabled={busy}>{busy?'שומר…':'שמירת אירוע'}</button></div></form></dialog>
 <dialog className="modal manager-modal" ref={managerDialog} aria-labelledby="event-bank-title" onClick={closeOnBackdrop} onClose={resetTypeForm}><div className="modal-heading"><div><span className="eyebrow">מאגר אישי</span><h2 id="event-bank-title">בנק אירועים</h2></div><button className="icon-button" aria-label="סגירה" onClick={()=>managerDialog.current?.close()}><X/></button></div><form className="event-type-form simple-type-form" onSubmit={saveType}><h3 ref={typeFormHeading} tabIndex={-1}>{typeEditing?'עריכת אירוע קבוע':'יצירת אירוע קבוע'}</h3><label>שם האירוע<input required maxLength={80} value={typeForm.name} onChange={e=>setTypeForm({...typeForm,name:e.target.value})}/></label><fieldset className="color-field"><legend>צבע האירוע</legend><ColorWheelPicker value={typeForm.color} onChange={color=>setTypeForm({...typeForm,color})}/></fieldset>{error&&<p className="error-text">{error}</p>}<div className="modal-actions">{typeEditing&&<button type="button" className="button secondary" onClick={resetTypeForm}>ביטול עריכה</button>}<button className="button primary" disabled={busy}>{typeEditing?'שמירת שינויים':'יצירה'} <Plus size={16}/></button></div></form><div className="event-bank"><h3>כל האירועים הקבועים</h3><div className="event-type-list">{eventTypes.length?eventTypes.map(type=><article key={type.id}><span className="event-type-color" style={{background:String(type.color)}}/><div><strong>{String(type.name)}</strong></div><button type="button" className="button ghost" disabled={busy} onClick={()=>editType(type)}>עריכה</button><button className="icon-button" aria-label={`מחיקת ${type.name}`} onClick={async()=>{if(confirm('למחוק את האירוע מבנק האירועים? אירועים קיימים יישארו בלוח.')){await mutate('event-types',undefined,type.id,true);router.refresh();}}}><Trash2 size={16}/></button></article>):<p className="journal-empty">עדיין לא נוצרו אירועים קבועים.</p>}</div></div></dialog>
 </>;
}
