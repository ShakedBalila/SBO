import {currentSession,renewCurrentSession} from '@/lib/auth';
import {apiError,checkOrigin} from '@/lib/http';
const headers={'Cache-Control':'private, no-store'};
function info(session:NonNullable<Awaited<ReturnType<typeof currentSession>>>,expiresAt=session.expiresAt){return {userId:session.userId,sessionId:session.id,notificationsEnabled:session.user.settings?.notificationsEnabled??true,expiresAt};}
export async function GET(){const session=await currentSession();return Response.json(session?info(session):{error:'יש להתחבר מחדש.'},{status:session?200:401,headers});}
export async function POST(request:Request){try{checkOrigin(request);const session=await currentSession();if(!session)return Response.json({error:'יש להתחבר מחדש.'},{status:401,headers});const expiresAt=await renewCurrentSession();return Response.json(expiresAt?info(session,expiresAt):{error:'יש להתחבר מחדש.'},{status:expiresAt?200:401,headers});}catch(error){return apiError(error);}}
