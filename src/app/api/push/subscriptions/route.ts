import {NextResponse} from 'next/server';
import {z} from 'zod';
import {currentSession} from '@/lib/auth';
import {db} from '@/lib/db';
import {apiError,checkOrigin,HttpError,jsonBody} from '@/lib/http';

const headers={'Cache-Control':'private, no-store'};
const subscriptionSchema=z.object({endpoint:z.url(),expirationTime:z.number().nullable().optional(),keys:z.object({p256dh:z.string().min(1),auth:z.string().min(1)}).strict(),mode:z.enum(['connect','sync']).optional()}).strict();
function device(value:string){return /iPhone|iPad/.test(value)?'iPhone / iPad':/Android/.test(value)?'Android':/Windows/.test(value)?'מחשב Windows':/Mac OS/.test(value)?'Mac':'מכשיר נוסף';}
export async function GET(request:Request){try{
 const session=await currentSession();if(!session)throw new HttpError(401,'יש להתחבר מחדש.');
 const params=new URL(request.url).searchParams,endpoint=params.get('endpoint'),details=params.get('details')==='1';
 const subscriptions=await db.pushSubscription.findMany({where:{userId:session.userId},select:{id:true,sessionId:true,endpoint:true,enabled:true,connectedAt:true},orderBy:{connectedAt:'desc'}});
 const sessions=await db.session.findMany({where:{userId:session.userId,id:{in:subscriptions.flatMap(s=>s.sessionId?[s.sessionId]:[])}},select:{id:true,expiresAt:true,userAgent:true}}),active=new Map(sessions.map(s=>[s.id,s]));
 const current=subscriptions.find(s=>s.endpoint===endpoint);
 const latest=current?await db.pushDelivery.findFirst({where:{subscriptionId:current.id},orderBy:{queuedAtUtc:'desc'},select:{deliveryResult:true,providerAcceptedAt:true,queuedAtUtc:true}}):null;
 const providerExpired=(result:string|null|undefined)=>result==='FAILED_410'||result==='FAILED_404';
 const state=!current?'not_connected':!current.enabled?(providerExpired(latest?.deliveryResult)?'expired':'paused'):current.sessionId!==session.id?'reconnect':'connected';
 const serverConfigured=Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY);
 const devices=details?await Promise.all(subscriptions.map(async s=>{const login=active.get(s.sessionId??''),last=await db.pushDelivery.findFirst({where:{subscriptionId:s.id},orderBy:{queuedAtUtc:'desc'},select:{deliveryResult:true,providerAcceptedAt:true,queuedAtUtc:true}});return {id:s.id,current:s.id===current?.id,enabled:s.enabled,device:device(login?.userAgent??''),status:!s.enabled?(providerExpired(last?.deliveryResult)?'provider_expired':'paused'):!login||login.expiresAt<=new Date()?'expired':'connected',connectedAt:s.connectedAt,lastDelivery:last};})):undefined;
 return NextResponse.json({deviceEnabled:state==='connected',deviceStatus:state,enabled:subscriptions.some(s=>s.enabled&&active.has(s.sessionId??'')&&active.get(s.sessionId??'')!.expiresAt>new Date()),publicKey:process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY??null,serverConfigured,accountEnabled:session.user.settings?.notificationsEnabled??true,sessionId:session.id,sessionExpiresAt:session.expiresAt,lastDelivery:latest,devices},{headers});
}catch(error){return apiError(error);}}

export async function POST(request:Request){try{
 checkOrigin(request);const session=await currentSession();if(!session)throw new HttpError(401,'יש להתחבר מחדש.');
 const subscription=subscriptionSchema.parse(await jsonBody(request)),url=new URL(subscription.endpoint);
 if(url.protocol!=='https:'||url.port||!(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(url.hostname)||url.hostname.endsWith('.notify.windows.com')||url.hostname.endsWith('.push.apple.com')))throw new HttpError(400,'כתובת שירות ההתראות אינה נתמכת.');
 const existing=await db.pushSubscription.findUnique({where:{endpoint:subscription.endpoint}});
 if(subscription.mode==='sync'){
  // Only restore a previously enabled device whose browser still holds its exact keys.
  // Paused, revoked and other-account connections can never be reactivated by background sync.
  if(!existing||existing.userId!==session.userId||!existing.enabled||existing.p256dh!==subscription.keys.p256dh||existing.auth!==subscription.keys.auth)throw new HttpError(409,'יש לחבר את המכשיר מחדש באופן ידני.');
  const result=await db.pushSubscription.updateMany({where:{id:existing.id,userId:session.userId,enabled:true,sessionId:existing.sessionId,p256dh:existing.p256dh,auth:existing.auth},data:{sessionId:session.id}});
  if(!result.count)throw new HttpError(409,'מצב החיבור השתנה. יש לבדוק שוב.');
 }else{
  const same=existing?.userId===session.userId&&existing.enabled&&existing.sessionId===session.id&&existing.p256dh===subscription.keys.p256dh&&existing.auth===subscription.keys.auth;
  await db.pushSubscription.upsert({where:{endpoint:subscription.endpoint},create:{sessionId:session.id,userId:session.userId,endpoint:subscription.endpoint,p256dh:subscription.keys.p256dh,auth:subscription.keys.auth},update:{...(!same?{connectedAt:new Date()}:{}),sessionId:session.id,userId:session.userId,p256dh:subscription.keys.p256dh,auth:subscription.keys.auth,enabled:true}});
 }
 return NextResponse.json({ok:true},{headers});
}catch(error){return apiError(error);}}

export async function DELETE(request:Request){try{
 checkOrigin(request);const session=await currentSession();if(!session)throw new HttpError(401,'יש להתחבר מחדש.');
 const data=z.union([z.object({endpoint:z.url()}).strict(),z.object({id:z.string().min(1)}).strict()]).parse(await jsonBody(request));
 const result=await db.pushSubscription.updateMany({where:{userId:session.userId,...('id'in data?{id:data.id}:{endpoint:data.endpoint})},data:{enabled:false}});
 if(!result.count)throw new HttpError(404,'חיבור המכשיר לא נמצא.');return NextResponse.json({ok:true},{headers});
}catch(error){return apiError(error);}}
