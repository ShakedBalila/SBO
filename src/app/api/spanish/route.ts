import {db} from '@/lib/db';
import {accountSession} from '@/lib/account-security';
import {apiError,checkOrigin,jsonBody} from '@/lib/http';
import {initialStudy,preferencesSchema,studyAction,type Progress,type Study} from '@/lib/spanish/study';

function view(row:{preferences:unknown;saved:string[];progress:unknown}|null):Study{
  if(!row)return initialStudy;
  return {preferences:preferencesSchema.parse(row.preferences),saved:row.saved,progress:row.progress as Progress};
}

export async function GET(){
  try{
    const {userId}=await accountSession();
    return Response.json(view(await db.spanishStudy.findUnique({where:{userId}})),{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){return apiError(error);}
}

export async function POST(request:Request){
  try{
    checkOrigin(request);
    const {userId}=await accountSession();
    const input=studyAction.parse(await jsonBody(request));
    const state=await db.$transaction(async tx=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
      const state=view(await tx.spanishStudy.findUnique({where:{userId}}));
      const updated:Study={...state};
      if(input.action==='preferences')updated.preferences={...state.preferences,...input.change};
      if(input.action==='save'){
        const ids=new Set(state.saved);
        if(input.saved)ids.add(input.id);else ids.delete(input.id);
        updated.saved=[...ids];
      }
      if(input.action==='answer'){
        const previous=state.progress[input.id]??{attempts:0,correct:0,difficult:false};
        updated.progress={...state.progress,[input.id]:{
          attempts:previous.attempts+1,
          correct:previous.correct+Number(input.correct),
          difficult:!input.correct,
        }};
      }
      const {preferences,saved,progress}=updated;
      const data={preferences,saved,progress};
      return view(await tx.spanishStudy.upsert({where:{userId},create:{userId,...data},update:data}));
    });
    return Response.json(state,{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){return apiError(error);}
}
