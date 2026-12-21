'use client';

import {useEffect,useRef,useState} from 'react';
import {Mic,Square,Volume2} from 'lucide-react';
import {bundledSpeech} from '@/lib/spanish/providers';

export function AudioButton({id,label='השמעה',rate=1,onError}:{
  id:string;label?:string;rate?:number;onError?:()=>void;
}){
  return <button type="button" className="button secondary" onClick={()=>{
    document.dispatchEvent(new CustomEvent('sbo:spanish-play',{detail:{id,rate,onError}}));
  }}><Volume2 size={16}/>{label}</button>;
}

export function AudioPlayer(){
  const player=useRef<HTMLAudioElement|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const audio=new Audio();
    audio.preload='none';
    player.current=audio;
    function pause(){audio.pause();}
    function play(event:Event){
      const {id,rate,onError}=(event as CustomEvent).detail;
      const file=bundledSpeech.resolve(id,rate);
      const source=new URL(file.src,document.baseURI).href;
      if(audio.src!==source){
        audio.src=source;
      }else{
        audio.currentTime=0;
      }
      audio.playbackRate=file.rate;
      setError(false);
      audio.play().catch(error=>{if(error.name!=='AbortError'){setError(true);onError?.();}});
    }
    const visibility=()=>{if(document.hidden)pause();};
    document.addEventListener('visibilitychange',visibility);
    document.addEventListener('sbo:spanish-play',play);
    document.addEventListener('sbo:spanish-stop',pause);
    return ()=>{
      pause();
      audio.removeAttribute('src');
      document.removeEventListener('visibilitychange',visibility);
      document.removeEventListener('sbo:spanish-play',play);
      document.removeEventListener('sbo:spanish-stop',pause);
    };
  },[]);
  return error?<p role="alert">השמע לא נטען. אפשר לנסות שוב או להמשיך בתרגיל הבא.</p>:null;
}

export function Recorder(){
  const recorder=useRef<MediaRecorder|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const active=useRef(false);
  const version=useRef(0);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const recordingUrl=useRef('');
  const playback=useRef<HTMLAudioElement>(null);
  const [url,setUrl]=useState('');
  const [status,setStatus]=useState<'idle'|'requesting'|'recording'>('idle');
  const [message,setMessage]=useState('');
  function stop(discard=false){
    clearTimeout(timer.current);
    version.current++;
    const current=recorder.current;
    if(current){
      if(discard){current.onstop=null;current.ondataavailable=null;}
      if(current.state!=='inactive')current.stop();
    }
    recorder.current=null;
    stream.current?.getTracks().forEach(track=>track.stop());
    stream.current=null;
    if(active.current)setStatus('idle');
  }
  useEffect(()=>{
    active.current=true;
    const visibility=()=>{if(document.hidden){stop(true);playback.current?.pause();}};
    const hide=()=>stop(true);
    const lessonPlayback=()=>{stop(true);playback.current?.pause();};
    document.addEventListener('visibilitychange',visibility);
    document.addEventListener('sbo:spanish-play',lessonPlayback);
    window.addEventListener('pagehide',hide);
    return ()=>{
      active.current=false;
      stop(true);
      if(recordingUrl.current)URL.revokeObjectURL(recordingUrl.current);
      document.removeEventListener('visibilitychange',visibility);
      document.removeEventListener('sbo:spanish-play',lessonPlayback);
      window.removeEventListener('pagehide',hide);
    };
  },[]);

  async function start(){
    setMessage('');
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){
      setMessage('הקלטה אינה נתמכת בדפדפן הזה. אפשר לענות בקול ולהשמיע את הדוגמה.');
      return;
    }
    playback.current?.pause();
    document.dispatchEvent(new Event('sbo:spanish-stop'));
    const request=++version.current;
    setStatus('requesting');
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!active.current||request!==version.current||document.hidden){media.getTracks().forEach(track=>track.stop());return;}
      stream.current=media;
      const format=['audio/mp4','audio/webm;codecs=opus'].find(type=>MediaRecorder.isTypeSupported(type));
      const current=new MediaRecorder(media,format?{mimeType:format}:undefined);
      recorder.current=current;
      const pieces:Blob[]=[];
      current.ondataavailable=event=>{if(event.data.size)pieces.push(event.data);};
      current.onstop=()=>{
        if(!active.current||!pieces.length)return;
        if(recordingUrl.current)URL.revokeObjectURL(recordingUrl.current);
        recordingUrl.current=URL.createObjectURL(new Blob(pieces,{type:current.mimeType||pieces[0].type}));
        setUrl(recordingUrl.current);
      };
      current.onerror=()=>{stop(true);setMessage('ההקלטה נעצרה. אפשר לנסות שוב או להמשיך ללא מיקרופון.');};
      current.start();
      setStatus('recording');
      timer.current=setTimeout(()=>stop(),20_000);
    }catch(error){
      if(!active.current||request!==version.current)return;
      stop(true);
      setMessage(error instanceof DOMException&&error.name==='NotAllowedError'
        ?'המיקרופון לא אושר. אפשר להמשיך בהאזנה או לענות בקול בלי להקליט.'
        :'לא ניתן להפעיל את המיקרופון. אפשר להמשיך ללא הקלטה.');
    }
  }

  return <section className="spanish-recorder" aria-label="תרגול דיבור">
    {status==='idle'?<button type="button" className="button secondary" onClick={()=>void start()}><Mic size={16}/>הקלטת תשובה</button>
      :<button type="button" className="button secondary" onClick={()=>stop(status==='requesting')}><Square size={16}/>{status==='recording'?'עצירת הקלטה':'ביטול בקשת מיקרופון'}</button>}
    {status!=='idle'&&<p role="status">{status==='recording'?'המיקרופון פעיל':'ממתין לאישור המיקרופון'}</p>}
    {message&&<p role="status">{message}</p>}
    {url&&<audio ref={playback} controls src={url} aria-label="התשובה שלי" onPlay={()=>document.dispatchEvent(new Event('sbo:spanish-stop'))}/>}
    <small>ההקלטה זמינה להשמעה כאן ונמחקת ביציאה מהתרגיל. אין הערכת דיבור אוטומטית.</small>
  </section>;
}
