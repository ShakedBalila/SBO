import {NextResponse} from 'next/server';
import {z} from 'zod';
import webpush from 'web-push';
import {db} from '@/lib/db';
import {accountSession,accountLimit} from '@/lib/account-security';
import {apiError,checkOrigin,jsonBody,HttpError} from '@/lib/http';
import {pushAllowed} from '@/lib/push-access';
import {sendPush} from '@/lib/push-delivery';
import {randomUUID} from 'node:crypto';
export async function POST(request:Request){try{
 checkOrigin(request);const session=await accountSession();const {endpoint}=z.object({endpoint:z.string().url()}).strict().parse(await jsonBody(request));
 const sub=await db.pushSubscription.findFirst({where:{userId:session.userId,sessionId:session.id,endpoint,enabled:true}});if(!sub||!await pushAllowed(sub.id,true))throw new HttpError(400,'יש לחבר את המכשיר הנוכחי להתראות.');
 await accountLimit(`push-test:${session.userId}`,4);
 const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,privateKey=process.env.VAPID_PRIVATE_KEY;if(!publicKey||!privateKey)throw new HttpError(503,'שירות ההתראות לא מחובר.');
 webpush.setVapidDetails('mailto:sbo.notifications@gmail.com',publicKey,privateKey);
 const now=new Date(),sent=await sendPush(sub,`test:${randomUUID()}`,{title:'SBO · בדיקת התראות',body:'אם ראית את ההודעה, ההתראות פועלות במכשיר הזה.',url:'/notifications',tag:'sbo-test'},{scheduledAt:now,localDue:now.toISOString(),timeZone:'Asia/Jerusalem',source:'manual-test',leadMinutes:0},true);
 if(!sent){
  const current=await db.pushSubscription.findUnique({where:{id:sub.id},select:{enabled:true}});
  if(!current?.enabled)throw new HttpError(409,'ספק ההתראות ביטל את החיבור. לחץ על ״חיבור ושליחת התראת בדיקה״ כדי לחדש אותו.');
  throw new HttpError(502,'ספק ההתראות לא אישר את השליחה. בדוק את מצב החיבור ונסה שוב.');
 }
 return NextResponse.json({ok:true,message:'ספק ההתראות קיבל את הבקשה. בדוק שההודעה הופיעה במכשיר.'});
}catch(error){return apiError(error);}}
