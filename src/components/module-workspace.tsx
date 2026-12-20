"use client";
import {VehicleContext} from "./vehicle-context";
import {VEHICLE_COST_COLORS} from "@/lib/vehicle-costs";
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Pencil, Trash2, X, CarFront, Utensils, Bell, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import type { ModuleRecord, RecordKind } from '@/lib/modules';
import type { FuelPriceResult } from '@/lib/fuel-price';
import { NutritionScanner } from '@/components/nutrition-scanner';
import { WaterBottleIcon } from '@/components/water-bottle-icon';
import { expectedWaterAt, waterTimeMarks } from '@/lib/water-pacing';
import { IsraeliDatePicker } from '@/components/israeli-date-picker';
import { VehicleVisual } from '@/components/vehicle-brand-logo';
import {VehicleCostSummary} from '@/components/vehicle-cost-summary';
import {VehicleExpenseMiniTiles} from '@/components/vehicle-expense-mini-tiles';
import {personalVehicleExpenseAmount,vehicleMonthCosts,washTypes} from '@/lib/vehicle-costs';
import { FoodBank } from '@/components/food-bank';
import { nutritionTargets } from '@/lib/nutrition-targets';

type Field = { key: string; label: string; type?: 'text' | 'number' | 'date' | 'license' | 'boolean'; min?: number; max?: number; step?: string; optional?: boolean; hideOptional?: boolean; maxByVehicle?: Record<string,number>; hidden?: boolean; compact?:boolean; wide?:boolean; options?: { value: string; label: string }[];showWhen?:(values:Record<string,string|number|null>,editing:ModuleRecord|null)=>boolean };
type Summary = { today: string; waterMl: number; calories: number; proteinG: number; fuelCost: number; waterGoalMl: number | null; calorieGoal: number | null; proteinGoalG: number | null; currency: string; age:number|null;sex:string|null;heightCm:number|null;weightKg:number|null;activityLevel:string|null;weightGoal:string|null;timezone:string;waterDayStart:string;waterDayEnd:string;waterPaceIntervalHours:number;waterReminderEnabled:boolean;waterReminderStart:string;waterReminderEnd:string;waterReminderIntervalMinutes:number;vehicleReminderEnabled:boolean };
const dateField: Field = { key: 'date', label: 'תאריך', type: 'date' };
const numberField = (key: string, label: string, max: number, min = 0, step = '1'): Field => ({ key, label, type: 'number', min, max, step });
const prettyDate = (value: unknown) => new Intl.DateTimeFormat('he-IL', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(String(value)));
const formatOne = (value: unknown) => Number(Number(value||0).toFixed(1)).toLocaleString('he-IL',{maximumFractionDigits:1});
const wholeHours=Array.from({length:24},(_,hour)=>`${String(hour).padStart(2,'0')}:00`);
const reminderTimes=Array.from({length:48},(_,index)=>`${String(Math.floor(index/2)).padStart(2,'0')}:${index%2?'30':'00'}`);
async function save(kind: string, data?: object, id?: string, remove = false) {
  const result = await fetch(`/api/modules/${kind}${id ? `/${id}` : ''}`, {
    method: remove ? 'DELETE' : id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined
  });
  const body = await result.json();
  if (!result.ok) throw new Error(body.error ?? 'לא ניתן לשמור. נסה שוב.');
}

function LicensePlateInput({value,year,month,onChange}:{value:string;year:number;month:number;onChange:(value:string)=>void}){
  const group=useRef<HTMLDivElement>(null);
  const modern=year>2017||(year===2017&&month>6),pattern=modern?'xxx-xx-xxx':'xx-xxx-xx',raw=String(value??'');
  const digits=raw.replace(/\D/g,'').split(''),formatted=raw.length===pattern.length?raw:pattern.replace(/x/g,()=>digits.shift()??'x');
  const slots=[...pattern].map((char,index)=>char==='x'?index:-1).filter(index=>index>=0);
  function focus(position:number){(group.current?.querySelector(`[data-plate-slot="${position}"]`) as HTMLInputElement|null)?.focus();}
  function update(position:number,digit:string){const chars=[...formatted];chars[position]=digit.replace(/\D/g,'').slice(-1)||'x';onChange(chars.join(''));if(chars[position]!=='x'){const next=slots[slots.indexOf(position)+1];if(next!==undefined)focus(next);}}
  return <div ref={group} className="license-plate-input" dir="ltr" aria-label="מספר לוחית רישוי רכב">{[...pattern].map((char,index)=>char==='-'?<span key={index}>-</span>:<input key={index} data-plate-slot={index} inputMode="numeric" pattern="[0-9]" maxLength={1} onFocus={event=>event.currentTarget.select()} onClick={event=>event.currentTarget.select()} aria-label={`ספרה ${slots.indexOf(index)+1} בלוחית הרישוי`} placeholder="x" value={/\d/.test(formatted[index]??'')?formatted[index]:''} onChange={event=>update(index,event.target.value)} onKeyDown={event=>{if(event.key==='Backspace'||event.key==='Delete'){event.preventDefault();if(event.currentTarget.value){update(index,'');}else if(event.key==='Backspace'){const previous=slots[slots.indexOf(index)-1];if(previous!==undefined){update(previous,'');focus(previous);}}}else if(/^\d$/.test(event.key)){event.preventDefault();update(index,event.key);}}}/> )}</div>;
}

type RecordDescription={title:string;detail?:string;status?:string;items?:{label:string;value:string}[];extra?:React.ReactNode};
function RecordPanel({ kind, title, action, fields, records, defaults, describe, disabled = false, externalDraft, onDraftConsumed, confirmDeletion = true, hideAction = false, openSignal = 0, headerExtra, notice, collapsed=false, detailOnly=false, historySignal=0, previewCount, fuelTimeline=records, onSavedDate }: {
  kind: RecordKind; title: string; action: string; fields: Field[]; records: ModuleRecord[];
  defaults: Record<string, string | number | null>; describe: (record: ModuleRecord) => RecordDescription;
  disabled?: boolean;
  externalDraft?: Record<string,string|number|null> | null; onDraftConsumed?:()=>void;
  confirmDeletion?: boolean;
  detailOnly?:boolean; historySignal?:number; previewCount?:number; fuelTimeline?:ModuleRecord[]; onSavedDate?:(date:string)=>void; hideAction?: boolean; collapsed?:boolean; openSignal?: number; headerExtra?:React.ReactNode; notice?:React.ReactNode;
}) {
  const serviceTypes=['Maintenance','Repair','Test'];
  function fuelHasPreviousFull(values:Record<string,string|number|null>,record:ModuleRecord|null){
    if(values.isFullTank!=='true'||!values.date)return false;
    return fuelTimeline.some(row=>{
      if(row.vehicleId!==values.vehicleId||row.isFullTank!==true||row.id===record?.id)return false;
      if(String(row.date)!==values.date)return String(row.date)<String(values.date);
      if(!record)return true; // A new entry comes after existing entries on the same date.
      return String(row.createdAt)<String(record.createdAt) ||
        (row.createdAt===record.createdAt&&String(row.id)<String(record.id));
    });
  }
  const effectiveFields:Field[]=kind==='fuel'?fields.map(field=>field.key==='actualDistanceKm'?{...field,showWhen:fuelHasPreviousFull}:field):kind==='expenses'?[...fields.map(field=>field.key==='amount'?{...field,showWhen:(values:Record<string,string|number|null>)=>!serviceTypes.includes(String(values.type))}:field),{...numberField('serviceOdometerKm','קילומטראז׳ בזמן הטיפול',10000000),optional:true,showWhen:values=>serviceTypes.includes(String(values.type))},{key:'ownershipPeriod',label:'תקופת בעלות',options:[{value:'BEFORE_PURCHASE',label:'לפני רכישת הרכב'},{value:'CURRENT_OWNERSHIP',label:'במהלך הבעלות שלי'},{value:'UNKNOWN',label:'לא ידוע'},{value:'UNKNOWN_LEGACY',label:'רשומה ותיקה – לא ידוע'}],showWhen:values=>serviceTypes.includes(String(values.type))},{key:'paidBy',label:'מי שילם',options:[{value:'USER',label:'אני'},{value:'PREVIOUS_OWNER',label:'הבעלים הקודם'},{value:'THIRD_PARTY',label:'אדם או גורם אחר'},{value:'UNKNOWN',label:'לא ידוע'},{value:'UNKNOWN_LEGACY',label:'רשומה ותיקה – לא ידוע'}],showWhen:values=>serviceTypes.includes(String(values.type))},{...numberField('totalServiceCost','עלות מתועדת כוללת',1000000,0,'0.01'),optional:true,showWhen:values=>serviceTypes.includes(String(values.type))},{...numberField('userPaidAmount','הסכום ששילמתי בפועל',1000000,0,'0.01'),optional:true,showWhen:values=>serviceTypes.includes(String(values.type))},{key:'sourceProof',label:'מקור / אסמכתה',optional:true,max:500,wide:true,showWhen:values=>serviceTypes.includes(String(values.type))}]:kind==='vehicles'?[...fields,{key:'acquisitionDate',label:'תאריך רכישת הרכב',type:'date',optional:true,wide:true}]:fields;
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const historyDialog=useRef<HTMLDialogElement>(null),submitLock=useRef(false),requestId=useRef<string|null>(null);
  const [historyOpen,setHistoryOpen]=useState(false),[distanceTouched,setDistanceTouched]=useState(false),[showAll,setShowAll]=useState(false);
  const deletion = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [removing, setRemoving] = useState<ModuleRecord | null>(null);
  const [values, setValues] = useState<Record<string, string | number | null>>(defaults);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [removedIds,setRemovedIds]=useState<Set<string>>(new Set());
  useEffect(() => setReady(true), []);
  useEffect(()=>{if(externalDraft){setEditing(null);setValues(externalDraft);setError('');dialog.current?.showModal();onDraftConsumed?.();}},[externalDraft,onDraftConsumed]);
  useEffect(()=>{if(openSignal>0)edit(null);},[openSignal]);
  useEffect(()=>{if(historySignal>0){setHistoryOpen(true);historyDialog.current?.showModal();}},[historySignal]);
  function edit(record: ModuleRecord | null) {
    requestId.current=record?null:crypto.randomUUID();
    const recordValues:Record<string,string|number|null>={...defaults};
    if(record) for(const field of effectiveFields){const value=record[field.key];recordValues[field.key]=typeof value==='boolean'?String(value):typeof value==='string'||typeof value==='number'||value===null?value:null;}
    if(kind==='fuel'){recordValues.actualDistanceKm=typeof record?.actualDistanceKm==='number'?record.actualDistanceKm:null;setDistanceTouched(false);
      if(record&&recordValues.totalCost===null&&Number(record.pricePerLiter)>0)recordValues.customPricePerLiter=Number(record.pricePerLiter);
    }
    if(kind==='expenses'){recordValues.ownershipPeriod=String(record?.ownershipPeriod??'CURRENT_OWNERSHIP');recordValues.paidBy=String(record?.paidBy??'USER');recordValues.totalServiceCost=typeof record?.totalServiceCost==='number'?record.totalServiceCost:null;recordValues.userPaidAmount=typeof record?.userPaidAmount==='number'?record.userPaidAmount:null;recordValues.serviceOdometerKm=typeof record?.serviceOdometerKm==='number'?record.serviceOdometerKm:null;recordValues.sourceProof=String(record?.sourceProof??'');}
    setError(''); setEditing(record); setValues(recordValues); dialog.current?.showModal();
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();if(submitLock.current)return;submitLock.current=true; setBusy(true); setError('');
    if(effectiveFields.some(field=>field.type==='boolean'&&!field.optional&&!['true','false'].includes(String(values[field.key])))){
      setError('יש לבחור האם המיכל מלא לאחר התדלוק.');submitLock.current=false;setBusy(false);return;
    }
    const data = Object.fromEntries(effectiveFields.map(field => {
      const value = values[field.key];
      return [field.key, field.type === 'boolean' ? value === 'true' : field.type === 'number' || ['roadMonth','reminderDays'].includes(field.key) ? (value === '' || value === null || value === undefined) && field.optional ? null : Number(value) : field.type==='date' && field.optional ? value || null : value ?? ''];
    }));
    if(kind==='fuel'){
      if(!editing&&requestId.current)data.clientRequestId=requestId.current;
      // Explicitly entering actual kilometers replaces the old source selector. Historical
      // unconfirmed values are never confirmed just by editing unrelated fields.
      const entered=fuelHasPreviousFull(values,editing)&&distanceTouched&&Number(values.actualDistanceKm)>0;
      data.distanceMode=String(editing?.distanceMode??'trip');
      data.distanceSource='MANUAL';
      if(!editing||distanceTouched){
        data.distanceConfirmed=entered;
        data.actualDistanceKm=entered?Number(values.actualDistanceKm):null;
      }else{
        delete data.actualDistanceKm;
      }
      data.customPricePerLiter=data.customPricePerLiter===null?null:Number(data.customPricePerLiter);
    }
    if(kind==='expenses'&&!serviceTypes.includes(String(data.type))){data.ownershipPeriod='UNKNOWN';data.paidBy='UNKNOWN';data.totalServiceCost=null;data.userPaidAmount=null;data.serviceOdometerKm=null;data.sourceProof='';}
    try {
      await save(kind,data,editing?.id);
      dialog.current?.close();
      if(typeof data.date==='string')onSavedDate?.(data.date);
      setMessage(kind==='fuel'?'התדלוק נשמר.':'נשמר.');
      router.refresh();
    }
    catch (e) { setError(e instanceof Error ? e.message : 'לא ניתן להתחבר. נסה שוב.'); }
    finally { submitLock.current=false;setBusy(false); }
  }
  async function removeRecord(record:ModuleRecord){
    setBusy(true);setError('');setRemovedIds(current=>new Set(current).add(record.id));
    try{await save(kind,undefined,record.id,true);setMessage('נמחק.');router.refresh();}
    catch(e){setRemovedIds(current=>{const next=new Set(current);next.delete(record.id);return next;});setError(e instanceof Error?e.message:'לא ניתן למחוק.');}
    finally{setBusy(false);}
  }
  const visibleRecords=records.filter(record=>!removedIds.has(record.id));
  const displayRecords=previewCount&&!showAll?visibleRecords.slice(0,previewCount):visibleRecords;
  const closeOnBackdrop=(event:React.MouseEvent<HTMLDialogElement>)=>{const box=event.currentTarget.getBoundingClientRect();if(event.target===event.currentTarget&&!busy&&(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom))event.currentTarget.close();};
  const recordList=detailOnly&&!historyOpen?null:visibleRecords.length === 0 ? <div className="journal-empty">{kind==='fuel'?'אין תדלוקים בתצוגה הזו.':kind==='car-washes'?'לא נרשמו שטיפות בחודש הזה. הוסף שטיפה כדי לכלול אותה בהוצאות הרכב.':'עדיין אין רשומות.'} {disabled ? 'יש להוסיף רכב.' : `אפשר לבחור „${action}” כדי להתחיל.`}</div> :
      <div className="journal-list">{displayRecords.map(record => {
        const text = describe(record);
        if(kind==='expenses'&&serviceTypes.includes(String(record.type))){const owner={BEFORE_PURCHASE:'לפני רכישת הרכב',CURRENT_OWNERSHIP:'במהלך הבעלות שלי',UNKNOWN:'תקופת בעלות לא ידועה',UNKNOWN_LEGACY:'רשומה ותיקה'}[String(record.ownershipPeriod)]??'תקופת בעלות לא ידועה',payer={USER:'שולם על ידי',PREVIOUS_OWNER:'שולם בידי הבעלים הקודם',THIRD_PARTY:'שולם בידי גורם אחר',UNKNOWN:'זהות המשלם לא ידועה',UNKNOWN_LEGACY:'רשומה ותיקה'}[String(record.paidBy)]??'זהות המשלם לא ידועה',invoice=record.totalServiceCost===null||record.totalServiceCost===undefined?'עלות כוללת לא ידועה':`עלות כוללת ${Number(record.totalServiceCost).toLocaleString('he-IL')} ₪`;text.detail=`${text.detail??''} · ${owner} · ${payer} · ${invoice}`;}
        return <article key={record.id} className="journal-row"><div><h3>{text.title}</h3>{text.items?<div className="record-detail-grid">{text.items.map(item=><span key={item.label}><small>{item.label}</small><strong>{item.value}</strong></span>)}</div>:text.detail&&<p>{text.detail}</p>}{text.items&&text.detail&&<p>{text.detail}</p>}{text.extra}</div>{text.status&&<span className={`record-status ${text.status==='פתוח'?'open':''}`}>{text.status}</span>}<div className="row-actions">
          <button className="icon-button" disabled={!ready || busy} aria-label={`עריכת ${text.title}`} onClick={() => edit(record)}><Pencil size={17}/></button>
          <button className="icon-button" disabled={!ready || busy} aria-label={`${kind==='vehicles'?'העברה לארכיון של':'מחיקת'} ${text.title}`} onClick={() => {if(confirmDeletion){setRemoving(record);setError('');deletion.current?.showModal();}else void removeRecord(record);}}><Trash2 size={17}/></button>
        </div></article>;
      })}</div>;
  return <section id={kind==='car-washes'?'car-wash-history':undefined} className={`journal-panel ${detailOnly?'vehicle-detail-only':''} ${kind==='car-washes'?`car-washes-panel ${collapsed?'is-collapsed':''}`:''} ${kind==='water'?'water-journal':''} ${kind==='vehicles'?'vehicles-panel':''} ${kind==='fuel'?'fuel-journal':''} ${kind==='policies'?'policies-panel':''}`}>
    {!detailOnly&&<><div className="section-heading"><div><h2>{title}</h2>{!['vehicles','expenses','car-washes'].includes(kind)&&<p>{kind==='fuel'?'מהתדלוק האחרון לראשון':'רשומות אחרונות'}</p>}</div>
      {!hideAction&&<button className="button primary" disabled={disabled || !ready || busy} onClick={() => edit(null)}>{action}<Plus size={17}/></button>}
    </div>
    {headerExtra}{notice}{kind!=='vehicles'&&<p className="feedback" role="status">{message}</p>}
    {disabled && <p className="module-hint">יש להוסיף רכב כדי להתחיל לתעד {kind==='car-washes'?'שטיפות':'תדלוקים'}.</p>}
    </>}
    {!detailOnly&&<>{recordList}{previewCount&&visibleRecords.length>previewCount&&<button className="button secondary" aria-expanded={showAll} onClick={()=>setShowAll(value=>!value)}>{showAll?'צמצום היסטוריה':`כל התדלוקים (${visibleRecords.length})`}</button>}</>}
    {detailOnly&&message&&!historyOpen&&<p className="feedback" role="status">{message}</p>}
    {detailOnly&&<dialog ref={historyDialog} className="modal vehicle-history-modal" onClose={()=>setHistoryOpen(false)} onClick={closeOnBackdrop}><div className="modal-heading"><div><span className="eyebrow">רכב</span><h2>{title}</h2></div><button type="button" className="icon-button" aria-label="סגירת ההיסטוריה" onClick={()=>historyDialog.current?.close()}><X size={20}/></button></div>{historyOpen&&<><button className="button primary" disabled={disabled||busy} onClick={()=>edit(null)}>{action}<Plus size={17}/></button>{headerExtra}{message&&<p role="status" className="feedback">{message}</p>}{recordList}</>}</dialog>}
    <dialog className={`modal record-modal ${kind==='fuel'?'fuel-entry-modal':''}`} ref={dialog} onClick={closeOnBackdrop} onCancel={event => { if (busy) event.preventDefault(); }}><form onSubmit={submit}>
      <div className="modal-heading"><div><span className="eyebrow">{title}</span><h2>{editing ? `עריכת רשומה: ${title}` : action}</h2></div><button type="button" className="icon-button" disabled={busy} aria-label="סגירת הטופס" onClick={() => dialog.current?.close()}><X size={20}/></button></div>
      <h3 className="form-section-title">{kind==='fuel'?'פרטי התדלוק':'פרטי הרשומה'}</h3>
      <div className="record-form-grid">{effectiveFields.filter(field=>!field.hidden&&(!field.showWhen||field.showWhen(values,editing))).map(field => <label className={[field.compact?'compact-field':'',field.wide&&!(kind==='fuel'&&field.key==='dashboardKmPerLiter'&&values.isFullTank!=='true')?'wide-field':''].join(' ')} key={field.key} htmlFor={`${kind}-${field.key}`}><span>{field.label}{field.optional && !field.hideOptional && <span className="optional"> (לא חובה)</span>}</span>
        {field.type==='boolean' ? <div id={`${kind}-${field.key}`} className="boolean-control" role="radiogroup" aria-label={field.label} aria-required={!field.optional}>{[{value:'true',label:'כן'},{value:'false',label:'לא'}].map(option=><button key={option.value} type="button" role="radio" aria-checked={values[field.key]===option.value} onKeyDown={event=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();setValues({...values,[field.key]:option.value==='true'?'false':'true'});((event.currentTarget.nextElementSibling??event.currentTarget.previousElementSibling) as HTMLButtonElement|null)?.focus();}}} onClick={()=>setValues({...values,[field.key]:option.value})}>{option.label}</button>)}</div> : field.options ? <select id={`${kind}-${field.key}`} required={!field.optional} value={String(values[field.key] ?? '')} onChange={event => setValues({ ...values, [field.key]: event.target.value })}>{field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select> :
          field.type==='license'?<LicensePlateInput value={String(values[field.key]??'')} year={Number(values.year)} month={Number(values.roadMonth)} onChange={value=>setValues({...values,[field.key]:value})}/>:field.type==='date'?<IsraeliDatePicker required={!field.optional} label={field.label} value={String(values[field.key]??'')||null} onChange={value=>{if(kind==='fuel'&&field.key==='date'){setDistanceTouched(false);setValues({...values,date:value,actualDistanceKm:null});}else setValues({...values,[field.key]:value});}}/>:<input id={`${kind}-${field.key}`} type={field.type ?? 'text'} inputMode={field.type==='number'?(field.step&&field.step!=='1'?'decimal':'numeric'):undefined} required={!field.optional} min={field.min} max={field.maxByVehicle?.[String(values.vehicleId)]??field.max} maxLength={field.type === undefined || field.type === 'text' ? field.max ?? 200 : undefined} step={field.step} value={values[field.key] ?? ''} onChange={event => {if(kind==='fuel'&&field.key==='actualDistanceKm')setDistanceTouched(true);setValues({ ...values, [field.key]: event.target.value,...(kind==='fuel'&&field.key==='totalCost'?{customPricePerLiter:null}:kind==='fuel'&&field.key==='customPricePerLiter'?{totalCost:null}:{}) });}}/>}
      </label>)}</div>
      {kind==='fuel'&&<><p className="module-hint">אפשר להזין סכום ששולם או מחיר לליטר. {Number(values.liters)>0&&(values.totalCost!==null&&values.totalCost!==''?`מחיר מחושב לליטר: ${(Number(values.totalCost)/Number(values.liters)).toFixed(3)} ₪`:Number(values.customPricePerLiter)>0?`סכום מחושב: ${(Number(values.liters)*Number(values.customPricePerLiter)).toFixed(2)} ₪`:'')}</p><p className="module-hint">{editing&&values.date!==editing.date?'אם הזזת את התדלוק לתאריך אחר, יש לוודא שהמרחק בפועל שייך למחזור המעודכן.':'אפשר להשלים קילומטר בפועל גם לאחר השמירה. הטווח הממוצע אינו משתתף בחישוב הצריכה.'}</p></>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => dialog.current?.close()}>ביטול</button><button type="submit" className="button primary" disabled={busy}>{busy ? 'שומר…' : 'שמירת רשומה'}</button></div>
    </form></dialog>
    <dialog className="modal small-modal" ref={deletion} onClick={closeOnBackdrop} onCancel={event => { if (busy) event.preventDefault(); }}>
      <div className="modal-heading"><div><span className="eyebrow">{title}</span><h2>{kind === 'vehicles' ? 'להעביר את הרכב לארכיון?' : 'למחוק את הרשומה?'}</h2></div><button type="button" className="icon-button" aria-label="סגירה" disabled={busy} onClick={()=>deletion.current?.close()}><X size={20}/></button></div><p>{kind === 'vehicles' ? 'הרכב יועבר לארכיון. התדלוקים וההיסטוריה יישמרו וניתן יהיה לשחזר אותו.' : 'הרשומה תימחק לצמיתות.'}</p>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => deletion.current?.close()}>ביטול</button><button className="button danger" disabled={busy} onClick={async () => {
        if (!removing) return; setBusy(true); setError('');
        try { await save(kind, undefined, removing.id, true); deletion.current?.close(); setMessage(kind==='vehicles'?'הרכב הועבר לארכיון.':'נמחק.'); router.refresh(); }
        catch (e) { setError(e instanceof Error ? e.message : 'לא ניתן למחוק.'); } finally { setBusy(false); }
      }}>{busy ? 'שומר…' : kind==='vehicles'?'העברה לארכיון':'מחיקה'}</button></div>
    </dialog>
  </section>;
}

function Goals({ module, summary }: { initialVehicleId?:string;module: 'water' | 'nutrition'; summary: Summary }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => setReady(true), []);
  const targets=nutritionTargets(summary),bmr=targets?.bmr,tdee=targets?.tdee;
  const fields = module === 'water' ? [{ key: 'waterGoalMl', label: 'יעד מים יומי (מ״ל)', value: summary.waterGoalMl, max: 20000 }] : [];
  return <section className={`goals-panel ${module==='nutrition'?'nutrition-goals':''}`}><h2>{module==='water'?'היעד היומי שלך':'יעדי תזונה'}</h2>{module==='nutrition'&&<p className="module-hint">היעדים מחושבים אוטומטית לפי הפרטים האישיים. הערכים הם אומדן יומי.</p>}{module==='nutrition'&&<div className="metabolism-cards"><div><small>BMR</small><strong>{bmr?.toLocaleString('he-IL')??'—'}</strong><span>קלוריות במנוחה</span></div><div><small>TDEE</small><strong>{tdee?.toLocaleString('he-IL')??'—'}</strong><span>הוצאה יומית משוערת</span></div></div>}<form onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const form = new FormData(event.currentTarget);
    const data:Record<string,string|number|null>=Object.fromEntries(fields.map(field => [field.key, form.get(field.key) ? Number(form.get(field.key)) : null]));
    if(module==='water'){data.waterDayStart=String(form.get('waterDayStart'));data.waterDayEnd=String(form.get('waterDayEnd'));data.waterPaceIntervalHours=Number(form.get('waterPaceIntervalHours'));}
    if(module==='nutrition'){
      data.age=form.get('age')?Number(form.get('age')):null;data.sex=String(form.get('sex')||'')||null;data.heightCm=form.get('heightCm')?Number(form.get('heightCm')):null;data.weightKg=form.get('weightKg')?Number(form.get('weightKg')):null;data.activityLevel=String(form.get('activityLevel')||'')||null;data.weightGoal=String(form.get('weightGoal')||'')||null;

    }
    try { await save('goals', data); setMessage('היעדים נשמרו.'); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'לא ניתן לשמור.'); } finally { setBusy(false); }
  }}>{module==='nutrition'&&<><label>גיל<input name="age" type="number" min="13" max="120" defaultValue={summary.age??''}/></label><label>מין לחישוב<select name="sex" defaultValue={summary.sex??''}><option value="">בחירה</option><option value="male">זכר</option><option value="female">נקבה</option></select></label><label>גובה (ס״מ)<input name="heightCm" type="number" min="100" max="250" defaultValue={summary.heightCm??''}/></label><label>משקל (ק״ג)<input name="weightKg" type="number" min="30" max="400" step="0.1" defaultValue={summary.weightKg??''}/></label><label>רמת פעילות<select name="activityLevel" defaultValue={summary.activityLevel??''}><option value="">בחירה</option><option value="sedentary">מעטה</option><option value="light">קלה</option><option value="moderate">בינונית</option><option value="active">גבוהה</option><option value="very_active">גבוהה מאוד</option></select></label><label>מטרה<select name="weightGoal" defaultValue={summary.weightGoal??''}><option value="">בחירה</option><option value="lose">ירידה במשקל</option><option value="maintain">שמירה על המשקל</option><option value="gain">עלייה במשקל / מסה</option></select></label></>}{fields.map(field => <label key={field.key}>{field.label}<input name={field.key} type="number" min={1} max={field.max} step="1" defaultValue={field.value ?? ''}/></label>)}{module==='water'&&<details className="water-pacing-settings"><summary>תכנון קצב שתייה — ללא התראות</summary><p>שעות אלו משמשות את גרף ההתקדמות בלבד. שעות ותדירות ההתראות מוגדרות ב״תזכורות שתייה״.</p><div className="water-goal-schedule"><label>שעת התחלה<select name="waterDayStart" defaultValue={summary.waterDayStart}>{wholeHours.slice(0,-1).map(time=><option key={time}>{time}</option>)}</select></label><label>שעת סיום<select name="waterDayEnd" defaultValue={summary.waterDayEnd}>{wholeHours.slice(1).map(time=><option key={time}>{time}</option>)}</select></label><label>מרווח שעות<select name="waterPaceIntervalHours" defaultValue={summary.waterPaceIntervalHours}><option value="2">כל שעתיים</option><option value="4">כל ארבע שעות</option></select></label></div></details>}
    <div className="goal-actions">{module==='nutrition'&&<button className="button primary" name="action" value="calculate" disabled={busy||!ready}>חישוב אוטומטי ושמירה</button>}{module==='water'&&<button className="button secondary" disabled={busy || !ready}>{busy ? 'שומר…' : 'שמירת היעד'}</button>}</div>
  </form>{error && <p className="error-text" role="alert">{error}</p>}<p className="feedback" role="status">{message}</p></section>;
}

function sundayWeek(value:Date){const start=new Date(Date.UTC(value.getUTCFullYear(),0,1));start.setUTCDate(start.getUTCDate()-start.getUTCDay());return Math.floor((value.getTime()-start.getTime())/(7*86400000))+1;}

function WaterDashboard({amount,goal,records,today,startTime,endTime,intervalHours,timeZone}:{amount:number;goal:number|null;records:ModuleRecord[];today:string;startTime:string;endTime:string;intervalHours:number;timeZone:string}){
  const [weekOffset,setWeekOffset]=useState(0);
  const [clock,setClock]=useState<Date|null>(null);
  useEffect(()=>{setClock(new Date());const timer=window.setInterval(()=>setClock(new Date()),60000);return()=>window.clearInterval(timer);},[]);
  const percent=goal?Math.round(amount/goal*100):0,fill=Math.min(100,Math.max(0,percent));
  const todayDate=new Date(`${today}T00:00:00Z`);
  const weekStart=new Date(todayDate);weekStart.setUTCDate(weekStart.getUTCDate()-weekStart.getUTCDay()+weekOffset*7);
  const days=Array.from({length:7},(_,index)=>{const date=new Date(weekStart);date.setUTCDate(date.getUTCDate()+index);const key=date.toISOString().slice(0,10),recorded=records.filter(record=>String(record.date)===key).reduce((sum,record)=>sum+Number(record.amountMl),0),total=key===today?amount:recorded,shortDate=`${String(date.getUTCDate()).padStart(2,'0')}/${String(date.getUTCMonth()+1).padStart(2,'0')}`;return {key,total,label:new Intl.DateTimeFormat('he-IL',{weekday:'narrow',timeZone:'UTC'}).format(date),shortDate};});
  const weekNumber=sundayWeek(weekStart),weekTotal=days.reduce((sum,day)=>sum+day.total,0);
  const timeMarks=waterTimeMarks(startTime,endTime,intervalHours===4?4:2);
  let currentMinute:number|null=null;if(clock){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(clock).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));currentMinute=Number(parts.hour)*60+Number(parts.minute);}
  const expectedNow=goal&&currentMinute!==null?expectedWaterAt(goal,currentMinute,startTime,endTime):0;
  return <section className="water-dashboard-card">
    <div className="hydration-vessel" role="progressbar" aria-label="התקדמות בצריכת המים היומית" aria-valuemin={0} aria-valuemax={100} aria-valuenow={fill}>
      <div className="hydration-water" style={{height:`${fill}%`}}><i/><i/><i/></div>
      <div className="hydration-reading"><strong>{amount.toLocaleString('he-IL')}</strong><span>מתוך {goal?.toLocaleString('he-IL')??'—'} מ״ל</span><b>{percent}%</b></div>
    </div>
    <div className="water-week"><div className="water-week-heading"><button type="button" aria-label="השבוע הקודם" onClick={()=>setWeekOffset(value=>value-1)}><ChevronRight/></button><div><span>צריכת מים לשבוע {weekNumber}</span><strong>{weekTotal.toLocaleString('he-IL')} מ״ל</strong></div><button type="button" aria-label="השבוע הבא" disabled={weekOffset===0} onClick={()=>setWeekOffset(value=>Math.min(0,value+1))}><ChevronLeft/></button></div><div className="water-week-bars">{days.map(day=>{const dayPercent=goal?Math.min(100,day.total/goal*100):0,isToday=day.key===today,isLate=isToday&&weekOffset===0&&Boolean(expectedNow&&day.total<expectedNow);return <div className={`${isToday?'today':''} ${isLate?'late':''}`} key={day.key}><span className="water-day-pill"><i style={{height:`${dayPercent}%`}}/><span className="water-time-scale">{timeMarks.map((minute,index)=><b key={minute} style={{bottom:`${timeMarks.length===1?0:index/(timeMarks.length-1)*100}%`}}>{String(Math.floor(minute/60)).padStart(2,'0')}</b>)}</span></span><small><span>{day.label}</span><time dateTime={day.key}>{day.shortDate}</time></small><b className="water-day-total">{day.total.toLocaleString('he-IL')} מ״ל</b></div>})}</div></div>
  </section>;
}

function WaterServingIcon({amount}:{amount:number}){
  if(amount===250)return <svg className="water-serving-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 8h20l-3 32H17L14 8Z"/><path d="M17 27c5-3 9 3 14 0l-1 11H18l-1-11Z" className="fill"/></svg>;
  if(amount===750)return <svg className="water-serving-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M17 10h14l2 5-2 25H17l-2-25 2-5Z"/><path d="M16 16h16M19 7h10M20 4h8"/><path d="M18 24h12l-1 14H19l-1-14Z" className="fill"/></svg>;
  const large=amount===1000;
  return <svg className={`water-serving-icon ${large?'large':''}`} viewBox="0 0 48 48" aria-hidden="true"><path d="M20 5h8v5l4 5v25H16V15l4-5V5Z"/><path d="M18 25h12v13H18V25Z" className="fill"/><path d="M20 9h8"/></svg>;
}

async function registeredDevice(subscription:PushSubscription|null){if(!subscription||!('Notification' in window)||Notification.permission!=='granted')return false;const response=await fetch(`/api/push/subscriptions?endpoint=${encodeURIComponent(subscription.endpoint)}`);return response.ok&&Boolean((await response.json()).deviceEnabled);}

function decodeKey(value:string){const padding='='.repeat((4-value.length%4)%4),base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/'),raw=atob(base64);return Uint8Array.from([...raw].map(char=>char.charCodeAt(0)));}

function WaterReminders({summary}:{summary:Summary}){
  const [enabled,setEnabled]=useState(summary.waterReminderEnabled),[start,setStart]=useState(summary.waterReminderStart),[end,setEnd]=useState(summary.waterReminderEnd),[interval,setInterval]=useState(summary.waterReminderIntervalMinutes);
  const [deviceReady,setDeviceReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  useEffect(()=>{setEnabled(summary.waterReminderEnabled);setStart(summary.waterReminderStart);setEnd(summary.waterReminderEnd);setInterval(summary.waterReminderIntervalMinutes);},[summary.waterReminderEnabled,summary.waterReminderStart,summary.waterReminderEnd,summary.waterReminderIntervalMinutes]);
  useEffect(()=>{let active=true;(async()=>{if(!('serviceWorker' in navigator)||!('PushManager' in window))return;const registration=await navigator.serviceWorker.ready;const subscription=await registration.pushManager.getSubscription();const connected=await registeredDevice(subscription);if(active)setDeviceReady(connected);})().catch(()=>{});return()=>{active=false;};},[]);
  async function enableDevice(){if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))throw new Error('הדפדפן הזה אינו תומך בהתראות Push.');const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('לא ניתנה הרשאה להתראות.');const registration=await navigator.serviceWorker.ready,existing=await registration.pushManager.getSubscription(),config=await fetch('/api/push/subscriptions').then(response=>response.json());if(!config.publicKey)throw new Error('שירות ההתראות עדיין לא הוגדר בשרת.');const subscription=existing??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(config.publicKey)});const response=await fetch('/api/push/subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(subscription.toJSON())});if(!response.ok)throw new Error('לא ניתן לשמור את המכשיר להתראות.');setDeviceReady(true);}
  async function submit(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage('');setError('');try{await save('water-reminders',{enabled,startTime:start,endTime:end,intervalMinutes:interval});setMessage(enabled?'תזכורות השתייה נשמרו בחשבון. חיבור Push מוגדר בנפרד לכל מכשיר.':'תזכורות השתייה כובו.');}catch(e){setError(e instanceof Error?e.message:'לא ניתן לשמור את התזכורות.');}finally{setBusy(false);}}
  async function toggle(next:boolean){setEnabled(next);setBusy(true);setMessage('');setError('');try{await save('water-reminders',{enabled:next,startTime:start,endTime:end,intervalMinutes:interval});setMessage(next?'התזכורות הופעלו בחשבון. יש לוודא שהמכשיר מחובר ל־Push.':'התזכורות כובו.');}catch(e){setEnabled(!next);setError(e instanceof Error?e.message:'לא ניתן לשנות את ההתראות.');}finally{setBusy(false);}}
  async function activateDevice(){setBusy(true);setMessage('');setError('');try{await enableDevice();setMessage('המכשיר מחובר להתראות.');}catch(e){setError(e instanceof Error?e.message:'לא ניתן להפעיל התראות במכשיר הזה.');}finally{setBusy(false);}}
  const startChoices=reminderTimes.includes(start)?reminderTimes:[start,...reminderTimes],endChoices=reminderTimes.includes(end)?reminderTimes:[end,...reminderTimes];
  return <section className="water-reminders"><div className="water-reminder-title"><span><Bell/></span><div><h2>תזכורות שתייה</h2><p>בחירת שעות קבועות שבהן SBO יזכיר לך לשתות.</p></div></div><form onSubmit={submit}><label className="water-reminder-toggle"><span>תזכורות מופעלות בחשבון</span><input type="checkbox" checked={enabled} disabled={busy} onChange={event=>void toggle(event.target.checked)}/><i aria-hidden="true"/></label><div className="water-reminder-grid"><label>שעת התחלה<select required value={start} onChange={event=>setStart(event.target.value)}>{startChoices.map(time=><option key={time}>{time}</option>)}</select></label><label>שעת סיום<select required value={end} onChange={event=>setEnd(event.target.value)}>{endChoices.map(time=><option key={time}>{time}</option>)}</select></label><label>תדירות<select value={interval} onChange={event=>setInterval(Number(event.target.value))}><option value={30}>כל חצי שעה</option><option value={60}>כל שעה</option><option value={90}>כל שעה וחצי</option><option value={120}>כל שעתיים</option><option value={180}>כל 3 שעות</option><option value={240}>כל 4 שעות</option></select></label></div><button className="button primary" disabled={busy}>{busy?'שומר…':'שמירת שעות'}</button></form>{enabled&&!deviceReady&&<div className="water-device-setup"><p className="module-hint">באייפון ובאייפד יש להוסיף את SBO למסך הבית ולפתוח אותו משם פעם אחת.</p><button type="button" className="button secondary" disabled={busy} onClick={()=>void activateDevice()}>הפעלת התראות במכשיר הזה</button></div>}{message&&<p className="feedback" role="status">{message}</p>}{error&&<p className="error-text" role="alert">{error}</p>}</section>;
}

function FuelPriceCard({data,loading,format}:{data:FuelPriceResult|null;loading:boolean;format:(value:number)=>string}){
  const dialog=useRef<HTMLDialogElement>(null);
  return <><button type="button" className="fuel-price-card" onClick={()=>dialog.current?.showModal()}><small>מחיר ממוצע לליטר · בנזין 95 בשירות עצמי</small><strong>{data?format(data.average):loading?'בודק מחיר…':'לא זמין כרגע'} <span>לליטר</span></strong><em>{data?.online?'הצגת מחיר הייחוס':data?'מחיר גיבוי':'מחיר ייחוס'}</em></button><dialog ref={dialog} className="modal fuel-price-modal" onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}><div className="modal-heading"><div><span className="eyebrow">מחיר רשמי לליטר · שירות עצמי</span><h2>מחירי בנזין 95</h2></div><button className="icon-button" aria-label="סגירה" onClick={()=>dialog.current?.close()}><X/></button></div><div className="station-prices">{data?.stations.map(station=><a href={station.sourceUrl} target="_blank" rel="noreferrer" key={station.name}><span>{station.name}</span><strong>{format(station.price)} לליטר</strong></a>)}</div><p className="module-hint">מחיר בנזין 95 בשירות עצמי מפוקח ולכן עשוי להיות זהה בין הרשתות. המחיר אינו כולל הנחות, מבצעים או מועדוני לקוחות.</p><small className="price-updated">עודכן: {data?prettyDate(data.checkedAt):'לא זמין'}</small></dialog></>;
}

function CarNotifications({summary}:{summary:Summary}){
  const [enabled,setEnabled]=useState(summary.vehicleReminderEnabled),[deviceReady,setDeviceReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  useEffect(()=>setEnabled(summary.vehicleReminderEnabled),[summary.vehicleReminderEnabled]);
  useEffect(()=>{let active=true;(async()=>{if(!('serviceWorker'in navigator)||!('PushManager'in window))return;const registration=await navigator.serviceWorker.ready,subscription=await registration.pushManager.getSubscription();const connected=await registeredDevice(subscription);if(active)setDeviceReady(connected);})().catch(()=>{});return()=>{active=false;};},[]);
  async function toggle(next:boolean){setEnabled(next);setBusy(true);setMessage('');setError('');try{await save('vehicle-reminders',{enabled:next});setMessage(next?'התראות הרכב הופעלו ונשמרו.':'התראות הרכב כובו.');}catch(e){setEnabled(!next);setError(e instanceof Error?e.message:'לא ניתן לשנות את ההתראות.');}finally{setBusy(false);}}
  return <section className="car-notifications"><div><ShieldCheck/><span><strong>התראות תחזוקת רכב</strong><small>כללי התזכורות נשמרים בחשבון; לקבלת Push יש לחבר את המכשיר</small></span></div><label className="water-reminder-toggle"><span>{enabled?'מופעלות בחשבון':'כבויות בחשבון'}</span><input type="checkbox" checked={enabled} disabled={busy} onChange={event=>void toggle(event.target.checked)}/><i/></label>{enabled&&!deviceReady&&<Link className="button secondary" href="/notifications">חיבור התראות למכשיר</Link>}{message&&<p className="feedback">{message}</p>}{error&&<p className="error-text">{error}</p>}</section>;
}

function MonthlyCostChart({fuel,policies,reminders,expenses,currency,selectedMonth,onMonth}:{fuel:ModuleRecord[];policies:ModuleRecord[];reminders:ModuleRecord[];expenses:ModuleRecord[];currency:string;selectedMonth:string;onMonth:(month:string)=>void}){
 const types={fuel:'דלק',carWashes:'שטיפות',insurance:'ביטוח',maintenance:'טיפולים וטסט',parking:'חניה ואגרה',other:'אחר'},keys=Object.keys(types) as Array<keyof typeof types>;
 const [visible,setVisible]=useState<Set<keyof typeof types>>(()=>new Set(keys));
 const format=new Intl.NumberFormat('he-IL',{style:'currency',currency,maximumFractionDigits:2}),[year,month]=selectedMonth.split('-').map(Number);
 const months=Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(year,month-6+i,1)),key=d.toISOString().slice(0,7),cost=vehicleMonthCosts({month:key,fuel,policies,reminders,expenses});return {key,label:new Intl.DateTimeFormat('he-IL',{month:'short',year:'2-digit',timeZone:'UTC'}).format(d),...cost,displayedTotal:keys.reduce((sum,k)=>sum+(visible.has(k)?cost[k]:0),0)};}),max=Math.max(1,...months.map(m=>m.displayedTotal));
 return <section className="cost-chart"><div className="section-heading"><div><h2>עלויות לפי חודשים</h2><p>סה״כ מוצג בגרף · הסתרת קטגוריות אינה משנה את ההוצאות ששולמו</p></div></div><div className="chart-legend">{keys.map(key=><button type="button" className={key} style={{color:VEHICLE_COST_COLORS[key],borderColor:VEHICLE_COST_COLORS[key]}} key={key} aria-pressed={visible.has(key)} aria-label={(visible.has(key)?'הסתר ':'הצג ')+types[key]+' בגרף'} onClick={()=>setVisible(previous=>{const next=new Set(previous);next.has(key)?next.delete(key):next.add(key);return next;})}><i style={{background:VEHICLE_COST_COLORS[key]}}/>{types[key]}<small>{visible.has(key)?'✓':'כבוי'}</small></button>)}</div>{visible.size?<div className="bars">{months.map(m=><button type="button" className="bar-column" key={m.key} aria-label={'סה״כ מוצג '+m.key+': '+format.format(m.displayedTotal)} aria-pressed={selectedMonth===m.key} onClick={()=>onMonth(m.key)}><small>{format.format(m.displayedTotal)}</small><div className="bar" style={{height:Math.max(4,m.displayedTotal/max*180)+'px'}}>{keys.filter(k=>visible.has(k)).map(k=><span key={k} className={k} style={{background:VEHICLE_COST_COLORS[k],height:(m.displayedTotal?m[k]/m.displayedTotal*100:0)+'%'}} title={types[k]+': '+format.format(m[k])}/>)}</div><strong>{m.label}</strong></button>)}</div>:<div className="workout-empty"><p>לא נבחרו קטגוריות להצגה</p><button className="button secondary" onClick={()=>setVisible(new Set(keys))}>הצג הכול</button></div>}<details className="chart-accessible-details"><summary>פירוט מלא לפי חודש וקטגוריה</summary>{months.map(m=><div key={m.key}><h3>{m.label} · סה״כ הוצאות {format.format(m.total)}</h3><dl>{keys.map(k=><div key={k}><dt style={{color:VEHICLE_COST_COLORS[k]}}>{types[k]}</dt><dd>{format.format(m[k])}</dd></div>)}</dl></div>)}</details></section>;
}

function fuelEfficiency(row:ModuleRecord){const value=Number(row.cycleKmPerLiter);return value>0?value:null;}
export function ModuleWorkspace({ initialVehicleId, module, summary, water, vehicles, fuel:allFuel, nutrition, policies:allPolicies, reminders:allReminders, expenses:allExpenses }: { initialVehicleId?:string;module: 'water' | 'car' | 'nutrition'; summary: Summary; water: ModuleRecord[]; vehicles: ModuleRecord[]; fuel: ModuleRecord[]; nutrition: ModuleRecord[]; policies: ModuleRecord[]; reminders: ModuleRecord[]; expenses:ModuleRecord[] }) {
  const [fuelPrice,setFuelPrice]=useState<FuelPriceResult|null>(null);
  const [fuelPriceLoading,setFuelPriceLoading]=useState(module==='car');
  useEffect(()=>{
    if(module!=='car')return;
    const controller=new AbortController();
    async function loadFuelPrice(){
      try {
        const response=await fetch('/api/fuel-price',{signal:controller.signal});
        if(response.ok){
          const price:FuelPriceResult=await response.json();
          if(!controller.signal.aborted)setFuelPrice(price);
        }
      } catch {
        // Refueling stays available with a manually entered price or payment.
      } finally {
        if(!controller.signal.aborted)setFuelPriceLoading(false);
      }
    }
    void loadFuelPrice();
    return ()=>controller.abort();
  },[module]);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [displayWaterMl,setDisplayWaterMl]=useState(summary.waterMl);
  const [manualWaterSignal,setManualWaterSignal]=useState(0);
  const [fuelSignal,setFuelSignal]=useState(0);
  const [vehicleMonth,setVehicleMonth]=useState(summary.today.slice(0,7)),[washSignal,setWashSignal]=useState(0),[washHistorySignal,setWashHistorySignal]=useState(0),[maintenanceSignal,setMaintenanceSignal]=useState(0),[maintenanceHistorySignal,setMaintenanceHistorySignal]=useState(0),[washHistoryMonth,setWashHistoryMonth]=useState('all'),[selectedVehicleId,setSelectedVehicleId]=useState(initialVehicleId??String(vehicles.find(v=>!v.archivedAt&&v.isPrimary)?.id??vehicles.find(v=>!v.archivedAt)?.id??vehicles[0]?.id??''));
  const vehicleId=vehicles.some(row=>row.id===selectedVehicleId)?selectedVehicleId:String(vehicles[0]?.id??''),selectedVehicle=vehicles.find(row=>row.id===vehicleId),fuel=allFuel.filter(row=>row.vehicleId===vehicleId),policies=allPolicies.filter(row=>row.vehicleId===vehicleId),reminders=allReminders.filter(row=>row.vehicleId===vehicleId),expenses=allExpenses.filter(row=>row.vehicleId===vehicleId);
  const [allFuelMonths,setAllFuelMonths]=useState(false);
  const displayedFuel=fuel.filter(row=>allFuelMonths||String(row.date).slice(0,7)===vehicleMonth);
  const monthLabel=new Intl.DateTimeFormat('he-IL',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(vehicleMonth+'-01T00:00:00Z'));
  const paidMaintenance=expenses.filter(row=>['Maintenance','Repair','Test'].includes(String(row.type))&&String(row.date).slice(0,7)===vehicleMonth),maintenancePersonalTotal=paidMaintenance.reduce((sum,row)=>sum+personalVehicleExpenseAmount(row),0);
  const vehicleCosts=useMemo(()=>vehicleMonthCosts({month:vehicleMonth,fuel:allFuel.filter(row=>row.vehicleId===vehicleId),policies:allPolicies.filter(row=>row.vehicleId===vehicleId),reminders:allReminders.filter(row=>row.vehicleId===vehicleId),expenses:allExpenses.filter(row=>row.vehicleId===vehicleId)}),[vehicleMonth,vehicleId,allFuel,allPolicies,allReminders,allExpenses]);
  const [nutritionDraft,setNutritionDraft]=useState<Record<string,string|number|null>|null>(null);
  const [waterHistoryDate,setWaterHistoryDate]=useState(summary.today);
  useEffect(() => { setReady(true); }, []);
  useEffect(()=>setDisplayWaterMl(summary.waterMl),[summary.waterMl]);
  useEffect(()=>setWaterHistoryDate(summary.today),[summary.today]);

  const title = { water: 'צריכת מים יומית', car: 'מרכז הרכב שלי', nutrition: 'תזונה' }[module];
  const Icon = { water: WaterBottleIcon, car: CarFront, nutrition: Utensils }[module];
  const formatMoney = (value: number) => new Intl.NumberFormat('he-IL', { style: 'currency', currency: summary.currency }).format(value);
  const vehicleName = (id: unknown) => String(vehicles.find(vehicle => vehicle.id === id)?.name ?? 'רכב');
  const policyType = (value: unknown) => ({ Mandatory: 'חובה', Comprehensive: 'מקיף + צד ג׳', 'Third party': 'צד ג׳' }[String(value)] ?? String(value));
  const upcoming = reminders.filter(row=>String(row.expiryDate??row.dueDate)>=summary.today&&String(row.expiryDate??row.dueDate)<=new Date(new Date(`${summary.today}T00:00:00Z`).getTime()+30*86400000).toISOString().slice(0,10));
  const insuranceIncomplete=vehicles.filter(vehicle=>vehicle.id===vehicleId).some(vehicle=>{const types=new Set(policies.filter(policy=>policy.vehicleId===vehicle.id).map(policy=>String(policy.type)));return !types.has('Mandatory')||(!types.has('Third party')&&!types.has('Comprehensive'));});
  const waterWeekStart=new Date(`${summary.today}T00:00:00Z`);waterWeekStart.setUTCDate(waterWeekStart.getUTCDate()-waterWeekStart.getUTCDay());
  const waterHistoryDays=Array.from({length:7},(_,index)=>{const date=new Date(waterWeekStart);date.setUTCDate(date.getUTCDate()+index);return {key:date.toISOString().slice(0,10),label:['א','ב','ג','ד','ה','ו','ש'][index]};});
  return <div className={`module-workspace ${module}-workspace`}>
    <div className="topline"><span>סביבת עבודה <span className="crumb">/</span><strong>{title}</strong></span><span>{prettyDate(summary.today)}</span></div>
    <header className={`page-heading ${module==='water'?'water-page-heading':''}`}><div><h1>{title}</h1></div><span className={`module-icon ${module}-card`}><Icon/></span></header>
    {module==='car'&&vehicles.length>0&&<VehicleContext vehicles={vehicles} selected={vehicleId} onSelect={id=>{setSelectedVehicleId(id);const url=new URL(location.href);url.searchParams.set('vehicle',id);history.replaceState(null,'',url);}}/>}
    {module==='car'&&selectedVehicle&&!selectedVehicle.archivedAt&&
      <button className="button primary vehicle-quick-fuel" disabled={!ready} onClick={()=>setFuelSignal(value=>value+1)}>
        הוספת תדלוק <Plus size={17}/>
      </button>}
    <section className="module-stats" aria-label={`סיכום ${title}`}>
      {module === 'water' && <><div><small>צריכת מים יומית</small><strong>{displayWaterMl.toLocaleString('he-IL')} <span>מ״ל</span></strong></div><div><small>יעד יומי</small><strong>{summary.waterGoalMl?.toLocaleString('he-IL') ?? 'יש להגדיר יעד יומי'} <span>{summary.waterGoalMl ? 'מ״ל' : ''}</span></strong></div><div><small>התקדמות</small><strong>{summary.waterGoalMl ? `${Math.round(displayWaterMl / summary.waterGoalMl * 100)}%` : '—'}</strong></div></>}
      {module === 'car' && <><div className="car-vehicle-stat"><VehicleVisual name={String(selectedVehicle?.name??'')}/><small>פרטי הרכב</small><strong className="vehicle-summary">{selectedVehicle?.name||'טרם הוגדר רכב'}</strong><small>{selectedVehicle?[selectedVehicle?.year&&selectedVehicle?.roadMonth?`${String(selectedVehicle?.roadMonth).padStart(2,'0')}/${selectedVehicle?.year}`:null,selectedVehicle?.licensePlate].filter(Boolean).join(' · '):'הוספת רכב תציג כאן את פרטיו'}</small></div><div className="vehicle-alert-kpi"><CarNotifications summary={summary}/></div><div className="vehicle-price-kpi"><small>מחיר הדלק</small><FuelPriceCard data={fuelPrice} loading={fuelPriceLoading} format={formatMoney}/></div></>}
      {module === 'nutrition' && <><div><small>קלוריות היום</small><strong>{summary.calories.toLocaleString('he-IL')} <span>קלוריות</span></strong><small>{summary.calorieGoal ? `יעד: ${summary.calorieGoal.toLocaleString('he-IL')}` : 'לא הוגדר יעד'}</small></div><div><small>חלבון היום</small><strong>{summary.proteinG.toLocaleString('he-IL')} <span>גרם</span></strong><small>{summary.proteinGoalG ? `יעד: ${summary.proteinGoalG.toLocaleString('he-IL')} גרם` : 'לא הוגדר יעד'}</small></div></>}
    </section>
    {module === 'water' && <>
      <div className="quick-water"><h2>הוספת שתייה מהירה</h2><div>{[200, 250, 500, 750, 1000].map(amount => <button key={amount} className="button secondary water-quick-button" disabled={busy || !ready} onClick={async () => {
        setBusy(true); setError(''); setMessage(''); setDisplayWaterMl(current=>current+amount);
        try { await save('water', { amountMl: amount, date: summary.today }); setMessage(`נוספו ${amount} מ״ל.`); router.refresh(); }
        catch (e) { setDisplayWaterMl(current=>Math.max(0,current-amount));setError(e instanceof Error ? e.message : 'לא ניתן לשמור.'); } finally { setBusy(false); }
      }}><WaterServingIcon amount={amount}/><span>{amount} מ״ל</span></button>)}<button className="button secondary manual-water-button" onClick={()=>setManualWaterSignal(value=>value+1)}><Plus/><span>הוספת שתייה ידנית</span></button></div><p role="status" className="feedback">{message}</p>{error && <p role="alert" className="error-text">{error}</p>}</div>
      <WaterDashboard amount={displayWaterMl} goal={summary.waterGoalMl} records={water} today={summary.today} startTime={summary.waterDayStart} endTime={summary.waterDayEnd} intervalHours={summary.waterPaceIntervalHours} timeZone={summary.timezone}/>
      <div className="water-secondary-grid"><WaterReminders summary={summary}/>
      <RecordPanel kind="water" title="היסטוריית שתייה" action="הוספת מים" fields={[numberField('amountMl', 'כמות (מ״ל)', 10000, 1), dateField]} records={water.filter(row=>String(row.date)===waterHistoryDate)} defaults={{ amountMl: 250, date: summary.today }} confirmDeletion={false} hideAction openSignal={manualWaterSignal} headerExtra={<div className="water-history-days" aria-label="בחירת יום בהיסטוריית השתייה">{waterHistoryDays.map(day=><button type="button" className={waterHistoryDate===day.key?'selected':''} aria-pressed={waterHistoryDate===day.key} onClick={()=>setWaterHistoryDate(day.key)} key={day.key}>{day.label}</button>)}</div>} describe={row => ({ title: `${row.amountMl} מ״ל`, detail: `${prettyDate(row.date)} · ${row.createdAt?new Intl.DateTimeFormat('he-IL',{hour:'2-digit',minute:'2-digit',timeZone:summary.timezone}).format(new Date(String(row.createdAt))):''}` })}/></div>
      <Goals module="water" summary={summary}/>
    </>}
    {module === 'car' && <>
      <RecordPanel kind="vehicles" title="רכבים" action="הוספת רכב" records={selectedVehicle?[selectedVehicle]:[]} fields={[{key:'name',label:'סוג הרכב',max:100},{...numberField('year','שנת עלייה לכביש',2100,1900),compact:true},{key:'roadMonth',label:'חודש עלייה לכביש',type:'number',options:Array.from({length:12},(_,index)=>({value:String(index+1),label:String(index+1).padStart(2,'0')})),compact:true},{key:'licensePlate',label:'מספר לוחית רישוי רכב',type:'license'},{...numberField('odometerKm','קילומטראז׳ נוכחי',10000000),compact:true},{...numberField('fuelTankLiters','נפח מכל הדלק (ליטר)',1000,1,'0.1'),compact:true}]} defaults={{name:'',licensePlate:'',year:new Date().getFullYear(),roadMonth:new Date().getMonth()+1,odometerKm:0,fuelTankLiters:''}} describe={row=>({title:String(row.name),items:[{label:'עלייה לכביש',value:row.year&&row.roadMonth?`${String(row.roadMonth).padStart(2,'0')}/${row.year}`:String(row.year??'לא הוזן')},{label:'לוחית רישוי',value:String(row.licensePlate)},{label:'קילומטראז׳',value:`${Number(row.odometerKm).toLocaleString('he-IL')} ק״מ`},{label:'נפח מכל',value:row.fuelTankLiters?`${row.fuelTankLiters} ליטר`:'לא הוזן'},{label:'ביטוח חובה',value:(()=>{const p=policies.filter(p=>p.vehicleId===row.id&&p.type==='Mandatory').at(-1);return p?prettyDate(p.endDate):'לא הוזן תוקף';})()},{label:'ביטוח צד ג׳',value:(()=>{const p=policies.filter(p=>p.vehicleId===row.id&&(p.type==='Third party'||p.type==='Comprehensive')).at(-1);return p?prettyDate(p.endDate):'לא הוזן תוקף';})()},{label:'ביטוח מקיף',value:(()=>{const comprehensive=policies.filter(p=>p.vehicleId===row.id&&p.type==='Comprehensive').at(-1),thirdParty=policies.find(p=>p.vehicleId===row.id&&p.type==='Third party');return comprehensive?prettyDate(comprehensive.endDate):thirdParty?'אין ביטוח מקיף':'לא הוזן תוקף';})()},{label:'תוקף טסט',value:(()=>{const test=reminders.filter(r=>r.vehicleId===row.id&&r.type==='Test').sort((a,b)=>String(b.expiryDate).localeCompare(String(a.expiryDate)))[0];return test?prettyDate(test.expiryDate):'לא הוזן';})()}]})}/>

      {upcoming.length>0&&<section className="alerts-panel"><h2>אירועים ב־30 הימים הקרובים</h2>{upcoming.map(row=><p key={row.id}><strong>{row.title}</strong> · {vehicleName(row.vehicleId)} · {prettyDate(row.expiryDate??row.dueDate)}</p>)}</section>}
      <VehicleCostSummary onMonth={setVehicleMonth} month={vehicleMonth} today={summary.today} currency={summary.currency} fuel={fuel} policies={policies} reminders={reminders} expenses={expenses}/>
      <RecordPanel kind="fuel" title="היסטוריית תדלוקים" action="הוספת תדלוק" openSignal={fuelSignal} hideAction previewCount={3} records={displayedFuel} fuelTimeline={fuel} onSavedDate={date=>setVehicleMonth(date.slice(0,7))} headerExtra={<div className="fuel-history-filter"><strong>{allFuelMonths?'כל החודשים':monthLabel}</strong><button className="button secondary" type="button" aria-pressed={allFuelMonths} onClick={()=>setAllFuelMonths(value=>!value)}>{allFuelMonths?'לחודש שנבחר':'כל החודשים'}</button></div>} disabled={!selectedVehicle||Boolean(selectedVehicle.archivedAt)} fields={[{key:'vehicleId',label:'רכב',options:vehicles.filter(row=>row.id===vehicleId).map(row=>({value:String(row.id),label:String(row.name)})),wide:true},{...dateField,label:'תאריך תדלוק'}, {...numberField('liters','ליטרים שתודלקו',10000,0.01,'0.01'),maxByVehicle:Object.fromEntries(vehicles.map(v=>[String(v.id),Number(v.fuelTankLiters)||10000]))},{...numberField('totalCost','סכום ששולם (₪)',1000000,0,'0.01'),optional:true},{...numberField('customPricePerLiter','מחיר לליטר (₪)',10000,0.001,'0.001'),optional:true},{...numberField('estimatedRangeKm','טווח קילומטר ממוצע',100000,1),optional:true},{key:'isFullTank',label:'האם המיכל מלא לאחר התדלוק?',type:'boolean'},{...numberField('actualDistanceKm','קילומטר בפועל',100000,1),optional:true},{...numberField('currentOdometerKm','מד אוץ',10000000),optional:true,hidden:true},{...numberField('dashboardKmPerLiter','ממוצע מחשב הרכב (ק״מ/ליטר)',200,0.001,'0.001'),optional:true,hidden:true},{key:'notes',label:'הערות',optional:true,max:1000,wide:true}]} defaults={{vehicleId,date:summary.today,totalCost:null,currentOdometerKm:null,liters:'',isFullTank:'true',dashboardKmPerLiter:null,estimatedRangeKm:null,customPricePerLiter:fuelPrice?.online?fuelPrice.average:null,notes:''}} describe={row=>{const cycle=fuelEfficiency(row),baseline=row.isFullTank===true&&!row.previousFullRefuelId,pending=row.cycleStatus==='AWAITING_ACTUAL_DISTANCE',review=row.cycleStatus==='NEEDS_REVIEW';return {title:`${prettyDate(row.date)} · ${row.liters} ל׳`,items:[{label:'מיכל',value:row.isFullTank===true?'מלא':row.isFullTank===false?'חלקי':'לא סווג'},{label:'סכום ששולם',value:formatMoney(Number(row.totalCost??Number(row.liters)*Number(row.pricePerLiter)))}],detail:cycle?`${Number(row.cycleDistanceKm).toLocaleString('he-IL')} ק״מ בפועל · ${Number(row.cycleFuelLiters).toLocaleString('he-IL')} ל׳ · ${cycle.toFixed(2)} ק״מ/ל׳`:undefined,status:cycle?'צריכה חושבה':baseline?undefined:pending?'תדלוק נשמר · ממתין לק״מ בפועל':review?'תדלוק נשמר · המחזור דורש בדיקה':row.isFullTank===false?'תדלוק חלקי נשמר':'יש להשלים סיווג מלא / חלקי',extra:<><details className="fuel-reference-details"><summary>פרטי התדלוק</summary>{row.estimatedRangeKm&&<p>טווח קילומטר ממוצע: {Number(row.estimatedRangeKm).toLocaleString('he-IL')} ק״מ</p>}{row.currentOdometerKm!==null&&<p>מד אוץ: {Number(row.currentOdometerKm).toLocaleString('he-IL')} ק״מ</p>}{row.dashboardKmPerLiter&&<p>ממוצע מחשב הרכב: {Number(row.dashboardKmPerLiter).toFixed(2)} ק״מ/ל׳ · נתון מידע בלבד</p>}{row.actualDistanceKm&&!row.distanceConfirmedAt&&<p>מרחק היסטורי שלא אושר: {String(row.actualDistanceKm)} ק״מ</p>}{row.notes&&<p>{String(row.notes)}</p>}</details></>};}}/>
      <VehicleExpenseMiniTiles washTotal={vehicleCosts.carWashes} washCount={vehicleCosts.washCount} maintenanceTotal={maintenancePersonalTotal} maintenanceCount={paidMaintenance.length} currency={summary.currency} disabled={!ready||!selectedVehicle||Boolean(selectedVehicle.archivedAt)} onAddWash={()=>setWashSignal(value=>value+1)} onWashHistory={()=>setWashHistorySignal(value=>value+1)} onAddMaintenance={()=>setMaintenanceSignal(value=>value+1)} onMaintenanceHistory={()=>setMaintenanceHistorySignal(value=>value+1)}/>
      <RecordPanel kind="reminders" title="טסט" action="הוספת טסט" records={reminders.filter(row=>row.type==='Test')} disabled={!selectedVehicle||Boolean(selectedVehicle.archivedAt)} fields={[{key:'vehicleId',label:'רכב',options:vehicles.filter(row=>row.id===vehicleId).map(row=>({value:row.id,label:String(row.name)}))},{key:'type',label:'',hidden:true},{key:'title',label:'',hidden:true},{key:'dueDate',label:'תאריך ביצוע הטסט',type:'date'},{key:'expiryDate',label:'תאריך גמר הטסט החדש',type:'date'},{...numberField('licenseFee','אגרת טסט',1000000),compact:true},{...numberField('testFee','עלות הטסט',1000000),compact:true},{...numberField('cost','',1000000),hidden:true,optional:true},{key:'reminderDays',label:'התראה לפני גמר הטסט',type:'number',optional:true,options:[{value:'',label:'ללא התראה'},{value:'0',label:'ביום סיום הטסט'},{value:'7',label:'שבוע לפני'},{value:'30',label:'חודש לפני'}]},{key:'reminderTime',label:'שעת ההתראה',options:reminderTimes.map(value=>({value,label:value}))},{key:'notes',label:'הערות',optional:true,max:2000}]} defaults={{vehicleId:vehicleId,type:'Test',title:'טסט',dueDate:summary.today,expiryDate:summary.today,licenseFee:'',testFee:'',cost:null,reminderDays:null,reminderTime:'09:00',notes:''}} describe={row=>({title:`טסט · ${vehicleName(row.vehicleId)}`,detail:`בוצע ${prettyDate(row.dueDate)} · בתוקף עד ${prettyDate(row.expiryDate)} · אגרה ${formatMoney(Number(row.licenseFee))} · טסט ${formatMoney(Number(row.testFee))}`})}/>
      <RecordPanel kind="policies" title="ביטוחים" action="הוספת ביטוח" records={policies} disabled={!selectedVehicle||Boolean(selectedVehicle.archivedAt)} notice={insuranceIncomplete?<p className="module-hint insurance-requirement">לכל רכב יש להגדיר ביטוח חובה ובנוסף ביטוח מקיף + צד ג׳ או ביטוח צד ג׳.</p>:null} fields={[{key:'vehicleId',label:'רכב',options:vehicles.filter(row=>row.id===vehicleId).map(row=>({value:row.id,label:String(row.name)}))},{key:'type',label:'סוג הביטוח',options:[{value:'Mandatory',label:'חובה'},{value:'Comprehensive',label:'מקיף + צד ג׳'},{value:'Third party',label:'צד ג׳'}]},{key:'provider',label:'חברת ביטוח',optional:true,max:100},numberField('annualCost','עלות שנתית',1000000),{key:'startDate',label:'תאריך התחלה',type:'date'},{key:'endDate',label:'תאריך סיום',type:'date'},{key:'reminderDays',label:'התראה לפני גמר הביטוח',type:'number',optional:true,options:[{value:'',label:'ללא התראה'},{value:'0',label:'ביום סיום הביטוח'},{value:'7',label:'שבוע לפני'},{value:'30',label:'חודש לפני'}]},{key:'reminderTime',label:'שעת ההתראה',options:reminderTimes.map(value=>({value,label:value}))}]} defaults={{vehicleId:vehicleId,type:'Mandatory',provider:'',annualCost:'',startDate:summary.today,endDate:summary.today,reminderDays:null,reminderTime:'09:00'}} describe={row=>({title:`${policyType(row.type)} · ${vehicleName(row.vehicleId)}`,detail:`${row.provider||'ללא חברה'} · ${formatMoney(Number(row.annualCost)/12)} לחודש · מסתיים ${prettyDate(row.endDate)}`})}/>

      <RecordPanel kind="car-washes" title="היסטוריית שטיפות" action="הוספת שטיפה" detailOnly historySignal={washHistorySignal} openSignal={washSignal} headerExtra={<label>חודש היסטוריית שטיפות<select aria-label="חודש היסטוריית שטיפות" value={washHistoryMonth} onChange={e=>setWashHistoryMonth(e.target.value)}><option value="all">כל החודשים</option>{washHistoryMonth!=='all'&&!expenses.some(row=>row.type==='CarWash'&&String(row.date).slice(0,7)===washHistoryMonth)&&<option value={washHistoryMonth}>{washHistoryMonth}</option>}{Array.from(new Set(expenses.filter(row=>row.type==='CarWash').map(row=>String(row.date).slice(0,7)))).sort().reverse().map(month=><option key={month} value={month}>{month}</option>)}</select></label>} records={expenses.filter(row=>row.type==='CarWash'&&(washHistoryMonth==='all'||String(row.date).slice(0,7)===washHistoryMonth))} disabled={!selectedVehicle||Boolean(selectedVehicle.archivedAt)} fields={[{key:'vehicleId',label:'רכב',options:vehicles.filter(row=>row.id===vehicleId).map(row=>({value:row.id,label:String(row.name)})),wide:true},dateField,{...numberField('amount','עלות השטיפה',1000000,0.01,'0.01'),compact:true},{key:'washType',label:'סוג שטיפה',optional:true,options:[{value:'',label:'ללא סוג'},...Object.entries(washTypes).map(([value,label])=>({value,label}))]},{key:'location',label:'מיקום',optional:true,max:200},{key:'notes',label:'הערות',optional:true,max:2000,wide:true}]} defaults={{vehicleId:vehicleId,date:summary.today,amount:'',washType:'',location:'',notes:''}} describe={row=>({title:`${prettyDate(row.date)} · ${formatMoney(Number(row.amount))} · ${washTypes[String(row.washType) as keyof typeof washTypes]||'שטיפה'}`,detail:vehicles.length>1?vehicleName(row.vehicleId):undefined,extra:row.location||row.notes?<details className="record-expanded-notes"><summary>פרטים נוספים</summary>{row.location&&<p>מיקום: {String(row.location)}</p>}{row.notes&&<p>{String(row.notes)}</p>}</details>:undefined})}/>
      <RecordPanel kind="expenses" title="טיפולים" detailOnly historySignal={maintenanceHistorySignal} openSignal={maintenanceSignal} action="הוספת טיפול" records={expenses.filter(row=>row.type!=='CarWash').slice(0,200)} disabled={!selectedVehicle||Boolean(selectedVehicle.archivedAt)} fields={[{key:'vehicleId',label:'רכב',options:vehicles.filter(row=>row.id===vehicleId).map(row=>({value:row.id,label:String(row.name)}))},{key:'type',label:'סוג טיפול',options:[{value:'Maintenance',label:'טיפול תקופתי'},{value:'Repair',label:'תיקון'},{value:'Parking',label:'חניה'},{value:'Tolls',label:'כביש אגרה'},{value:'Other',label:'אחר'}]},{key:'title',label:'תיאור הטיפול',max:150},numberField('amount','עלות',1000000),dateField,{key:'nextServiceDate',label:'מועד הטיפול הבא',type:'date',optional:true},{key:'reminderDays',label:'התראה לפני הטיפול',type:'number',optional:true,options:[{value:'',label:'ללא התראה'},{value:'0',label:'ביום הטיפול'},{value:'7',label:'שבוע לפני'},{value:'30',label:'חודש לפני'}]},{key:'reminderTime',label:'שעת ההתראה',options:reminderTimes.map(value=>({value,label:value}))},{key:'notes',label:'הערות',optional:true,max:2000,wide:true}]} defaults={{nextServiceDate:null,reminderDays:null,reminderTime:'09:00',vehicleId:vehicleId,type:'Maintenance',title:'',amount:'',date:summary.today,notes:''}} describe={row=>({title:`${row.title} · ${vehicleName(row.vehicleId)}`,detail:`${prettyDate(row.date)} · ${formatMoney(Number(row.amount))}`})}/>

      <MonthlyCostChart selectedMonth={vehicleMonth} onMonth={setVehicleMonth} fuel={fuel} policies={policies} reminders={reminders} expenses={expenses} currency={summary.currency}/>
    </>}
    {module === 'nutrition' && <>
      <FoodBank today={summary.today} recentFoods={nutrition} onFood={setNutritionDraft} onQuickFood={async food=>{await save('nutrition',food);router.refresh();}}/>
      <NutritionScanner today={summary.today} onProduct={setNutritionDraft}/>
      <RecordPanel kind="nutrition" title="מה אכלתי" action="הוספת ארוחה" records={nutrition} externalDraft={nutritionDraft} onDraftConsumed={()=>setNutritionDraft(null)} fields={[{ key: 'name', label: 'מה אכלת?', max: 200 }, {key:'meal',label:'',hidden:true}, dateField,numberField('quantity','כמות בגרם',10000,0.01,'0.01'),{key:'unit',label:'',hidden:true}, numberField('calories', 'קלוריות', 100000), numberField('proteinG', 'חלבון (גרם)', 10000, 0, '0.1'),numberField('carbsG','פחמימות (גרם)',10000,0,'0.1'),numberField('fatG','שומן (גרם)',10000,0,'0.1'),{key:'barcode',label:'',hidden:true}]} defaults={{ name: '', meal: 'Other', date: summary.today,quantity:100,unit:'גרם', calories: '', proteinG: '',carbsG:0,fatG:0,barcode:'' }} describe={row => ({ title: String(row.name), detail: `${prettyDate(row.date)} · ${formatOne(row.quantity)} ${row.unit||'גרם'} · ${formatOne(row.calories)} קלוריות · ${formatOne(row.proteinG)} גרם חלבון · ${formatOne(row.carbsG)} גרם פחמימות · ${formatOne(row.fatG)} גרם שומן` })}/>
      <Goals module="nutrition" summary={summary}/>
    </>}
  </div>;
}
