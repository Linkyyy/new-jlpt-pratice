import { Suspense } from "react";
import { getQuestionCatalog } from "@/data/practice-papers";
import FavoritesClient from "@/app/favorites/favorites-client";
import FavoritesSkeleton from "./favorites-skeleton";
import "@/app/favorites/favorites.css";

export default function FavoritesPage() {
  return <Suspense fallback={<FavoritesSkeleton />}><FavoritesClient catalog={getQuestionCatalog()} /></Suspense>;
}
