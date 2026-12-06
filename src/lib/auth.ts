import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { redirect } from "next/navigation";
import { cache } from "react";
export const SESSION_COOKIE = "sbo_session";
export const SESSION_LIFETIME_MS=7*86400000;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export const currentSession = cache(async function currentSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: digest(token) }, include: { user: { include: { settings: true } } } });
  if(!session||session.expiresAt<=new Date()||session.user.status!=='active')return null;
  if(Date.now()-session.lastSeenAt.valueOf()>5*60_000)void db.session.update({where:{id:session.id},data:{lastSeenAt:new Date()}}).catch(()=>{});
  return session;
});
export const currentUser = cache(async function currentUser() { return (await currentSession())?.user??null; });
export async function createSession(userId: string, userAgent="") {
  const user=await db.user.findUnique({where:{id:userId},select:{status:true}});
  if(!user||user.status!=='active')throw new Error('Inactive account');
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
  await db.session.create({ data: { userId, tokenHash: digest(token), expiresAt, userAgent:userAgent.slice(0,500) } });
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV==='production'||process.env.COOKIE_SECURE === "true", path: "/", expires: expiresAt });
}
// Refresh only from a visible, same-origin client POST; background pushes never extend login.
export async function renewCurrentSession(){
 const session=await currentSession();if(!session)return null;
 if(session.expiresAt.valueOf()-Date.now()>3*86400000)return session.expiresAt;
 const jar=await cookies(),token=jar.get(SESSION_COOKIE)?.value;if(!token)return null;
 const expiresAt=new Date(Date.now()+SESSION_LIFETIME_MS);
 const renewed=await db.session.updateMany({where:{id:session.id,userId:session.userId,tokenHash:digest(token),expiresAt:{gt:new Date()},user:{status:'active'}},data:{expiresAt,lastSeenAt:new Date()}});
 if(!renewed.count)return null;
 jar.set(SESSION_COOKIE,token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production'||process.env.COOKIE_SECURE==='true',path:'/',expires:expiresAt});
 return expiresAt;
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect('/login');
  return user;
}
export async function deleteSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const session=await db.session.findUnique({where:{tokenHash:digest(token)},select:{id:true,userId:true}});
    if(session)await db.$transaction([db.pushSubscription.updateMany({where:{userId:session.userId,OR:[{sessionId:session.id},{sessionId:null}]},data:{enabled:false}}),db.session.deleteMany({where:{id:session.id}})]);
  }
  jar.delete(SESSION_COOKIE);
}
