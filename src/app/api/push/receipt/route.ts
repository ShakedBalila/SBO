import {z} from 'zod';
import {db} from '@/lib/db';
import {accountSession} from '@/lib/account-security';
import {apiError,checkOrigin,HttpError,jsonBody} from '@/lib/http';
export async function POST(request:Request){try{
 checkOrigin(request);const session=await accountSession();
 const input=z.object({subscriptionId:z.string().min(1),occurrenceKey:z.string().max(250),result:z.enum(['DISPLAYED','DISPLAY_FAILED','ACCOUNT_PAUSED'])}).strict().parse(await jsonBody(request));
 const sub=await db.pushSubscription.findFirst({where:{id:input.subscriptionId,userId:session.userId,sessionId:session.id}});if(!sub)throw new HttpError(404,'חיבור ההתראות לא נמצא.');
 const changed=await db.pushDelivery.updateMany({where:{subscriptionId:sub.id,occurrenceKey:input.occurrenceKey,deliveryResult:{in:['QUEUED','PROVIDER_ACCEPTED','DISPLAY_FAILED']}},data:{deliveryResult:input.result}});
 return Response.json({ok:true,recorded:changed.count>0},{headers:{'Cache-Control':'private, no-store'}});
}catch(error){return apiError(error);}}
