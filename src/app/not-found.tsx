import Link from "next/link";
export default function NotFound() { return <main className="error-page"><h1>העמוד הזה לא נמצא.</h1><Link className="button primary" href="/tasks">חזרה למשימות</Link></main>; }
