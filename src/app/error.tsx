"use client";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="error-page"><h1>לא הצלחנו לטעון את סביבת העבודה.</h1><p>בדוק את החיבור ונסה שוב.</p><button className="button primary" onClick={retry}>נסה שוב</button></main>;
}
