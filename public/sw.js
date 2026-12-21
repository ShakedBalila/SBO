const STATIC_CACHE='sbo-static-v4',STATE_CACHE='sbo-push-state-v1',STATE_URL='/__sbo_push_state';
async function readPushState(){const response=await(await caches.open(STATE_CACHE)).match(STATE_URL);return response?response.json():null;}
async function writePushState(data){const cache=await caches.open(STATE_CACHE);if(!data)return cache.delete(STATE_URL);return cache.put(STATE_URL,new Response(JSON.stringify({sessionId:data.sessionId,notificationsEnabled:data.notificationsEnabled,sessionExpiresAt:data.sessionExpiresAt}),{headers:{'Content-Type':'application/json'}}));}
self.addEventListener('install',event=>event.waitUntil(caches.open(STATIC_CACHE).then(cache=>cache.addAll(['/offline','/sbo-icon-192.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('sbo-static-')&&key!==STATIC_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match('/offline')));});
self.addEventListener('message',event=>{if(event.data?.type==='SBO_PUSH_STATE'||event.data?.type==='SBO_PUSH_CLEAR')event.waitUntil(writePushState(event.data.type==='SBO_PUSH_CLEAR'?null:event.data).finally(()=>event.ports?.[0]?.postMessage({ok:true})));});
async function receipt(data,result){if(!data.subscriptionId||!data.occurrenceKey)return;try{await fetch('/api/push/receipt',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscriptionId:data.subscriptionId,occurrenceKey:data.occurrenceKey,result})});}catch{}}
self.addEventListener('push',event=>{event.waitUntil((async()=>{
 let data;try{data=event.data.json();}catch{return;}if(!data?.sessionId)return;
 let offline=false;
 try{
  const response=await fetch('/api/session-check',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(4000)});
  if(response.status===401){await writePushState(null);return;}
  if(!response.ok)throw new Error('Session service unavailable');
  const current=await response.json();if(current.sessionId!==data.sessionId)return;
  await writePushState({...current,sessionExpiresAt:current.expiresAt}).catch(()=>{});
  if(!current.notificationsEnabled&&!data.manualTest){await receipt(data,'ACCOUNT_PAUSED');return;}
 }catch{
  // A temporary network failure must not silently discard a valid, opted-in push.
  // Only this device's last verified, unexpired account binding can use the generic fallback.
  const state=await readPushState().catch(()=>null);
  if(!state||state.sessionId!==data.sessionId||!Number.isFinite(Date.parse(state.sessionExpiresAt))||Date.parse(state.sessionExpiresAt)<=Date.now()||(!state.notificationsEnabled&&!data.manualTest))return;
  offline=true;
 }
 try{
  await self.registration.showNotification(offline?'SBO':data.title||'SBO',{body:offline?'יש עדכון מ־SBO. פתח את האתר לצפייה.':data.body??'',icon:'/sbo-icon-192.png',badge:'/sbo-icon-192.png',tag:data.tag||data.title,data:{url:typeof data.url==='string'&&data.url.startsWith('/')&&!data.url.startsWith('//')?data.url:'/'}});
  if(!offline&&!data.manualTest){
   const clients=await self.clients.matchAll({type:'window'}).catch(()=>[]);
   const active=clients.find(client=>client.visibilityState==='visible'&&client.focused);
   active?.postMessage({type:'SBO_REMINDER_DISPLAYED',title:data.title});
  }
  await receipt(data,'DISPLAYED');
 }catch{await receipt(data,'DISPLAY_FAILED');}
})());});
self.addEventListener('notificationclick',event=>{event.notification.close();const url=event.notification.data?.url||'/tasks';event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{const existing=clients.find(client=>'focus'in client);return existing?existing.focus().then(()=>existing.navigate(url)):self.clients.openWindow(url);}));});
