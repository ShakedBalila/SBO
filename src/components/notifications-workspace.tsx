'use client';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell,RefreshCw} from 'lucide-react';
import {ReminderControls} from './reminder-controls';
import {accountRequest} from './account-client';
import {bindPushState,connectionInfo,pushCapabilities,pushRegistration,subscriptionBody,syncPushConnection,type PushConnection} from '@/lib/push-client';
function decodeKey(value:string){const raw=atob((value+'='.repeat((4-value.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));}
function deliveryLabel(result:string|null){return result==='DISPLAYED'?'הדפדפן אישר הצגת התראה':result==='PROVIDER_ACCEPTED'?'נשלחה לספק ההתראות; ההצגה טרם אושרה':result==='DISPLAY_FAILED'?'הדפדפן לא הצליח להציג את ההתראה':result==='ACCOUNT_PAUSED'?'ההתראות בחשבון כבויות':result?.startsWith('FAILED')?'השליחה נכשלה; יש לבדוק את החיבור':result==='QUEUED'?'ההתראה בתהליך שליחה':'טרם נשלחה התראה';}
const formatDate=(value:string)=>new Intl.DateTimeFormat('he-IL',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Jerusalem'}).format(new Date(value));
export function NotificationsWorkspace(_props:{water?:boolean;vehicle?:boolean;creatine?:boolean;creatineTime?:string}={}){
 const router=useRouter(),[info,setInfo]=useState<PushConnection|null>(null),[capability,setCapability]=useState<ReturnType<typeof pushCapabilities>|null>(null),[refreshing,setRefreshing]=useState(false),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const readyDevice=useRef<{registration:ServiceWorkerRegistration;subscription:PushSubscription|null}|null>(null);
 const alive=useRef(true),checking=useRef(false),retryTimers=useRef<ReturnType<typeof setTimeout>[]>([]);
 const refresh=useCallback(async(autoSync=true)=>{
  if(checking.current)return;checking.current=true;if(alive.current)setRefreshing(true);
  try{
   const caps=pushCapabilities();if(alive.current)setCapability(caps);
   if(autoSync)await syncPushConnection();
   let subscription:PushSubscription|null=null,registration:ServiceWorkerRegistration|null=null;
   readyDevice.current=null;
   if(caps.supported&&(!caps.ios||caps.standalone)){
    registration=await pushRegistration();
    subscription=await registration.pushManager.getSubscription();
    readyDevice.current={registration,subscription};
   }
   const state=await connectionInfo(subscription,true);if(registration)await bindPushState(registration,state);
   if(alive.current)setInfo(state);
  }catch(error){if(alive.current)setMessage(error instanceof Error?error.message:'לא ניתן לבדוק את מצב ההתראות.');}
  finally{checking.current=false;if(alive.current){setChecked(true);setRefreshing(false);}}
 },[]);
 useEffect(()=>{
  alive.current=true;if(location.hash==='#creatine')router.replace('/workouts#creatine');
  void refresh();const focus=()=>void refresh(),changed=()=>void refresh(false);
  const visible=()=>{if(document.visibilityState==='visible')void refresh();};window.addEventListener('focus',focus);window.addEventListener('sbo-push-change',changed);document.addEventListener('visibilitychange',visible);
  return()=>{alive.current=false;window.removeEventListener('focus',focus);window.removeEventListener('sbo-push-change',changed);document.removeEventListener('visibilitychange',visible);retryTimers.current.forEach(clearTimeout);};
 },[refresh,router]);
 async function connectDevice(){
  const config=info;
  const device=readyDevice.current;
  if(!config?.serverConfigured||!config.publicKey||!device)throw new Error('חיבור ההתראות עדיין לא מוכן. לחץ על ״בדיקת חיבור מחדש״.');
  const {registration}=device;
  let {subscription}=device;
  const key=decodeKey(config.publicKey);
  const existingKey=subscription?.options.applicationServerKey;
  const previousKey=existingKey?new Uint8Array(existingKey):null;
  const keyChanged=previousKey&&(previousKey.length!==key.length||previousKey.some((value,index)=>value!==key[index]));
  if(subscription&&(config.deviceStatus==='expired'||config.deviceStatus==='paused'||keyChanged)){
   await subscription.unsubscribe();
   subscription=null;
  }
  // The registration and key are already loaded. On iOS, make the permission
  // request through subscribe() directly from the user's tap.
  subscription??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  await accountRequest('/api/push/subscriptions',subscriptionBody(subscription));
  readyDevice.current={registration,subscription};
  await bindPushState(registration,await connectionInfo(subscription));
  window.dispatchEvent(new Event('sbo-push-device-updated'));
  return subscription;
 }

 async function toggle(){
  setBusy(true);
  setMessage('');
  try{
   if(info?.deviceEnabled){
    const device=readyDevice.current;
    if(!device)throw new Error('חיבור ההתראות עדיין לא מוכן.');
    if(device.subscription){
     const response=await fetch('/api/push/subscriptions',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:device.subscription.endpoint})});
     if(!response.ok)throw new Error('לא ניתן לנתק את המכשיר.');
     await device.subscription.unsubscribe();
    }
    readyDevice.current={registration:device.registration,subscription:null};
    device.registration.active?.postMessage({type:'SBO_PUSH_CLEAR'});
    window.dispatchEvent(new Event('sbo-push-device-updated'));
    setMessage('ההתראות כובו במכשיר הזה. התזכורות שבחרת נשמרו.');
   }else{
    await connectDevice();
    setMessage('המכשיר מחובר. אפשר לשלוח התראת בדיקה.');
   }
  }catch(error){setMessage(deviceError(error));}
  finally{
   setCapability(pushCapabilities());
   await refresh(false);
   setBusy(false);
  }
 }

 async function testPush(){
  setBusy(true);
  setMessage('');
  try{
   const subscription=info?.deviceEnabled?readyDevice.current?.subscription:await connectDevice();
   if(!subscription)throw new Error('חיבור המכשיר חסר. לחץ על ״בדיקת חיבור מחדש״.');
   const result=await accountRequest('/api/push/test',{endpoint:subscription.endpoint});
   setMessage(result.message);
   retryTimers.current.forEach(clearTimeout);
   retryTimers.current=[1500,5000,15000].map(delay=>setTimeout(()=>void refresh(false),delay));
  }catch(error){setMessage(deviceError(error));}
  finally{
   setCapability(pushCapabilities());
   await refresh(false);
   setBusy(false);
  }
 }

 function deviceError(error:unknown){
  if(typeof Notification!=='undefined'&&Notification.permission==='denied')return 'יש לאפשר התראות ל־SBO בהגדרות האייפון או הדפדפן, ואז לנסות שוב.';
  if(error instanceof DOMException&&error.name==='NotAllowedError')return 'האישור לא הושלם. פתח את SBO ממסך הבית ולחץ שוב כדי לאשר קבלת התראות.';
  return error instanceof Error?error.message:'הפעולה נכשלה. לחץ על ״בדיקת חיבור מחדש״ ונסה שוב.';
 }
 async function removeDevice(id:string){setBusy(true);setMessage('');try{const response=await fetch('/api/push/subscriptions',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}),body=await response.json();if(!response.ok)throw new Error(body.error);setMessage('חיבור המכשיר כובה.');await refresh(false);}catch(error){setMessage(error instanceof Error?error.message:'לא ניתן לכבות את החיבור.');}finally{setBusy(false);}}
 const needsInstall=capability?.ios&&!capability.standalone;
 const blocked=!capability?.supported||needsInstall||capability?.permission==='denied'||!info?.serverConfigured;
 const headline=!checked?'בודק את החיבור…':needsInstall?'יש לפתוח את SBO ממסך הבית':!capability?.supported?'הדפדפן הזה אינו תומך בהתראות':capability.permission==='denied'?'ההתראות חסומות בהגדרות המכשיר':!info?.serverConfigured?'שירות ההתראות אינו מחובר לשרת':!readyDevice.current?'רכיב ההתראות טרם נטען':info.deviceEnabled?(info.accountEnabled?'המכשיר מחובר לקבלת התראות':'המכשיר מחובר; ההתראות בחשבון כבויות'):info.deviceStatus==='reconnect'?'צריך לחדש את חיבור המכשיר':info.deviceStatus==='expired'?'חיבור ההתראות הישן פג. יש לחבר את המכשיר מחדש.':info.deviceStatus==='paused'?'ההתראות במכשיר הזה כבויות':'המכשיר עדיין לא מחובר';
 return <section className="utility-workspace notification-workspace"><header className="page-heading"><div><span className="eyebrow">מרכז בקרה</span><h1>התראות</h1><p>כאן מחברים את הטלפון, בודקים קבלת התראות ובוחרים אילו תזכורות פעילות.</p></div><Bell/></header>
  <section className="utility-card notification-device" aria-labelledby="device-notifications-title"><h2 id="device-notifications-title">חיבור המכשיר הזה</h2><strong className="notification-headline">{headline}</strong>
   {needsInstall&&<div className="notification-help"><p>להפעלת התראות באייפון:</p><ol><li>פתח את SBO ב־Safari.</li><li>לחץ על שיתוף ואז ״הוספה למסך הבית״.</li><li>פתח מהסמל שנוסף, התחבר והפעל התראות כאן.</li></ol></div>}
   {capability?.permission==='denied'&&<p>פתח הגדרות באייפון ← התראות ← SBO, ואפשר התראות. לאחר מכן חזור לכאן ולחץ ״בדיקת חיבור מחדש״.</p>}
   <dl className="notification-checks"><div><dt>שירות השליחה</dt><dd>{!checked?'בודק…':info?.serverConfigured?'מוגדר בשרת':'לא זמין כרגע'}</dd></div><div><dt>הרשאה במכשיר</dt><dd>{capability?.permission==='granted'?'אושרה':capability?.permission==='denied'?'חסומה':'ממתינה לאישור שלך'}</dd></div><div><dt>חיבור לחשבון</dt><dd>{info?.deviceEnabled?'מחובר לחשבון הנוכחי':info?.deviceStatus==='reconnect'?'דורש חיבור מחדש':'אינו מחובר'}</dd></div></dl>
   <button className={`button ${info?.deviceEnabled?'secondary':'primary'}`} disabled={busy||refreshing||!checked||!readyDevice.current||Boolean(blocked)} onClick={()=>void toggle()}>{info?.deviceEnabled?'כיבוי Push במכשיר':info?.deviceStatus==='reconnect'||info?.deviceStatus==='expired'?'חיבור המכשיר מחדש':'חיבור המכשיר להתראות'}</button>
   <button className="button secondary" disabled={busy||refreshing} onClick={()=>{setMessage('');void refresh();}}><RefreshCw size={16}/>בדיקת חיבור מחדש</button>
     </section>
  <section className="utility-card notification-test-card"><h2>בדיקת קבלה בטלפון</h2><p>{info?.deviceEnabled?'שלח התראה ובדוק אם היא הופיעה במכשיר.':'אפשר לחבר את המכשיר ולשלוח התראה בלחיצה אחת.'}</p><button className="button primary notification-test" disabled={busy||refreshing||!checked||!readyDevice.current||Boolean(blocked)} onClick={()=>void testPush()}>{info?.deviceEnabled?'שליחת התראת בדיקה למכשיר הזה':'חיבור ושליחת התראת בדיקה'}</button>
   {message&&<p className="feedback" role="status">{message}</p>}
   {info?.lastDelivery&&<p className="notification-last-delivery" role="status">{deliveryLabel(info.lastDelivery.deliveryResult)}<small>{formatDate(info.lastDelivery.queuedAtUtc)}</small></p>}
   <p className="module-hint">אם הדפדפן אישר הצגה אך לא ראית התראה, בדוק גם מצב ריכוז, צלילים ומסך נעילה בהגדרות המכשיר.</p>
  </section>
  <ReminderControls/>
  {!!info?.devices?.length&&<details className="utility-card notification-devices"><summary>המכשירים שלי ({info.devices.length})</summary><p>אפשר לכבות חיבורים ישנים. מכשיר שכיבית לא יופעל מחדש באופן אוטומטי.</p>{info.devices.map(device=><article key={device.id}><div><strong>{device.device}{device.current?' · המכשיר הזה':''}</strong><small>{device.status==='provider_expired'?'ספק ההתראות ביטל את החיבור':device.status==='paused'?'כבוי':device.status==='expired'?'ההתחברות פגה; יש לפתוח במכשיר ולחדש חיבור':'מחובר'}</small>{device.lastDelivery&&<small>{deliveryLabel(device.lastDelivery.deliveryResult)}</small>}</div><button className="button secondary" disabled={busy||!device.enabled||device.current} onClick={()=>void removeDevice(device.id)}>כיבוי החיבור</button></article>)}</details>}
 </section>;
}
