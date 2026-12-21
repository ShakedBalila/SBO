'use client';

import {useEffect,useRef,useState} from 'react';
import {BookOpen,Gamepad2,Headphones,Languages,MessageCircle,Mic,Music,NotebookPen,Speech,Zap} from 'lucide-react';
import {dialects,expressions,levels,gameIds,gameNames,scenes,registers,rights,expressionById,type Expression,type Game,type Dialect,type Level} from '@/lib/spanish/catalog';
import {effectiveLevel,initialStudy,type Study,type Preferences} from '@/lib/spanish/study';
import {AudioButton,AudioPlayer,Recorder} from './audio';

const sections=[
  {id:'scenes',label:'שיחות מהיום־יום',Icon:MessageCircle},
  {id:'free',label:'שיחה חופשית',Icon:Speech},
  {id:'listen',label:'האזנה',Icon:Headphones},
  {id:'speak',label:'דיבור',Icon:Mic},
  {id:'slang',label:'סלנג מהרחוב',Icon:Zap},
  {id:'songs',label:'שירים',Icon:Music},
  {id:'games',label:'משחקי למידה',Icon:Gamepad2},
  {id:'translate',label:'תרגום חי',Icon:Languages},
  {id:'dictionary',label:'מילון',Icon:BookOpen},
  {id:'saved',label:'המילים שלי',Icon:NotebookPen},
] as const;
type Section=typeof sections[number]['id'];
type Turn=typeof scenes[number]['turns'][number];
const gated=new Set<Section>(['free','translate','songs']);
const levelOrder:Level[]=['beginner','intermediate','advanced'];
const normalize=(value:string)=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').trim();

export default function SpanishWorkspace({today}:{today:string}){
  const [study,setStudy]=useState<Study>(initialStudy);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const writes=useRef(Promise.resolve());
  const pendingWrites=useRef(0);
  const [section,setSection]=useState<Section|null>(null);
  const [sceneId,setSceneId]=useState('');
  const [game,setGame]=useState<Game|null>(null);
  const [query,setQuery]=useState('');
  const [intensity,setIntensity]=useState('all');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/spanish',{signal:controller.signal,cache:'no-store'}).then(async response=>{
      if(!response.ok)throw Error();
      setStudy(await response.json());
      setReady(true);
    }).catch(error=>{if(error.name!=='AbortError')setError('לא ניתן לטעון את המילים וההתקדמות. התרגילים זמינים גם בלי שמירה.');});
    return ()=>controller.abort();
  },[attempt]);

  function update(body:object){
    if(!ready)return;
    setError('');
    pendingWrites.current++;
    setPending(true);
    writes.current=writes.current.then(async ()=>{
      try{
        const response=await fetch('/api/spanish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        if(!response.ok)throw Error();
        setStudy(await response.json());
      }catch{setError('השינוי לא נשמר. אפשר לנסות שוב.');}
      finally{
        pendingWrites.current--;
        if(!pendingWrites.current)setPending(false);
      }
    });
  }

  const prefs=study.preferences;
  const level=effectiveLevel(study);
  const allowed=expressions.filter(item=>item.dialect===prefs.dialect&&(prefs.strong||item.register!=='strong'));
  const currentLevel=allowed.filter(item=>item.level===level);
  const dayIndex=Number(today.slice(-2))-1;
  const daily=currentLevel[dayIndex%currentLevel.length]??allowed[0];
  const scene=scenes.find(item=>item.id===sceneId&&item.dialect===prefs.dialect);
  const saved=expressions.filter(item=>study.saved.includes(item.id)&&(prefs.strong||item.register!=='strong'));
  function select(next:Section|null){
    document.dispatchEvent(new Event('sbo:spanish-stop'));
    setSection(next);
    setSceneId('');
    setGame(null);
    setQuery('');
  }
  function preference(change:Partial<Preferences>){
    if(change.dialect!==undefined){setSceneId('');setGame(null);setIntensity('all');}
    if(change.strong===false)setIntensity('all');
    void update({action:'preferences',change});
  }
  function answer(id:string,correct:boolean){void update({action:'answer',id,correct});}
  const save=(item:Expression)=>void update({action:'save',id:item.id,saved:!study.saved.includes(item.id)});
  const optionsAllowed=currentLevel.length>=3?currentLevel:allowed;
  const difficult=allowed.filter(item=>study.progress[item.id]?.difficult);
  const gameItems=section==='saved'?saved:game==='mistakes'?difficult:game==='slang'?allowed.filter(item=>item.register!=='everyday'):optionsAllowed;
  const dictionary=allowed.filter(item=>[item.es,item.he,item.literal,...item.alternatives].some(value=>value&&normalize(value).includes(normalize(query))));
  const slang=allowed.filter(item=>item.register!=='everyday'&&(intensity==='all'||item.register===intensity));
  return <div className="spanish-module" dir="rtl">
    <AudioPlayer/>
    <header className="page-heading"><div><h1>ספרדית מהרחוב</h1><p>מדברים ומקשיבים לספרדית יומיומית</p></div><Headphones aria-hidden="true"/></header>
    {error&&<div role="alert">{error}{!ready&&<button type="button" className="button secondary" onClick={()=>setAttempt(n=>n+1)}>ניסיון נוסף</button>}</div>}
    {!section?<><section className="utility-card spanish-prefs">
      <label>ניב<select value={prefs.dialect} disabled={!ready||pending} onChange={event=>preference({dialect:event.target.value as Dialect})}>
        {Object.entries(dialects).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>רמה<select value={prefs.level} disabled={!ready||pending} onChange={event=>preference({level:event.target.value as Level,adaptive:false})}>
        {Object.entries(levels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      <div className="spanish-options">
        <label><input type="checkbox" checked={prefs.captions} disabled={!ready||pending} onChange={event=>preference({captions:event.target.checked})}/>כתוביות בספרדית</label>
        <label><input type="checkbox" checked={prefs.adaptive} disabled={!ready||pending} onChange={event=>preference({adaptive:event.target.checked})}/>התאמת רמה</label>
        <label><input type="checkbox" checked={prefs.strong} disabled={!ready||pending} onChange={event=>preference({strong:event.target.checked})}/>סלנג גס</label>
      </div>
      {prefs.adaptive&&<small>רמת התרגול {levels[level]}</small>}
      <small>{prefs.dialect==='paisa'?'קול נשי מסונתז בקולומביאנית. הסצנות משתמשות בביטויים ממדיין.':'קול גברי מסונתז במקסיקנית. האוסף הנוכחי כולל ביטויים, ללא סצנות מקסיקניות.'}</small>
    </section>
    <section className="utility-card spanish-block"><h2>הביטוי היומי</h2>
      <ExpressionCard item={daily} captions={prefs.captions} saved={study.saved.includes(daily.id)} onSave={()=>save(daily)} disabled={!ready||pending}/>
    </section>
    <div className="spanish-section-grid">{sections.map(({id,label,Icon})=>
      <button type="button" key={id} className="utility-card" onClick={()=>select(id)}><Icon size={23}/><strong>{label}</strong>{gated.has(id)&&<small>לא זמין כרגע</small>}</button>
    )}</div><details><summary>מקורות השמע</summary><p>קולות מסונתזים. הקול הקולומביאני מיועד לשימוש לא מסחרי.</p><ul>
      <li><a href={rights.source} target="_blank" rel="noreferrer">קול קולומביאני · Dii מאת TigreGotico Lda</a></li>
      <li><a href={rights.mxSource} target="_blank" rel="noreferrer">קול מקסיקני · Piper ald</a></li>
      <li><a href={rights.heSource} target="_blank" rel="noreferrer">קול עברי · Piper Noa</a></li>
      <li><a href={rights.g2pSource} target="_blank" rel="noreferrer">עיבוד הגייה בעברית · Renikud</a></li>
    </ul></details></>:<>
      <div className="spanish-toolbar"><button type="button" className="button secondary" onClick={()=>select(null)}>חזרה לספרדית</button>
      <h2>{sections.find(item=>item.id===section)?.label}</h2></div>
      {section==='scenes'&&(scene
        ?<Scene key={scene.id} scene={scene} prefs={prefs} onAnswer={answer} onBack={()=>{document.dispatchEvent(new Event('sbo:spanish-stop'));setSceneId('');}}/>
        :<div className="spanish-section-grid">{scenes.filter(item=>item.dialect===prefs.dialect).map(item=>
          <button type="button" className="utility-card" key={item.id} onClick={()=>setSceneId(item.id)}><strong>{item.title}</strong><small>{item.intro}</small></button>
        )}{prefs.dialect!=='paisa'&&<p>הסצנות זמינות כרגע בניב קולומביה. אפשר לשנות ניב במסך הספרדית.</p>}</div>)}
      {section==='free'&&<section className="utility-card spanish-block"><p>שיחה חופשית דורשת שירות זיהוי דיבור ושיחה שעדיין לא אושר.</p><button className="button secondary" onClick={()=>select('scenes')}>לשיחות המודרכות</button></section>}
      {section==='translate'&&<section className="utility-card spanish-block"><p>תרגום חי בין עברית לספרדית, בהקלטה ידנית או בשיחה רציפה, ייפתח אחרי אישור ספק ובדיקת הפרטיות.</p><button className="button secondary" onClick={()=>select('dictionary')}>למילון המקומי</button></section>}
      {section==='songs'&&<section className="utility-card spanish-block"><p>מסך השירים ייפתח כשתהיה הקלטה מושרת מתאימה עם רישיון.</p></section>}
      {section==='slang'&&<section className="spanish-block">
        <label>סגנון<select value={intensity} onChange={event=>setIntensity(event.target.value)}><option value="all">הכול</option><option value="informal">חברי</option>{prefs.strong&&<option value="strong">גס</option>}</select></label>
        {!slang.length&&<p>אין ביטויים בסינון הזה.</p>}
        {slang.map(item=><ExpressionCard key={item.id} item={item} captions={prefs.captions} saved={study.saved.includes(item.id)} onSave={()=>save(item)} disabled={!ready||pending}/>)}
      </section>}
      {section==='dictionary'&&<section className="spanish-block">
        <label>חיפוש במילון המקומי<input type="search" placeholder="מילה או ביטוי בעברית או בספרדית" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <p>אפשר לדפדף בביטויים ולהאזין להם. חיפוש קולי ותרגום פתוח דורשים ספק מאושר.</p>
        {!dictionary.length&&<p>הביטוי לא נמצא באוסף המקומי של הניב הזה.</p>}
        {dictionary.map(item=><ExpressionCard key={item.id} item={item} captions={true} saved={study.saved.includes(item.id)} onSave={()=>save(item)} disabled={!ready||pending}/>)}
      </section>}
      {section==='saved'&&!game&&<section className="spanish-block">
        {saved.length?<div className="spanish-actions"><button className="button secondary" onClick={()=>setGame('identify')}>משחק האזנה</button><button className="button secondary" onClick={()=>setGame('translate')}>היזכרות בקול</button></div>:<p>אפשר לשמור ביטויים מתוך המילון או הסלנג.</p>}
        {saved.map(item=><ExpressionCard key={item.id} item={item} captions={prefs.captions} saved onSave={()=>save(item)} disabled={!ready||pending}/>)}
      </section>}
      {section==='games'&&!game&&<div className="spanish-section-grid">{gameIds.map(id=><button type="button" className="utility-card" key={id} onClick={()=>setGame(id)}>{gameNames[id]}</button>)}</div>}
      {(game||section==='listen'||section==='speak')&&<Practice key={section+(game??'')} game={game??(section==='listen'?'identify':'translate')} items={game?gameItems:optionsAllowed}
        distractors={allowed} captions={prefs.captions} onAnswer={answer} onBack={game?()=>setGame(null):undefined}/>}
    </>}
  </div>;
}

function ExpressionCard({item,captions,saved,onSave,disabled}:{item:Expression;captions:boolean;saved:boolean;onSave:()=>void;disabled:boolean}){
  return <article className="spanish-expression">
    <small>{dialects[item.dialect]} · {registers[item.register]}</small>
    {captions&&<strong className="spanish-line" lang="es" dir="ltr">{item.es}</strong>}
    <div className="spanish-actions"><AudioButton id={item.id+'-es'} label="ספרדית"/><AudioButton id={item.id+'-es'} rate={.75} label="לאט"/><AudioButton id={item.id+'-he'} label="משמעות בעברית"/></div>
    <details><summary>משמעות והקשר</summary><p>{item.he}</p>{item.literal&&<p>מילולית · {item.literal}</p>}<p>{item.context}</p>
      <AudioButton id={item.id+'-context'} label="הסבר בקול"/>
      {item.alternatives.map((line,index)=><div className="spanish-alt" key={line}>
        {captions&&<bdi dir="ltr" lang="es">{line}</bdi>}<AudioButton id={item.id+'-alt-'+index} label={'דוגמה נוספת '+(index+1)}/>
      </div>)}
    </details>
    <button className="button secondary" disabled={disabled} aria-pressed={saved} onClick={onSave}>{saved?'הסרה מהמילים שלי':'שמירה למילים שלי'}</button>
  </article>;
}

function Scene({scene,prefs,onAnswer,onBack}:{scene:typeof scenes[number];prefs:Preferences;onAnswer:(id:string,correct:boolean)=>void;onBack:()=>void}){
  const [index,setIndex]=useState(0);
  const turn=scene.turns[index];
  return <section className="utility-card spanish-block"><h3>{scene.title}</h3>
    <button type="button" className="button secondary" onClick={onBack}>בחירת סצנה</button>
    {turn?<SceneTurn key={turn.id} turn={turn} captions={prefs.captions} strong={prefs.strong} onAnswer={onAnswer} onNext={()=>setIndex(i=>i+1)} index={index} total={scene.turns.length}/>
      :<><p role="status">סיימת את הסצנה.</p><button className="button secondary" onClick={()=>setIndex(0)}>תרגול מחדש</button></>}
  </section>;
}

function SceneTurn({turn,index,total,captions,strong,onAnswer,onNext}:{turn:Turn;index:number;total:number;captions:boolean;strong:boolean;onAnswer:(id:string,correct:boolean)=>void;onNext:()=>void}){
  const [choice,setChoice]=useState<number|null>(null);
  const item=expressionById.get(strong&&turn.strongExpression?turn.strongExpression:turn.expression)!;
  const ids=[index%3,(index+1)%3,(index+2)%3];
  return <div className="spanish-block">
    <small>שלב {index+1} מתוך {total}</small>
    {captions&&<p className="spanish-line" dir="ltr" lang="es">{turn.prompt}</p>}
    <div className="spanish-actions"><AudioButton id={turn.id} label="השמעת השיחה"/><AudioButton id={turn.id} label="השמעה איטית" rate={.75}/></div>
    <h4>מה הייתה הכוונה?</h4>
    <div className="spanish-choice-list">{ids.map(value=><div key={value}>
      <AudioButton id={turn.id+'-intent-'+value} label={'האזנה לאפשרות '+(ids.indexOf(value)+1)}/>
      <button className="button secondary" disabled={choice!==null} onClick={()=>{setChoice(value);onAnswer(turn.id,value===0);}}>בחירה {ids.indexOf(value)+1}</button>
    </div>)}</div>
    {choice!==null&&<><p role="status">{choice===0?'זיהית את הכוונה.':'הכוונה הייתה אחרת.'} {turn.intent}</p><AudioButton id={turn.id+'-intent-0'} label="הכוונה בעברית"/></>}
    <h4>עכשיו ענה בספרדית</h4>
    <Recorder/>
    <Example item={item} captions={captions}/>
    <button className="button primary" onClick={()=>{document.dispatchEvent(new Event('sbo:spanish-stop'));onNext();}}>{index===total-1?'סיום סצנה':'לתור הבא'}</button>
  </div>;
}

function Example({item,captions}:{item:Expression;captions:boolean}){
  return <details className="spanish-example"><summary>תשובות אפשריות</summary>
    <p>{item.he}</p>
    {captions&&<p dir="ltr" lang="es" className="spanish-line">{item.es}</p>}
    <div className="spanish-actions"><AudioButton id={item.id+'-es'} label="דוגמה בספרדית"/><AudioButton id={item.id+'-es'} label="דוגמה לאט" rate={.75}/><AudioButton id={item.id+'-context'} label="הסבר בעברית"/></div>
    {item.alternatives.map((line,index)=><div className="spanish-alt" key={line}>
      {captions&&<bdi dir="ltr" lang="es">{line}</bdi>}<AudioButton id={item.id+'-alt-'+index} label={'תשובה אפשרית '+(index+2)}/>
    </div>)}
    <small>אפשר לענות בניסוח אחר עם אותה משמעות.</small>
  </details>;
}

function Practice({game,items,distractors,captions,onAnswer,onBack}:{game:Game;items:Expression[];distractors:Expression[];captions:boolean;onAnswer:(id:string,correct:boolean)=>void;onBack?:()=>void}){
  const [index,setIndex]=useState(0);
  const [points,setPoints]=useState(0);
  const [round,setRound]=useState(items);
  const item=round[index];
  return <section className="utility-card spanish-block">
    {onBack&&<button className="button secondary" onClick={()=>{document.dispatchEvent(new Event('sbo:spanish-stop'));onBack();}}>בחירת משחק</button>}
    <h3>{gameNames[game]}</h3>
    <p role="status">{points} נקודות · {round.length?'שלב '+Math.min(index+1,round.length)+' מתוך '+round.length:'אין ביטויים לתרגול'}</p>
    {item?<PracticeTurn key={item.id} item={item} game={game} distractors={distractors} captions={captions}
      onAnswer={correct=>{if(correct)setPoints(p=>p+1);onAnswer(item.id,correct);}}
      onNext={()=>{document.dispatchEvent(new Event('sbo:spanish-stop'));setIndex(i=>i+1);}}/>
      :round.length>0&&<button className="button primary" onClick={()=>{setRound(items);setIndex(0);setPoints(0);}}>סיבוב חדש</button>}
  </section>;
}

function PracticeTurn({item,game,distractors,captions,onAnswer,onNext}:{item:Expression;game:Game;distractors:Expression[];captions:boolean;onAnswer:(correct:boolean)=>void;onNext:()=>void}){
  const [selected,setSelected]=useState<string|null>(null);
  const spoken=game==='translate'||game==='respond';
  const choices=[item,...distractors.filter(other=>other.id!==item.id&&other.he!==item.he).slice(0,2)]
    .sort((a,b)=>a.id.localeCompare(b.id));
  return <div className="spanish-block">
    {spoken?<><h4>{game==='respond'?'ענה במשפט מתאים לסיטואציה':'אמור את המשמעות בספרדית'}</h4>
      <AudioButton id={item.id+(game==='respond'?'-context':'-he')} label="הנחיה בעברית"/><Recorder/><Example item={item} captions={captions}/>
    </>:<>
      <div className="spanish-actions"><AudioButton id={item.id+'-es'} rate={game==='fast'?1.22:1} label={game==='fast'?'השמעה מהירה':'השמעה'}/><AudioButton id={item.id+'-es'} label="השמעה איטית" rate={.75}/></div>
      {captions&&<p className="spanish-line" dir="ltr" lang="es">{item.es}</p>}
      <div className="spanish-choice-list">{choices.map((option,index)=><div key={option.id}>
        <AudioButton id={option.id+'-he'} label={'האזנה לאפשרות '+(index+1)}/>
        <button className="button secondary" disabled={selected!==null} onClick={()=>{setSelected(option.id);onAnswer(option.id===item.id);}}>בחירה {index+1}</button>
      </div>)}</div>
      {selected!==null&&<><p role="status">{selected===item.id?'נכון.':'המשמעות הייתה אחרת.'} {item.he}</p><Example item={item} captions={captions}/></>}
    </>}
    <button className="button primary" onClick={onNext}>{spoken||selected!==null?'להמשך':'דילוג'}</button>
  </div>;
}
