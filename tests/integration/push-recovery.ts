import 'dotenv/config';
import assert from 'node:assert/strict';
import {db} from '../../src/lib/db';
import {sendPush,type PushTarget} from '../../src/lib/push-delivery';
async function main(){
 if(!['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname))throw Error('Local test only');
 const stamp=Date.now(),user=await db.user.create({data:{email:`push-send-${stamp}@example.test`,name:'Local delivery test',passwordHash:'test',settings:{create:{notificationsEnabled:true}}}});
 try{
  const session=await db.session.create({data:{userId:user.id,tokenHash:'test-'+stamp,expiresAt:new Date(stamp+86400000)}});
  const sub=await db.pushSubscription.create({data:{userId:user.id,sessionId:session.id,endpoint:'https://example.invalid/test-'+stamp,p256dh:'test',auth:'test',connectedAt:new Date(stamp-600000)}});
  const diagnostic={scheduledAt:new Date(stamp-10000),localDue:'test',timeZone:'Asia/Jerusalem',source:'test',leadMinutes:0};
  let attempts=0;const temporaryFailure=async()=>{attempts++;throw Object.assign(new Error('transient'),{statusCode:429});};
  assert.equal(await sendPush(sub,'retry',{},diagnostic,false,temporaryFailure),false);assert.equal(attempts,1);assert.equal(await sendPush(sub,'retry',{},diagnostic,false,temporaryFailure),false);assert.equal(attempts,1);
  await db.pushDelivery.updateMany({where:{subscriptionId:sub.id,occurrenceKey:'retry'},data:{queuedAtUtc:new Date(Date.now()-31000)}});
  const accept=async(_sub:unknown,payload:string,options:{TTL?:number})=>{attempts++;const data=JSON.parse(payload);assert.equal(data.subscriptionId,sub.id);assert.equal(data.sessionId,session.id);assert.equal(options.TTL,300);return {};};
  const race=await Promise.all([sendPush(sub,'retry',{},diagnostic,false,accept),sendPush(sub,'retry',{},diagnostic,false,accept)]);assert.equal(race.filter(Boolean).length,1);assert.equal(attempts,2);assert.equal(await sendPush(sub,'retry',{},diagnostic,false,accept),false);
  const fastReceipt=async()=>{await db.pushDelivery.updateMany({where:{subscriptionId:sub.id,occurrenceKey:'receipt-race'},data:{deliveryResult:'DISPLAYED'}});return {};};assert.equal(await sendPush(sub,'receipt-race',{},diagnostic,false,fastReceipt),true);const shown=await db.pushDelivery.findUniqueOrThrow({where:{subscriptionId_occurrenceKey:{subscriptionId:sub.id,occurrenceKey:'receipt-race'}}});assert.equal(shown.deliveryResult,'DISPLAYED');assert.ok(shown.providerAcceptedAt);
  await db.userSettings.update({where:{userId:user.id},data:{notificationsEnabled:false}});assert.equal(await sendPush(sub,'master-off',{},diagnostic,false,accept),false);assert.equal(await sendPush(sub,'manual',{},diagnostic,true,accept),true);
  await db.session.delete({where:{id:session.id}});assert.equal(await sendPush(sub,'revoked',{},diagnostic,true,accept),false);
  console.log('Push transport: retry, duplicate prevention, receipt race, master pause and session revocation passed');
 }finally{const subs=await db.pushSubscription.findMany({where:{userId:user.id},select:{id:true}});await db.pushDelivery.deleteMany({where:{subscriptionId:{in:subs.map(s=>s.id)}}});await db.user.delete({where:{id:user.id}});await db.$disconnect();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
