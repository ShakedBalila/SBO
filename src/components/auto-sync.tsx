"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export function AutoSync(){
  const router=useRouter();
  const [pending,startTransition]=useTransition();
  useEffect(()=>{
    if (pending) return;
    let lastRefresh=Date.now();
    const refresh=()=>{
      const focused=document.activeElement as HTMLElement|null;
      if(document.visibilityState!=="visible"||document.querySelector("dialog[open],.nav-pending,.workspace-skeleton")||focused?.matches("input,textarea,select")||Date.now()-lastRefresh<2500)return;
      lastRefresh=Date.now();
      startTransition(()=>router.refresh());
    };
    const interval=window.setInterval(refresh,30000);
    const visible=()=>{if(document.visibilityState==="visible")refresh();};
    window.addEventListener("focus",refresh);
    window.addEventListener("online",refresh);
    document.addEventListener("visibilitychange",visible);
    return()=>{window.clearInterval(interval);window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",visible);};
  },[router,pending]);
  return null;
}
