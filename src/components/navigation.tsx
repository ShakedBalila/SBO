"use client";
import {TransitionLink as Link} from "@/components/transition-link";
import { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Clapperboard, CalendarDays, CarFront, Utensils, BriefcaseBusiness, LogOut, ArrowUpRight, Dumbbell, Menu, Settings, Database, Bell, CircleHelp, X, Languages } from "lucide-react";
import { useRef, useState, type ComponentProps } from "react";
import { WaterBottleIcon } from "@/components/water-bottle-icon";
import {orderedModules} from '@/lib/module-preferences';
import {leaveAccount} from './account-client';
function NavigationFeedback() {
  const {pending}=useLinkStatus();
  return pending ? <i className="nav-pending" aria-hidden="true"/> : null;
}
function NavigationLink({href,children,...props}:ComponentProps<'a'> & {href:string}) {
  const from = usePathname();
  // A document navigation applies the microphone permission for the destination.
  if(href==='/spanish'||from==='/spanish')return <a href={href} {...props}>{children}</a>;
  return <Link href={href} {...props}>{children}</Link>;
}
const links = [
  { href: "/tasks", label: "משימות ואירועים", mobileLabel:"משימות", Icon: CalendarDays },
  { href: "/water", label: "צריכת מים יומית", mobileLabel:"מים", Icon: WaterBottleIcon },
  { href: "/nutrition", label: "תזונה", mobileLabel:"תזונה", Icon: Utensils },
  { href: "/car", label: "רכב ודלק", mobileLabel:"רכב", Icon: CarFront },
  { href: "/workouts", label: "אימונים", mobileLabel:"אימונים", Icon: Dumbbell },
  { href: "/work", label: "עבודה", mobileLabel:"עבודה", Icon: BriefcaseBusiness }
];
const activityLinks=[
  {href:'/movies',label:'גלגל הסרטים',Icon:Clapperboard},
  {href:'/spanish',label:'ספרדית מהרחוב',Icon:Languages}
];
const accountLinks=[
  {href:'/settings',label:'הגדרות',Icon:Settings},
  {href:'/notifications',label:'ניהול התראות',Icon:Bell},
  {href:'/data',label:'ייצוא וגיבוי',Icon:Database},
  {href:'/help',label:'עזרה',Icon:CircleHelp}
];
export function Navigation({ name,enabled,order }: { name: string;enabled:string[];order:string[] }) {
  const pathname = usePathname();
  const router = useRouter();
  function warm(href:string){if(href!==pathname&&href!=="/spanish"&&pathname!=="/spanish")router.prefetch(href);}
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const drawer=useRef<HTMLDialogElement>(null);
  const ordered=orderedModules(order).map(id=>links.find(l=>l.href===`/${id}`)!).filter(Boolean);
  const visible=ordered.filter(link=>enabled.includes(link.href.slice(1)));
  const mainLinks=visible.filter(link=>['/tasks','/car','/water'].includes(link.href));
  const moreActivities=[...visible.filter(link=>!mainLinks.includes(link)),...activityLinks];
  const shortcuts = [...mainLinks, {href:"/movies", mobileLabel:"סרטים", Icon:Clapperboard}, {href:"/spanish", mobileLabel:"ספרדית", Icon:Languages}];
  const active=(href:string)=>href==='/'?pathname==='/':pathname===href||pathname.startsWith(`${href}/`);
  async function logout() {
    setBusy(true); setError("");
    try {
      await leaveAccount();
    } catch { setError("לא ניתן להתנתק. נסה שוב."); } finally { setBusy(false); }
  }
  return <>
    <aside className="sidebar">
      <NavigationLink href="/tasks" className="brand"><span className="brand-mark">s</span>SBO<span className="brand-dot">.</span></NavigationLink>
      <p className="nav-caption">סביבת העבודה שלך</p>
      <nav aria-label="ניווט ראשי">{mainLinks.map(({ href, label, Icon }) => <NavigationLink href={href} key={href} onMouseEnter={()=>warm(href)} onFocus={()=>warm(href)} className={`nav-link ${active(href) ? "active" : ""}`} aria-current={active(href) ? "page" : undefined}><Icon size={20}/><span>{label}</span>{active(href) && <span className="nav-dot"/>}</NavigationLink>)}</nav>
      <nav className="secondary-nav" aria-label="כלים והגדרות"><button className="nav-link" onClick={()=>drawer.current?.showModal()} aria-label="עוד מודולים והגדרות"><Menu size={20}/><span>עוד</span></button>{activityLinks.map(({href,label,Icon})=><NavigationLink href={href} key={href} className={`nav-link ${active(href)?'active':''}`} aria-current={active(href)?'page':undefined}><Icon size={18}/><span>{label}</span></NavigationLink>)}</nav>
      <div className="sidebar-bottom"><div className="local-note"><span className="online-dot"/>SBO מחובר<ArrowUpRight size={15}/></div><div className="profile"><div className="avatar">{name.slice(0, 1).toUpperCase()}</div><div><strong>{name}</strong><small>חשבון אישי</small></div><button className="icon-button" aria-label="התנתקות" disabled={busy} onClick={logout}><LogOut size={18}/></button></div>{error && <p role="alert" className="error-text">{error}</p>}</div>
    </aside>
    <header className="mobile-header"><button className="icon-button" aria-label="פתיחת תפריט" onClick={()=>drawer.current?.showModal()}><Menu size={22}/></button><NavigationLink href="/tasks" className="brand"><span className="brand-mark">s</span>SBO</NavigationLink>{error && <p role="alert">{error}</p>}</header>
    <nav className="bottom-nav" dir="rtl" aria-label="ניווט בנייד">{shortcuts.map(({ href, mobileLabel, Icon }) => <NavigationLink key={href} href={href} onPointerDown={()=>warm(href)} onFocus={()=>warm(href)} aria-current={active(href) ? "page" : undefined} className={active(href) ? "active" : ""}><Icon width={21} height={21}/><span>{mobileLabel}</span>{href!=="/spanish"&&pathname!=="/spanish"&&<NavigationFeedback/>}</NavigationLink>)}<button onClick={()=>drawer.current?.showModal()} aria-label="עוד מודולים והגדרות"><Menu width={21} height={21}/><span>עוד</span></button></nav>
    <dialog ref={drawer} className="mobile-drawer compact-more" aria-labelledby="more-title" onClick={event=>{
      if(event.target!==event.currentTarget)return;
      const bounds=event.currentTarget.getBoundingClientRect();
      if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)drawer.current?.close();
    }}>
      <header className="more-heading">
        <h2 id="more-title">עוד</h2>
        <button type="button" className="icon-button" aria-label="סגירת תפריט" onClick={()=>drawer.current?.close()}><X size={21}/></button>
      </header>
      <nav className="more-links" aria-label="עוד מודולים והגדרות">
        <section aria-labelledby="more-activities">
          <h3 id="more-activities">פעילויות</h3>
          <ul>{moreActivities.map(({href,label,Icon})=><li key={href}>
            <NavigationLink href={href} aria-current={active(href)?'page':undefined} onClick={()=>drawer.current?.close()}>
              <Icon size={18} aria-hidden="true"/><span>{label}</span>
            </NavigationLink>
          </li>)}</ul>
        </section>
        <section aria-labelledby="more-account">
          <h3 id="more-account">חשבון וכלים</h3>
          <ul>{accountLinks.map(({href,label,Icon})=><li key={href}>
            <NavigationLink href={href} aria-current={active(href)?'page':undefined} onClick={()=>drawer.current?.close()}>
              <Icon size={18} aria-hidden="true"/><span>{label}</span>
            </NavigationLink>
          </li>)}</ul>
        </section>
      </nav>
      <footer className="more-footer">
        {error&&<p role="alert">{error}</p>}
        <button type="button" className="drawer-logout" disabled={busy} onClick={logout}><LogOut size={18} aria-hidden="true"/>התנתקות</button>
      </footer>
    </dialog>
  </>;
}
