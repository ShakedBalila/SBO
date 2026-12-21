import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function worker({session={sessionId:'session-a',notificationsEnabled:true,expiresAt:new Date(Date.now()+86400000).toISOString()},offline=false,displayFailure=false}:{session?:unknown;offline?:boolean;displayFailure?:boolean}={}){
 const listeners:Record<string,(e:any)=>void>={},stored=new Map<string,Response>(),shown:any[]=[],receipts:any[]=[];
 const cache={match:async(key:string)=>stored.get(key)?.clone(),put:async(key:string,value:Response)=>{stored.set(key,value);},delete:async(key:string)=>stored.delete(key),addAll:async()=>{}};
 const fetch=async(url:string,options?:any)=>{if(url==='/api/session-check'){if(offline)throw Error('offline');return session===null?new Response('{}',{status:401}):Response.json(session);}if(url==='/api/push/receipt'){receipts.push(JSON.parse(options.body));return Response.json({ok:true});}return Response.json({});};
 vm.runInNewContext(readFileSync('public/sw.js','utf8'),{Response,AbortSignal,Date,Number,JSON,Error,fetch,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},self:{addEventListener:(name:string,fn:any)=>{listeners[name]=fn;},registration:{showNotification:async(title:string,options:any)=>{if(displayFailure)throw Error('denied');shown.push({title,...options});}},clients:{claim:async()=>{},matchAll:async()=>[]},skipWaiting:async()=>{}}});
 const run=async(name:string,event:any)=>{let pending:Promise<unknown>|undefined;listeners[name]({...event,waitUntil:(p:Promise<unknown>)=>{pending=p;}});await pending;};
 return {shown,receipts,bind:async(state:any)=>run('message',{data:{type:'SBO_PUSH_STATE',...state}}),clear:async()=>run('message',{data:{type:'SBO_PUSH_CLEAR'}}),push:async(extra:any={})=>run('push',{data:{json:()=>({sessionId:'session-a',subscriptionId:'sub-a',occurrenceKey:'key-a',title:'SBO',body:'תזכורת',url:'/tasks',...extra})}})};
}
test('push worker displays an authorized notification and records browser confirmation',async()=>{const w=worker();await w.push();assert.equal(w.shown.length,1);assert.equal(w.receipts[0].result,'DISPLAYED');});
test('push worker suppresses mismatched, signed-out and master-disabled sessions',async()=>{for(const session of [null,{sessionId:'other',notificationsEnabled:true},{sessionId:'session-a',notificationsEnabled:false}]){const w=worker({session});await w.push();assert.equal(w.shown.length,0);}});
test('offline fallback uses only a verified unexpired binding and contains generic text',async()=>{const w=worker({offline:true});await w.bind({sessionId:'session-a',notificationsEnabled:true,sessionExpiresAt:new Date(Date.now()+60000).toISOString()});await w.push({body:'Private text must not be used offline'});assert.equal(w.shown.length,1);assert.doesNotMatch(w.shown[0].body,/Private/);await w.clear();await w.push();assert.equal(w.shown.length,1);});
test('offline push never revives unknown, expired, invalid or switched-account bindings',async()=>{for(const state of [null,{sessionId:'other',notificationsEnabled:true,sessionExpiresAt:new Date(Date.now()+60000).toISOString()},{sessionId:'session-a',notificationsEnabled:true,sessionExpiresAt:'invalid'},{sessionId:'session-a',notificationsEnabled:true,sessionExpiresAt:new Date(Date.now()-1).toISOString()},{sessionId:'session-a',notificationsEnabled:false,sessionExpiresAt:new Date(Date.now()+60000).toISOString()}]){const w=worker({offline:true});if(state)await w.bind(state);await w.push();assert.equal(w.shown.length,0);}});
test('browser display failure is observable and a manual test can bypass only master pause',async()=>{const failure=worker({displayFailure:true});await failure.push();assert.equal(failure.receipts[0].result,'DISPLAY_FAILED');const paused=worker({session:{sessionId:'session-a',notificationsEnabled:false}});await paused.push({manualTest:true});assert.equal(paused.shown.length,1);});

test('calendar push shows just the event name after validating the device session',async()=>{
 const w=worker();
 await w.push({title:'בדיקת דם',body:''});
 assert.equal(w.shown[0].title,'בדיקת דם');
 assert.equal(w.shown[0].body,'');
});
