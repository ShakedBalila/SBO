import webpush from 'web-push';
import {db} from './db';
import {pushAllowed} from './push-access';
export type PushTarget={id:string;sessionId:string|null;endpoint:string;p256dh:string;auth:string};
export type PushDiagnostic={scheduledAt:Date;localDue:string;timeZone:string;source:string;leadMinutes:number};
type Send=(subscription:webpush.PushSubscription,payload:string,options:webpush.RequestOptions)=>Promise<unknown>;
export async function sendPush(sub:PushTarget,key:string,payload:object,diagnostic:PushDiagnostic,manualTest=false,send:Send=(...args)=>webpush.sendNotification(...args),retryWindowMs=120000,checkOccurrence?:()=>Promise<boolean>){
 if(!await pushAllowed(sub.id,manualTest,diagnostic.scheduledAt))return false;
 try{await db.pushDelivery.create({data:{subscriptionId:sub.id,occurrenceKey:key,scheduledAtUtc:diagnostic.scheduledAt,computedLocalDueAt:diagnostic.localDue,deviceTimezone:diagnostic.timeZone,sourceTrigger:diagnostic.source,leadMinutes:diagnostic.leadMinutes,deliveryResult:'QUEUED'}});}
 catch(error){
  if((error as {code?:string}).code!=='P2002')throw error;
  const previous=await db.pushDelivery.findUnique({where:{subscriptionId_occurrenceKey:{subscriptionId:sub.id,occurrenceKey:key}}});
  const retryable=['FAILED','FAILED_429','FAILED_500','FAILED_502','FAILED_503','FAILED_504'];
  if(!previous||!retryable.includes(previous.deliveryResult??'')||Date.now()-previous.queuedAtUtc.valueOf()<30000||Date.now()-diagnostic.scheduledAt.valueOf()>retryWindowMs)return false;
  const claimed=await db.pushDelivery.updateMany({where:{id:previous.id,deliveryResult:previous.deliveryResult,queuedAtUtc:previous.queuedAtUtc},data:{deliveryResult:'QUEUED',queuedAtUtc:new Date()}});if(!claimed.count)return false;
 }
 if(!await pushAllowed(sub.id,manualTest,diagnostic.scheduledAt)||(checkOccurrence&&!await checkOccurrence())){await db.pushDelivery.updateMany({where:{subscriptionId:sub.id,occurrenceKey:key},data:{deliveryResult:'CANCELLED'}});return false;}
 try{
  await send({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},JSON.stringify({...payload,sessionId:sub.sessionId,subscriptionId:sub.id,occurrenceKey:key,manualTest}),{TTL:300,timeout:10000,urgency:'high'});
  const acceptedAt=new Date();await db.pushDelivery.updateMany({where:{subscriptionId:sub.id,occurrenceKey:key},data:{sentAt:acceptedAt,providerAcceptedAt:acceptedAt}});
  // A fast device receipt may arrive before this provider response. Never overwrite it.
  await db.pushDelivery.updateMany({where:{subscriptionId:sub.id,occurrenceKey:key,deliveryResult:'QUEUED'},data:{deliveryResult:'PROVIDER_ACCEPTED'}});return true;
 }catch(error){const status=(error as {statusCode?:number}).statusCode;await db.pushDelivery.updateMany({where:{subscriptionId:sub.id,occurrenceKey:key,deliveryResult:'QUEUED'},data:{deliveryResult:status?`FAILED_${status}`:'FAILED'}});if(status===404||status===410)await db.pushSubscription.updateMany({where:{id:sub.id,sessionId:sub.sessionId},data:{enabled:false}});return false;}
}
