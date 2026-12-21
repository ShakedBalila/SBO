import {requireUser} from '@/lib/auth';
import {todayIn} from '@/lib/tasks';
import SpanishWorkspace from './workspace';
import './spanish.css';

export const metadata={title:'ספרדית מהרחוב · SBO'};
export default async function SpanishPage(){
  const user=await requireUser();
  return <SpanishWorkspace key={user.id} today={todayIn(user.settings?.timezone??'Asia/Jerusalem')}/>;
}
