"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {ChevronLeft,ChevronRight,Plus,Trash2,X,CalendarDays} from 'lucide-react';
import { TimePicker } from '@/components/time-picker';
import { ChecklistEditor } from '@/components/checklist-editor';
import { type ChecklistItem } from '@/lib/checklist';
import type {TaskDTO} from '@/lib/tasks';
import type {ModuleRecord} from '@/lib/modules';
import {IsraeliDatePicker} from '@/components/israeli-date-picker';
import {ColorWheelPicker} from '@/components/color-wheel-picker';
import {calendarOccurrence,weekEventSegments} from '@/lib/calendar-occurrence';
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
async function mutate(kind:string,data?:object,id?:string,remove=false){const response=await fetch(`/api/modules/${kind}${id?`/${id}`:''}`,{method:remove?'DELETE':id?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const body=await response.json();if(!response.ok)throw new Error(body.error??'לא ניתן לשמור.');}
export function MonthCalendar({movieName,tasks,events,eventTypes,today,selectedDate,onSelectDate,onWeek,onDayTasks,onTaskClick,createEventKey,manageEventTypesKey,visible}:{movieName?:string;tasks:TaskDTO[];events:ModuleRecord[];eventTypes:ModuleRecord[];today:string;selectedDate:string;onSelectDate:(date:string)=>void;onWeek:(weekStart:string)=>void;onDayTasks:()=>void;onTaskClick:(task:TaskDTO)=>void;createEventKey:number;manageEventTypesKey:number;visible:boolean}){
 const router=useRouter(),eventDialog=useRef<HTMLDialogElement>(null),managerDialog=useRef<HTMLDialogElement>(null),dayDialog=useRef<HTMLDialogElement>(null);
 const [month,setMonth]=useState(today.slice(0,7)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[editing,setEditing]=useState<ModuleRecord|null>(null),[form,setForm]=useState<EventForm>(emptyEvent(today)),[holidays,setHolidays]=useState<ModuleRecord[]>([]),[selectedDay,setSelectedDay]=useState<string|null>(null);

 const [lastEventColor,setLastEventColor]=useState('#813a40');
 const [typeEditing,setTypeEditing]=useState<ModuleRecord|null>(null),[typeForm,setTypeForm]=useState({name:'',color:'#813a40'});
 const openedMovie=useRef<string | undefined>(undefined);
 useEffect(()=>{
   if(!movieName || openedMovie.current===movieName) return;
   openedMovie.current=movieName;
   openEvent(null,today);
   setForm(current=>({...current,title:"ערב סרט · "+movieName}));
   window.history.replaceState(null,"","/tasks");
 },[movieName,today]);
 useEffect(()=>{if(createEventKey>0)openEvent(null,selectedDate);},[createEventKey]);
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
 function openEvent(event:ModuleRecord|null,date=`${month}-01`){if(event?.system)return;setEditing(event);setError('');setForm(event?{title:String(event.title),type:String(event.type??'אירוע'),date:String(event.date),endDate:event.endDate?String(event.endDate):null,time:event.time?String(event.time):null,endTime:null,allDay:true,color:String(event.color??'#813a40'),eventTypeId:event.eventTypeId?String(event.eventTypeId):null,recurrence:String(event.recurrence??'NONE'),recurrenceDays:Array.isArray(event.recurrenceDays)?event.recurrenceDays:[],recurrenceUntil:event.recurrenceUntil?String(event.recurrenceUntil):null,reminderMinutes:event.time?Number(event.reminderMinutes??0):null,notes:String(event.notes??''),checklist:event.checklist?JSON.parse(String(event.checklist)) as ChecklistItem[]:[]}:{...emptyEvent(date),color:lastEventColor});eventDialog.current?.showModal();}
 function chooseType(id:string){const type=eventTypes.find(item=>item.id===id);if(!type){setForm({...form,eventTypeId:null});return;}setForm({...form,eventTypeId:id,title:String(type.name),type:String(type.name),color:String(type.color),notes:form.notes,endTime:form.endTime,reminderMinutes:form.reminderMinutes});}
 async function saveEvent(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{setLastEventColor(form.color);await mutate('events',{...form,endTime:null,allDay:true,reminderMinutes:form.time?(form.reminderMinutes??0):null},editing?.id);eventDialog.current?.close();router.refresh();}catch(err){setError(err instanceof Error?err.message:'לא ניתן לשמור.');}finally{setBusy(false);}}
 async function deleteEvent(){if(!editing)return;setBusy(true);try{await mutate('events',undefined,editing.id,true);eventDialog.current?.close();router.refresh();}catch(err){setError(err instanceof Error?err.message:'לא ניתן למחוק.');}finally{setBusy(false);}}
 async function saveType(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await mutate('event-types',typeForm,typeEditing?.id);setTypeEditing(null);setTypeForm({name:'',color:'#813a40'});router.refresh();}catch(err){setError(err instanceof Error?err.message:'לא ניתן לשמור.');}finally{setBusy(false);}}
 function editType(type:ModuleRecord){setTypeEditing(type);setTypeForm({name:String(type.name),color:String(type.color)});}
 const itemsByDate=useMemo(()=>{
   const calendarTasks=tasks.filter(task=>!task.deletedAt&&task.showOnCalendar);
   const days=new Set([...weeks.flat(),selectedDate]);
   return new Map([...days].map(date=>[date,{
     tasks:calendarTasks.filter(task=>calendarOccurrence(task as unknown as Record<string,unknown>,date).occurs),
     events:allEvents.filter(event=>calendarOccurrence(event,date).occurs)
   }]));
 },[tasks,allEvents,weeks,selectedDate]);
 const dayItems=(date:string)=>itemsByDate.get(date)??{tasks:[],events:[]};

 const chosen=dayItems(selectedDate);
 const agenda=[
   ...chosen.tasks.map(task=>({id:task.id,title:task.title,time:task.startTime,label:'משימה',open:()=>onTaskClick(task)})),
   ...chosen.events.filter(event=>!event.system).map(event=>({id:event.id,title:String(event.title),time:String(event.time??''),label:'אירוע',open:()=>openEvent(event)}))
 ].sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
 return <><section className="calendar-panel" hidden={!visible}><div className="calendar-heading"><div><h2>לוח שנה חודשי</h2></div><div className="calendar-actions"><button className="button ghost" onClick={()=>{setMonth(today.slice(0,7));onSelectDate(today);}}>היום</button><button className="icon-button" aria-label="החודש הקודם" onClick={()=>move(-1)}><ChevronRight/></button><strong>{new Intl.DateTimeFormat('he-IL',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${month}-01`))}</strong><button className="icon-button" aria-label="החודש הבא" onClick={()=>move(1)}><ChevronLeft/></button></div></div>
 <div className="calendar-grid"><div className="week-title">שבוע</div><div className="day-title"><span>ראשון</span><b>א׳</b></div><div className="day-title"><span>שני</span><b>ב׳</b></div><div className="day-title"><span>שלישי</span><b>ג׳</b></div><div className="day-title"><span>רביעי</span><b>ד׳</b></div><div className="day-title"><span>חמישי</span><b>ה׳</b></div><div className="day-title"><span>שישי</span><b>ו׳</b></div><div className="day-title"><span>שבת</span><b>ש׳</b></div>{weeks.map((week,w)=>{
 const segments=weekEventSegments(events,week),shown=segments.filter(segment=>segment.lane<2),lanes=Math.min(2,Math.max(0,...segments.map(segment=>segment.lane+1)));
 const holidayLanes=Math.max(0,...week.map(date=>dayItems(date).events.filter(item=>item.system).length));
 return <div className="calendar-week" key={w} style={{'--range-lanes':lanes,'--holiday-lanes':holidayLanes} as React.CSSProperties}>
 <button className="week-number" aria-label={`שבוע מ־${longDate.format(new Date(week[0]))}`} onClick={()=>onWeek(week[0])}>שבוע {sundayWeek(week[6])}</button>
 {week.map((date,index)=>{const items=dayItems(date),dailyEvents=items.events.filter(item=>!item.system&&(!item.endDate||String(item.endDate)<=String(item.date))),available=Math.max(0,2-shown.filter(segment=>index>=segment.start&&index<=segment.end).length),visible=[...items.tasks.map(item=>({kind:'task' as const,item})),...dailyEvents.map(item=>({kind:'event' as const,item}))].slice(0,available);
 const hiddenRanges=segments.filter(segment=>segment.lane>=2&&index>=segment.start&&index<=segment.end).length;
 const hiddenCount=Math.max(0,items.tasks.length+dailyEvents.length-visible.length)+hiddenRanges;
 return <div className={`calendar-day ${date.slice(0,7)!==month?'outside':''} ${date===today?'today':''}`} key={date} style={{gridColumn:index+2,gridRow:1}} onDoubleClick={()=>openEvent(null,date)}>
 <button type="button" className="day-number" aria-label={longDate.format(new Date(date))}
 aria-current={date===today?'date':undefined} aria-pressed={date===selectedDate}
 onClick={()=>{setMonth(date.slice(0,7));onSelectDate(date);}}>{Number(date.slice(8))}</button><div className="calendar-holidays">{items.events.filter(item=>item.system).map(item=><div key={item.id} className="calendar-item holiday-item" title={String(item.title)}>◆ {String(item.title)}</div>)}</div><div className="calendar-day-items">{visible.map(({kind,item})=><button key={`${kind}-${item.id}`} className={`calendar-item ${kind==='task'?'task-item':(item as ModuleRecord).system?'holiday-item':'event-item'} range-start range-end`} style={kind==='event'?eventChipStyle(String((item as ModuleRecord).color??'#813a40')):undefined} onClick={()=>kind==='task'?onTaskClick(item as TaskDTO):openEvent(item as ModuleRecord)}>{kind==='event'&&(item as ModuleRecord).system?'◆ ':''}{String(item.title)}</button>)}</div>
 {hiddenCount>0&&<button className="more-items" aria-label={`הצגת ${hiddenCount} פריטים נוספים ביום ${longDate.format(new Date(date))}`} onClick={()=>{onSelectDate(date);setSelectedDay(date);dayDialog.current?.showModal();}}>+{hiddenCount} נוספים</button>}</div>})}
 {shown.map(segment=><button key={`${segment.item.id}-${segment.start}`} className="calendar-range-bar" style={{...eventChipStyle(String(segment.item.color??'#813a40')),gridColumn:`${segment.start+2} / ${segment.end+3}`,gridRow:1,marginTop:39+holidayLanes*34+segment.lane*30}} title={`${segment.item.title} · ${segment.item.date} – ${segment.item.endDate}`} onClick={()=>openEvent(segment.item)}>{String(segment.item.title)}</button>)}
 </div>})}</div>
   <section className="date-agenda" aria-live="polite">
     <div className="date-agenda-heading"><h3>{longDate.format(new Date(selectedDate))}</h3><button type="button" className="button secondary agenda-tasks" onClick={onDayTasks}>משימות ליום הזה</button></div>
     {chosen.events.filter(event=>event.system).map(event=><p key={event.id} className="agenda-holiday">{String(event.title)}</p>)}
     {agenda.map(item=><button type="button" key={item.label+item.id} onClick={item.open}>
       <time dir="ltr">{item.time||'—'}</time><strong>{item.title}</strong><small>{item.label}</small>
     </button>)}
     {!agenda.length&&!chosen.events.some(event=>event.system)&&<p>אין משימות או אירועים ליום הזה.</p>}
   </section>
 </section>
 <dialog className="modal day-items-modal" ref={dayDialog} onClick={closeOnBackdrop}><div className="modal-heading"><div><span className="eyebrow">לוח השנה</span><h2>{selectedDay&&new Intl.DateTimeFormat('he-IL',{dateStyle:'full',timeZone:'UTC'}).format(new Date(selectedDay))}</h2></div><button className="icon-button" aria-label="סגירה" onClick={()=>dayDialog.current?.close()}><X/></button></div>{selectedDay&&[...dayItems(selectedDay).events.filter(item=>item.system),...dayItems(selectedDay).tasks,...dayItems(selectedDay).events.filter(item=>!item.system)].map(item=><button key={item.id} className="day-full-item" onClick={()=>{'status' in item?onTaskClick(item as TaskDTO):openEvent(item as ModuleRecord);dayDialog.current?.close();}}><CalendarDays size={16}/>{String(item.title)}</button>)}</dialog>
 <dialog className="modal event-editor-modal" ref={eventDialog} onClick={closeOnBackdrop} onClose={()=>setEditorVersion(value=>value+1)}><form onSubmit={saveEvent}><div className="modal-heading"><div><span className="eyebrow">אירועים</span><h2>{editing?'עריכת אירוע':'יצירת אירוע'}</h2></div><button type="button" className="icon-button" aria-label="סגירה" onClick={()=>eventDialog.current?.close()}><X/></button></div><h3 className="form-section-title">פרטי האירוע</h3><label>יצירה מהירה מסוג אירוע<select value={form.eventTypeId??''} onChange={e=>chooseType(e.target.value)}><option value="">+ אירוע חדש</option>{eventTypes.map(type=><option value={type.id} key={type.id}>{String(type.name)}</option>)}</select></label><label>שם אירוע<input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>תיאור <span className="optional">(לא חובה)</span><textarea rows={2} maxLength={2000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label><h3 className="form-section-title">מועדים ופרמטרים</h3><div className="form-grid event-date-range"><label>תחילת אירוע<IsraeliDatePicker required label="תחילת אירוע" value={form.date} onChange={value=>value&&setForm({...form,date:value})}/></label><label>תאריך סיום אירוע <span className="optional">(לא חובה)</span><IsraeliDatePicker label="תאריך סיום אירוע" value={form.endDate} min={form.date} onChange={value=>setForm({...form,endDate:value})}/></label></div><label>שעת התראה <span className="optional">(לא חובה)</span><TimePicker label="שעת התראה" value={form.time??''} onChange={value=>setForm({...form,time:value||null,reminderMinutes:value?0:null})}/></label><label>קטגוריה / סוג<input maxLength={30} value={form.type} onChange={e=>setForm({...form,type:e.target.value})}/></label><fieldset className="color-field"><legend>צבע האירוע</legend><ColorWheelPicker value={form.color} onChange={color=>setForm({...form,color})}/></fieldset><div className="form-grid"><label>חזרתיות<select value={form.recurrence} onChange={e=>setForm({...form,recurrence:e.target.value})}>{recurrenceValues.map(value=><option value={value} key={value}>{recurrenceLabels[value]}</option>)}</select></label>{form.recurrence!=='NONE'&&<label>חזרה עד <span className="optional">(לא חובה)</span><IsraeliDatePicker label="חזרה עד" value={form.recurrenceUntil} min={form.date} onChange={value=>setForm({...form,recurrenceUntil:value})}/></label>}</div>{form.recurrence==='CUSTOM'&&<fieldset className="weekday-picker"><legend>ימים בשבוע</legend>{weekdays.map(day=><label key={day.v}><input type="checkbox" checked={form.recurrenceDays.includes(day.v)} onChange={()=>setForm({...form,recurrenceDays:form.recurrenceDays.includes(day.v)?form.recurrenceDays.filter(v=>v!==day.v):[...form.recurrenceDays,day.v]})}/>{day.l}</label>)}</fieldset>}<ChecklistEditor key={editorVersion} items={form.checklist} onChange={checklist=>setForm(current=>({...current,checklist}))} disabled={busy}/>{error&&<p className="error-text">{error}</p>}<div className="modal-actions">{editing&&<button type="button" className="button danger" disabled={busy} onClick={deleteEvent}><Trash2 size={16}/>מחיקה</button>}<button type="button" className="button secondary" onClick={()=>eventDialog.current?.close()}>ביטול</button><button className="button primary" disabled={busy}>{busy?'שומר…':'שמירת אירוע'}</button></div></form></dialog>
 <dialog className="modal manager-modal" ref={managerDialog} onClick={closeOnBackdrop}><div className="modal-heading"><div><span className="eyebrow">מאגר אישי</span><h2>בנק אירועים</h2></div><button className="icon-button" aria-label="סגירה" onClick={()=>managerDialog.current?.close()}><X/></button></div><form className="event-type-form simple-type-form" onSubmit={saveType}><h3>{typeEditing?'עריכת אירוע קבוע':'יצירת אירוע קבוע'}</h3><label>שם האירוע<input required maxLength={80} value={typeForm.name} onChange={e=>setTypeForm({...typeForm,name:e.target.value})}/></label><fieldset className="color-field"><legend>צבע האירוע</legend><ColorWheelPicker value={typeForm.color} onChange={color=>setTypeForm({...typeForm,color})}/></fieldset>{error&&<p className="error-text">{error}</p>}<div className="modal-actions">{typeEditing&&<button type="button" className="button secondary" onClick={()=>{setTypeEditing(null);setTypeForm({name:'',color:'#813a40'});}}>ביטול עריכה</button>}<button className="button primary" disabled={busy}>{typeEditing?'שמירת שינויים':'יצירה'} <Plus size={16}/></button></div></form><div className="event-bank"><h3>כל האירועים הקבועים</h3><div className="event-type-list">{eventTypes.length?eventTypes.map(type=><article key={type.id}><span className="event-type-color" style={{background:String(type.color)}}/><div><strong>{String(type.name)}</strong></div><button className="button ghost" onClick={()=>editType(type)}>עריכה</button><button className="icon-button" aria-label={`מחיקת ${type.name}`} onClick={async()=>{if(confirm('למחוק את האירוע מבנק האירועים? אירועים קיימים יישארו בלוח.')){await mutate('event-types',undefined,type.id,true);router.refresh();}}}><Trash2 size={16}/></button></article>):<p className="journal-empty">עדיין לא נוצרו אירועים קבועים.</p>}</div></div></dialog>
 </>;
}
