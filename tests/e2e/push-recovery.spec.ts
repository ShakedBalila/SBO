import {test,expect} from '@playwright/test';
import {Client} from 'pg';
import {mkdirSync} from 'node:fs';
import {registerInvited} from './invitation-fixture';
const headers={Origin:'http://localhost:3000'},password='Push recovery 2026!';
async function account(context:any){if(!['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname))throw Error('Local push tests only');const db=new Client({connectionString:process.env.DATABASE_URL});await db.connect();const email=`push-recovery-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;expect((await registerInvited(context.request,{headers,data:{email,password,name:'בדיקת התראות'}})).ok()).toBeTruthy();const id=(await db.query('SELECT id FROM "User" WHERE email=$1',[email])).rows[0].id;return {db,email,id,async cleanup(){await db.query('DELETE FROM "PushDelivery" WHERE "subscriptionId" IN (SELECT id FROM "PushSubscription" WHERE "userId"=$1)',[id]);await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);await db.query('DELETE FROM "User" WHERE id=$1',[id]);await db.end();}};}
const endpoint=(id:string)=>`https://fcm.googleapis.com/fcm/send/qa-${id}`;
const payload=(url:string)=>({endpoint:url,expirationTime:null,keys:{p256dh:'test-public-key',auth:'test-auth-key'}});

test('expired push binding recovers only for the same opted-in owner; disabled and revoked devices stay off',async({browser})=>{
 const first=await browser.newContext({baseURL:'http://localhost:3000'}),f=await account(first),second=await browser.newContext({baseURL:'http://localhost:3000'}),foreign=await browser.newContext({baseURL:'http://localhost:3000'});let other:any;
 try{
  const body=payload(endpoint(f.id));expect((await first.request.post('/api/push/subscriptions',{headers,data:body})).ok()).toBeTruthy();const original=(await f.db.query('SELECT * FROM "PushSubscription" WHERE "userId"=$1',[f.id])).rows[0];
  await f.db.query('UPDATE "Session" SET "expiresAt"=$2 WHERE id=$1',[original.sessionId,new Date(Date.now()-60000).toISOString()]);expect((await first.request.get('/api/push/subscriptions')).status()).toBe(401);
  expect((await second.request.post('/api/auth/login',{headers,data:{email:f.email,password}})).ok()).toBeTruthy();let info=await(await second.request.get('/api/push/subscriptions?endpoint='+encodeURIComponent(body.endpoint))).json();expect(info).toMatchObject({deviceEnabled:false,deviceStatus:'reconnect'});
  expect((await second.request.post('/api/push/subscriptions',{headers,data:{...body,keys:{...body.keys,auth:'wrong'},mode:'sync'}})).status()).toBe(409);
  expect((await second.request.post('/api/push/subscriptions',{headers,data:{...body,mode:'sync'}})).ok()).toBeTruthy();const recovered=(await f.db.query('SELECT * FROM "PushSubscription" WHERE id=$1',[original.id])).rows[0];expect(recovered.sessionId).not.toBe(original.sessionId);expect(recovered.connectedAt).toEqual(original.connectedAt);
  info=await(await second.request.get('/api/push/subscriptions?endpoint='+encodeURIComponent(body.endpoint)+'&details=1')).json();expect(info).toMatchObject({deviceEnabled:true,deviceStatus:'connected',enabled:true});expect(info.devices[0]).not.toHaveProperty('endpoint');expect(info.devices[0]).not.toHaveProperty('auth');
  other=await account(foreign);expect((await foreign.request.post('/api/push/subscriptions',{headers,data:{...body,mode:'sync'}})).status()).toBe(409);expect((await foreign.request.delete('/api/push/subscriptions',{headers,data:{id:original.id}})).status()).toBe(404);
  expect((await second.request.delete('/api/push/subscriptions',{headers,data:{id:original.id}})).ok()).toBeTruthy();expect((await second.request.post('/api/push/subscriptions',{headers,data:{...body,mode:'sync'}})).status()).toBe(409);
  expect((await second.request.post('/api/push/subscriptions',{headers,data:body})).ok()).toBeTruthy();await second.request.post('/api/auth/logout',{headers,data:{}});await second.request.post('/api/auth/login',{headers,data:{email:f.email,password}});expect((await second.request.post('/api/push/subscriptions',{headers,data:{...body,mode:'sync'}})).status()).toBe(409);expect((await f.db.query('SELECT enabled FROM "PushSubscription" WHERE id=$1',[original.id])).rows[0].enabled).toBe(false);
 }finally{await other?.cleanup();await f.cleanup();await first.close();await second.close();await foreign.close();}
});

test('visible use renews a valid session and cookie; GET, foreign origins and expired sessions cannot renew',async({browser})=>{
 const context=await browser.newContext({baseURL:'http://localhost:3000'}),f=await account(context);
 try{const session=(await(await context.request.get('/api/session-check')).json()).sessionId;await f.db.query('UPDATE "Session" SET "expiresAt"=$2 WHERE id=$1',[session,new Date(Date.now()+86400000).toISOString()]);const before=(await f.db.query('SELECT "expiresAt" FROM "Session" WHERE id=$1',[session])).rows[0].expiresAt;
  expect((await context.request.get('/api/session-check')).ok()).toBeTruthy();expect((await f.db.query('SELECT "expiresAt" FROM "Session" WHERE id=$1',[session])).rows[0].expiresAt).toEqual(before);
  expect((await context.request.post('/api/session-check',{headers:{Origin:'https://evil.example'}})).status()).toBe(403);expect((await context.request.post('/api/session-check',{headers})).ok()).toBeTruthy();const after=(await f.db.query('SELECT "expiresAt" FROM "Session" WHERE id=$1',[session])).rows[0].expiresAt;expect(after.valueOf()-Date.now()).toBeGreaterThan(6*86400000);const cookie=(await context.cookies()).find((c:any)=>c.name==='sbo_session');expect(cookie!.expires*1000).toBeGreaterThan(Date.now()+6*86400000);
  await f.db.query('UPDATE "Session" SET "expiresAt"=$2 WHERE id=$1',[session,new Date(Date.now()-1000).toISOString()]);expect((await context.request.post('/api/session-check',{headers})).status()).toBe(401);
 }finally{await f.cleanup();await context.close();}
});

test('device receipts are owned and cannot falsely update another account or overwrite a confirmed display',async({browser})=>{
 const context=await browser.newContext({baseURL:'http://localhost:3000'}),f=await account(context),foreign=await browser.newContext({baseURL:'http://localhost:3000'}),g=await account(foreign);
 try{await context.request.post('/api/push/subscriptions',{headers,data:payload(endpoint(f.id))});const sub=(await f.db.query('SELECT id FROM "PushSubscription" WHERE "userId"=$1',[f.id])).rows[0];await f.db.query('INSERT INTO "PushDelivery" (id,"subscriptionId","occurrenceKey","deliveryResult") VALUES ($1,$2,\'receipt-test\',\'QUEUED\')',['delivery-'+f.id,sub.id]);const data={subscriptionId:sub.id,occurrenceKey:'receipt-test',result:'DISPLAYED'};
  expect((await foreign.request.post('/api/push/receipt',{headers,data})).status()).toBe(404);expect((await context.request.post('/api/push/receipt',{headers,data})).ok()).toBeTruthy();expect((await f.db.query('SELECT "deliveryResult" FROM "PushDelivery" WHERE id=$1',['delivery-'+f.id])).rows[0].deliveryResult).toBe('DISPLAYED');await context.request.post('/api/push/receipt',{headers,data:{...data,result:'DISPLAY_FAILED'}});expect((await f.db.query('SELECT "deliveryResult" FROM "PushDelivery" WHERE id=$1',['delivery-'+f.id])).rows[0].deliveryResult).toBe('DISPLAYED');
 }finally{await f.cleanup();await g.cleanup();await context.close();await foreign.close();}
});

async function mockDevice(context:any,url:string,ios=false,standalone=false,connectedInitially=true){await context.addInitScript(({url,ios,standalone,connectedInitially}:{url:string;ios:boolean;standalone:boolean;connectedInitially:boolean})=>{
 class FakeNotification{static permission=connectedInitially?'granted':'default';static async requestPermission(){if(FakeNotification.permission==='default'){FakeNotification.permission='granted';tapped=false;}return FakeNotification.permission;}}Object.defineProperty(window,'Notification',{configurable:true,value:FakeNotification});Object.defineProperty(window,'PushManager',{configurable:true,value:function(){}});
 if(ios)Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)'});
 Object.defineProperty(navigator,'standalone',{configurable:true,value:standalone});
 let connected=connectedInitially;
 let tapped=false;
 document.addEventListener('click',()=>{tapped=true;setTimeout(()=>{tapped=false;},0);},true);
 let currentEndpoint=url;
 const subscription={get endpoint(){return currentEndpoint;},options:{},toJSON:()=>({endpoint:currentEndpoint,expirationTime:null,keys:{p256dh:'test-public-key',auth:'test-auth-key'}}),unsubscribe:async()=>{connected=false;return true;}};const registration={active:{postMessage:(_data:any,ports:any[])=>ports?.[0]?.postMessage({ok:true})},pushManager:{getSubscription:async()=>connected?subscription:null,subscribe:async()=>{if(!connected){
  if(FakeNotification.permission==='default'&&!tapped)throw new DOMException('Requires a tap','NotAllowedError');
  FakeNotification.permission='granted';
  currentEndpoint=url+'-renewed';
 }connected=true;return subscription;}}};Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{ready:Promise.resolve(registration),getRegistration:async()=>registration,register:async()=>({...registration,update:async()=>{}})}});
 },{url,ios,standalone,connectedInitially});}

test('notification screen auto-recovers a granted device, explains blockers and stays contained on mobile',async({browser})=>{
 test.setTimeout(120000);mkdirSync('.tools/push-recovery',{recursive:true});const context=await browser.newContext({baseURL:'http://localhost:3000'}),f=await account(context);
 try{
  const url=endpoint(f.id),oldSession='old-'+f.id;await f.db.query('INSERT INTO "Session" (id,"userId","tokenHash","expiresAt") VALUES ($1,$2,$3,now()-interval \'1 day\')',[oldSession,f.id,oldSession]);await f.db.query('INSERT INTO "PushSubscription" (id,"userId","sessionId",endpoint,p256dh,auth,"updatedAt") VALUES ($1,$2,$3,$4,\'test-public-key\',\'test-auth-key\',now())',['sub-'+f.id,f.id,oldSession,url]);
  await mockDevice(context,url);await context.route('**/api/push/subscriptions?*',async route=>{const response=await route.fetch(),body=await response.json();if(response.ok())body.serverConfigured=true;await route.fulfill({response,json:body});});
  const page=await context.newPage();await page.goto('/notifications');await expect(page.getByText('המכשיר מחובר לקבלת התראות',{exact:true})).toBeVisible();expect((await f.db.query('SELECT "sessionId" FROM "PushSubscription" WHERE id=$1',['sub-'+f.id])).rows[0].sessionId).not.toBe(oldSession);
  await context.route('**/api/push/test',route=>route.fulfill({json:{ok:true,message:'ספק ההתראות קיבל את הבקשה. בדוק שההודעה הופיעה במכשיר.'}}));await page.getByRole('button',{name:'שליחת התראת בדיקה למכשיר הזה',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'ספק ההתראות קיבל'})).toBeVisible();
  for(const width of [320,390,597,1440]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:`.tools/push-recovery/notifications-${width}.png`,fullPage:true});}
  await page.getByRole('button',{name:'כיבוי Push במכשיר',exact:true}).click();await expect(page.getByRole('button',{name:'חיבור המכשיר להתראות',exact:true})).toBeVisible();await page.reload();expect((await f.db.query('SELECT enabled FROM "PushSubscription" WHERE id=$1',['sub-'+f.id])).rows[0].enabled).toBe(false);
  await expect(page.getByRole('button',{name:'בדיקת חיבור מחדש',exact:true})).toBeEnabled();await page.evaluate(()=>{(Notification as unknown as {permission:string}).permission='denied';});await page.getByRole('button',{name:'בדיקת חיבור מחדש',exact:true}).click();await expect(page.getByText('ההתראות חסומות בהגדרות המכשיר',{exact:true})).toBeVisible();
 }finally{await f.cleanup();await context.close();}
});

test('iPhone browser gives Home Screen instructions instead of pretending push is connected',async({browser})=>{
 const context=await browser.newContext({baseURL:'http://localhost:3000',viewport:{width:390,height:844}}),f=await account(context);try{await mockDevice(context,endpoint(f.id),true);const page=await context.newPage();await page.goto('/notifications');await expect(page.getByText('יש לפתוח את SBO ממסך הבית',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'חיבור המכשיר להתראות',exact:true})).toBeDisabled();await expect(page.getByText('לחץ על שיתוף ואז ״הוספה למסך הבית״.')).toBeVisible();}finally{await f.cleanup();await context.close();}
});

test('installed iPhone warns about an expired push endpoint and renews it only after tapping connect',async({browser})=>{
 const context=await browser.newContext({baseURL:'http://localhost:3000',viewport:{width:390,height:844}});
 const f=await account(context);
 const url=endpoint(f.id);
 try{
  expect((await context.request.post('/api/push/subscriptions',{headers,data:payload(url)})).ok()).toBeTruthy();
  const sub=(await f.db.query('UPDATE "PushSubscription" SET enabled=false WHERE endpoint=$1 RETURNING id',[url])).rows[0];
  await f.db.query('INSERT INTO "PushDelivery" (id,"subscriptionId","occurrenceKey","deliveryResult") VALUES ($1,$2,$3,$4)',['expired-'+f.id,sub.id,'expired-test','FAILED_410']);
  await mockDevice(context,url,true,true);
  await context.route('**/api/push/subscriptions?*',async route=>{
   const response=await route.fetch();
   const body=await response.json();
   if(response.ok())Object.assign(body,{serverConfigured:true,publicKey:'AA'});
   await route.fulfill({response,json:body});
  });
  const page=await context.newPage();
  await page.goto('/tasks');
  await expect(page.getByText('האייפון אינו מחובר לקבלת תזכורות')).toBeVisible();
  await page.getByRole('link',{name:'בדיקת התראות',exact:true}).click();
  await expect(page.getByText('חיבור ההתראות הישן פג. יש לחבר את המכשיר מחדש.')).toBeVisible();
  await context.route('**/api/push/test',async route=>{
   expect(route.request().postDataJSON()).toEqual({endpoint:url+'-renewed'});
   await route.fulfill({json:{ok:true,message:'ספק ההתראות קיבל את הבקשה.'}});
  });
  await page.getByRole('button',{name:'חיבור ושליחת התראת בדיקה',exact:true}).click();
  await expect(page.getByText('ספק ההתראות קיבל את הבקשה.',{exact:true})).toBeVisible();
  await expect(page.getByText('המכשיר מחובר לקבלת התראות',{exact:true})).toBeVisible();
  const devices=(await f.db.query('SELECT endpoint,enabled FROM "PushSubscription" WHERE "userId"=$1 ORDER BY endpoint',[f.id])).rows;
  expect(devices).toEqual([{endpoint:url,enabled:false},{endpoint:url+'-renewed',enabled:true}]);
  await page.goto('/tasks');
  await expect(page.getByText('האייפון אינו מחובר לקבלת תזכורות')).toHaveCount(0);
 }finally{await f.cleanup();await context.close();}
});

test('first iPhone setup starts Push permission in the same tap before sending a test',async({browser})=>{
 const context=await browser.newContext({baseURL:'http://localhost:3000',viewport:{width:390,height:844}});
 const f=await account(context);
 const url=endpoint(f.id);
 try{
  await mockDevice(context,url,true,true,false);
  await context.route('**/api/push/subscriptions?*',async route=>{
   const response=await route.fetch();
   const body=await response.json();
   if(response.ok())Object.assign(body,{serverConfigured:true,publicKey:'AA'});
   await route.fulfill({response,json:body});
  });
  await context.route('**/api/push/test',async route=>{
   expect(route.request().postDataJSON()).toEqual({endpoint:url+'-renewed'});
   expect((await f.db.query('SELECT enabled FROM "PushSubscription" WHERE "userId"=$1 AND endpoint=$2',[f.id,url+'-renewed'])).rows).toEqual([{enabled:true}]);
   await route.fulfill({json:{ok:true,message:'הבדיקה נשלחה'}});
  });
  const page=await context.newPage();
  await page.goto('/notifications');
  await page.getByRole('button',{name:'חיבור ושליחת התראת בדיקה',exact:true}).click();
  await expect(page.getByText('הבדיקה נשלחה',{exact:true})).toBeVisible();
  await expect(page.getByText('המכשיר מחובר לקבלת התראות',{exact:true})).toBeVisible();
 }finally{await f.cleanup();await context.close();}
});
