"use client";

import { useEffect, useRef, useState } from "react";
import { movieDetails } from "@/lib/movie-details";
import Link from "next/link";
import { CalendarPlus, Check, Clapperboard, RotateCw, Search, Triangle } from "lucide-react";
import { movies, type Movie } from "@/lib/movies";

const genres = Array.from(new Set(movies.map(movie => movie.genre)));
const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f׳'’]/g, "");
const numberOf = (movie: Movie) => String(movies.indexOf(movie) + 1).padStart(2, "0");

export default function MovieWheel({ account }: { account: string }) {
  const [selected,setSelected]=useState<Movie>();
  const [failed,setFailed]=useState(false);
  const details=useRef<HTMLDialogElement>(null);
  function open(movie:Movie){
    setFailed(false);
    setSelected(movie);
    details.current?.showModal();
  }
  const key = "sbo:cinema:" + account;
  const [watched, setWatched] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState("");
  const [genre, setGenre] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Movie>();
  const [busy, setBusy] = useState(false);
  const [angle, setAngle] = useState(0);
  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => {
    function read() {
      try {
        const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
        if (!Array.isArray(saved)) throw Error();
        setWatched(movies.map(movie => movie.title).filter(title => saved.includes(title)));
      } catch {
        setWarning("אין גישה להיסטוריית הצפייה בדפדפן הזה.");
      }
      setReady(true);
    }
    read();
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("storage", read);
      window.clearTimeout(timeout.current);
    };
  }, [key]);

  function toggle(movie: Movie) {
    const next = watched.includes(movie.title)
      ? watched.filter(title => title !== movie.title)
      : [...watched, movie.title];
    setWatched(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setWarning("");
    } catch {
      setWarning("הסימון זמין עד לרענון העמוד בלבד.");
    }
  }

  const filtered = movies.filter(movie => !genre || movie.genre === genre);
  const available = filtered.filter(movie => !watched.includes(movie.title));
  const results = filtered.filter(movie =>
    normalize(movie.name + " " + movie.title + " " + movie.year).includes(normalize(query.trim()))
  );

  function spin() {
    const choices = available.length > 1 ? available.filter(movie => movie !== picked) : available;
    if (busy || !choices.length) return;
    const winner = choices[Math.floor(Math.random() * choices.length)];
    const target = -movies.indexOf(winner) * 360 / movies.length;
    const reduced = document.documentElement.dataset.reduceMotion === "true" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setAngle(reduced ? target : angle + 1440 + ((target - angle) % 360 + 360) % 360);
    setBusy(true);
    timeout.current = window.setTimeout(() => {
      setPicked(winner);
      setBusy(false);
    }, reduced ? 0 : 2200);
  }

  return <div className="cinema">
    <header><h1>גלגל הסרטים</h1><span>{watched.length} מתוך {movies.length} נצפו</span></header>
    <progress max={movies.length} value={watched.length} aria-label="התקדמות בצפייה"/>
    <div className="cinema-stage">
      <div className="cinema-disc" aria-hidden="true" dir="ltr">
        <div className="cinema-rotor" style={{transform: "rotate(" + angle + "deg)"}}>
          {movies.map((movie, index) => <i key={movie.title}
            data-active={available.includes(movie)}
            style={{transform: "rotate(" + index * 3.6 + "deg)"}}>
            {index % 10 === 0 && <b>{numberOf(movie)}</b>}
          </i>)}
        </div>
        <Triangle className="cinema-pointer" fill="currentColor"/>
        <div className="cinema-hub"><Clapperboard size={28}/><strong>{busy ? "•••" : picked ? numberOf(picked) : available.length}</strong>
          <span>{busy ? "בוחרים סרט" : picked ? "מספר הסרט" : "סרטים בהגרלה"}</span>
        </div>
      </div>
      <section className="cinema-controls">
        <label>מה בא לך לראות?
          <select disabled={busy} value={genre} onChange={event => {setGenre(event.target.value);setPicked(undefined);}}>
            <option value="">כל הז׳אנרים</option>
            {genres.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <button className="button primary" disabled={!ready || busy || !available.length} onClick={spin}>
          <RotateCw size={18}/>{busy ? "הגלגל מסתובב…" : picked ? "סיבוב נוסף" : "סיבוב גלגל"}
        </button>
        <div aria-live="polite" aria-atomic="true">
          {!busy && picked && <article className="cinema-ticket">
            <small>{picked.genre} · {picked.year}</small>
            <h2><button className="film-open" aria-haspopup="dialog" onClick={()=>open(picked)}>{picked.name}</button></h2><p dir="ltr">{picked.title}</p>
            <div>
              <button className="button secondary" aria-pressed={watched.includes(picked.title)} onClick={()=>toggle(picked)}>
                <Check size={16}/>{watched.includes(picked.title) ? "ביטול סימון" : "ראיתי"}
              </button>
              <Link className="button secondary" href={"/tasks?movie=" + encodeURIComponent(picked.title)}><CalendarPlus size={16}/>קביעת ערב סרט</Link>
            </div>
          </article>}
          {!available.length && <p>ראית את כל הסרטים בבחירה הזאת. אפשר לבחור ז׳אנר אחר או לבטל סימון ברשימה.</p>}
        </div>
      </section>
    </div>
    {warning && <p role="alert">{warning}</p>}
    <section className="cinema-library">
      <h2>האוסף שלי · {filtered.length}</h2>
      <p>סרטים שסימנת כ״ראיתי״ יוצאים מההגרלה. הסימונים נשמרים בדפדפן הזה.</p>
      <label className="cinema-search"><Search size={18}/><input type="search" aria-label="חיפוש באוסף" placeholder="שם סרט או שנת יציאה" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      {!results.length && <p>אין סרטים שמתאימים לחיפוש.</p>}
      {results.map(movie => <div key={movie.title} className="cinema-row">
        <button className="film-open" aria-haspopup="dialog" onClick={()=>open(movie)}>
          <small>{numberOf(movie)}</small><span>{movie.name}<small dir="ltr">{movie.title} · {movie.year}</small></span>
        </button>
        <button className="film-watched" disabled={!ready || busy} aria-pressed={watched.includes(movie.title)} onClick={()=>toggle(movie)}>{watched.includes(movie.title) && <Check size={16}/>} ראיתי</button>
      </div>)}
    </section>
    <dialog className="film-sheet" ref={details} aria-labelledby="film-title" onClose={()=>setSelected(undefined)} onClick={event=>{if(event.target===event.currentTarget)details.current?.close();}}>
      {selected && <article>
        <button className="film-close" aria-label="סגירה" onClick={()=>details.current?.close()}>×</button>
        {!failed ? <img key={selected.title} referrerPolicy="no-referrer" src={"https://images.metahub.space/poster/small/"+movieDetails[selected.title].id+"/img"} alt={"כרזת הסרט "+selected.name} onError={()=>setFailed(true)}/> :
          <button className="button secondary" onClick={()=>setFailed(false)}>טעינת הפוסטר מחדש</button>}
        <section>
          <small>{selected.genre} · {selected.year}</small>
          <h2 id="film-title">{selected.name}</h2>
          <small dir="ltr">{selected.title}</small>
          <p>{movieDetails[selected.title].summary}</p>
          <button className="button secondary" disabled={!ready||busy} onClick={()=>toggle(selected)}>{watched.includes(selected.title)?"ביטול סימון צפייה":"ראיתי"}</button>
        </section>
      </article>}
    </dialog>
  </div>;
}
