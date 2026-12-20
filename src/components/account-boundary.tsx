'use client';
import {useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import Link from 'next/link';
import {pushCapabilities,syncPushConnection} from '@/lib/push-client';
export function AccountBoundary({userId,textScale,reducedMotion,notificationsEnabled}:{userId:string;textScale:number;reducedMotion:boolean;notificationsEnabled:boolean}){
 const pathname=usePathname();
 const [deviceIssue,setDeviceIssue]=useState('');
 useEffect(()=>{
  document.documentElement.style.setProperty('--user-text-scale',String(textScale/100));
  document.documentElement.dataset.reduceMotion=String(reducedMotion);
  document.documentElement.dataset.textScale=String(textScale);
  window.dispatchEvent(new Event('sbo-display-change'));
  const controller=new AbortController();
  async function checkDevice(){
   const caps=pushCapabilities();
   const isInstalledPhone=caps.ios&&caps.standalone&&notificationsEnabled;
   try{
    const info=await syncPushConnection(isInstalledPhone);
    if(controller.signal.aborted)return;
    if(!isInstalledPhone||info?.deviceEnabled){
     setDeviceIssue('');
    }else if(caps.permission==='denied'){
     setDeviceIssue('האייפון חוסם התראות מ־SBO');
    }else if(info?.deviceStatus==='paused'){
     setDeviceIssue('ההתראות באייפון הזה כבויות');
    }else if(caps.permission==='default'||info?.serverConfigured){
     setDeviceIssue('האייפון אינו מחובר לקבלת תזכורות');
    }
   }catch{
    // A network error does not establish that the device is disconnected.
   }
  }
  const deviceUpdated=()=>void checkDevice();
  window.addEventListener('sbo-push-device-updated',deviceUpdated);
  let checking=false,lastPushSync=0;
  const channel='BroadcastChannel'in window?new BroadcastChannel('sbo-account'):null;
  const returnToLogin=()=>{
   document.querySelector('.workspace')?.replaceChildren();
   location.replace('/login');
  };
  if(channel)channel.onmessage=returnToLogin;

  async function check(){
   if(checking||document.visibilityState==='hidden')return;
   checking=true;
   try{
    const response=await fetch('/api/session-check',{method:'POST',cache:'no-store',signal:controller.signal});
    if(response.status===401||response.ok&&(await response.json()).userId!==userId){
     returnToLogin();
    }else if(response.ok&&Date.now()-lastPushSync>5*60000){
     lastPushSync=Date.now();
     void checkDevice();
    }
   }catch{}finally{checking=false;}
  }
  const show=(event:PageTransitionEvent)=>{
   if(event.persisted){
    document.querySelector('.workspace')?.replaceChildren();
    location.reload();
   }
  };
  window.addEventListener('pageshow',show);
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',check);
  const timer=setInterval(check,30000);
  void check();
  return()=>{
   window.removeEventListener('sbo-push-device-updated',deviceUpdated);
   channel?.close();
   controller.abort();
   clearInterval(timer);
   window.removeEventListener('pageshow',show);
   window.removeEventListener('focus',check);
   document.removeEventListener('visibilitychange',check);
  };
 },[userId,textScale,reducedMotion,notificationsEnabled]);
 if(pathname!=='/tasks'||!notificationsEnabled||!deviceIssue)return null;
 return <p className="push-connection-notice" role="status"><span>{deviceIssue}</span><Link href="/notifications">בדיקת התראות</Link></p>;
}
