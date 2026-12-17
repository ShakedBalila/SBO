import { requireUser } from "@/lib/auth";
import MovieWheel from "./wheel";
import "./movies.css";

export default async function MoviesPage() {
  const user = await requireUser();
  return <MovieWheel key={user.id} account={user.id}/>;
}
