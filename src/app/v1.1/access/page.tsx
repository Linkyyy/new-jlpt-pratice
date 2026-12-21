import { Suspense } from "react";
import ActivationForm from "@/components/activation-form";
import { safeAccessReturnPath } from "@/lib/visit-access.mjs";
import "../frequency/frequency.css";

async function Access({ searchParams }: PageProps<"/v1.1/access">) {
  const path = safeAccessReturnPath((await searchParams).returnTo);
  // Only return to the tool this form unlocks, preserving bookmarked filters.
  const returnTo = /^\/v1\.1\/frequency(?:[?#]|$)/.test(path) ? path : "/v1.1/frequency";
  return <ActivationForm returnTo={returnTo} />;
}

export default function AccessPage(props: PageProps<"/v1.1/access">) {
  return <Suspense fallback={<main aria-busy="true" />}><Access {...props} /></Suspense>;
}
