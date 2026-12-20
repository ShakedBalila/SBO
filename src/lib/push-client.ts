export type PushConnection={deviceEnabled:boolean;deviceStatus:'connected'|'reconnect'|'paused'|'expired'|'not_connected';serverConfigured:boolean;accountEnabled:boolean;publicKey:string|null;sessionId:string;sessionExpiresAt:string;lastDelivery:{deliveryResult:string|null;providerAcceptedAt:string|null;queuedAtUtc:string}|null;devices?:Array<{id:string;current:boolean;enabled:boolean;device:string;status:string;connectedAt:string;lastDelivery:PushConnection['lastDelivery']}>};
export function pushCapabilities(){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 const standalone=matchMedia('(display-mode: standalone)').matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone);
 return {ios,standalone,supported:'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window,permission:'Notification'in window?Notification.permission:'default'};
}
export async function pushRegistration(){
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('חיבור ההתראות לא נטען. רענן את האתר ונסה שוב.')),6000);})]);}finally{clearTimeout(timer);}
}
export async function connectionInfo(subscription:PushSubscription|null,details=false):Promise<PushConnection>{
 const params=new URLSearchParams();if(subscription)params.set('endpoint',subscription.endpoint);if(details)params.set('details','1');
 const response=await fetch('/api/push/subscriptions?'+params,{cache:'no-store',signal:AbortSignal.timeout(10000)}),body=await response.json();if(!response.ok)throw new Error(body.error??'לא ניתן לבדוק את מצב ההתראות.');return body;
}
export function subscriptionBody(sub:PushSubscription,mode:'connect'|'sync'='connect'){
 const json=sub.toJSON();return {endpoint:sub.endpoint,keys:json.keys,mode};
}
export async function bindPushState(registration:ServiceWorkerRegistration,info:PushConnection){
 const worker=registration.active;if(!worker)return;
 // Persistent local state is only a fallback during network failures; it contains no credentials.
 await new Promise<void>(resolve=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve();},1000);channel.port1.onmessage=()=>{clearTimeout(timer);channel.port1.close();resolve();};worker.postMessage(info.deviceEnabled?{type:'SBO_PUSH_STATE',sessionId:info.sessionId,notificationsEnabled:info.accountEnabled,sessionExpiresAt:info.sessionExpiresAt}:{type:'SBO_PUSH_CLEAR'},[channel.port2]);});
}
export async function syncPushConnection(checkAvailability=false){
 const capability=pushCapabilities();if(!capability.supported||capability.permission!=='granted'||capability.ios&&!capability.standalone)return;
 const registration=await pushRegistration(),sub=await registration.pushManager.getSubscription();if(!sub)return checkAvailability ? connectionInfo(null) : undefined;
 let info=await connectionInfo(sub);
 if(info.deviceStatus==='reconnect'){
  const response=await fetch('/api/push/subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(subscriptionBody(sub,'sync'))});
  if(!response.ok)return info;info=await connectionInfo(sub);
 }
 await bindPushState(registration,info);
 window.dispatchEvent(new Event('sbo-push-change'));
 return info;
}
