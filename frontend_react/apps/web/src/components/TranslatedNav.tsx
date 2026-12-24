"use client";

// A <nav> a server component can label in the picked language: an attribute
// cannot hold a <T>.
import type { ComponentProps } from "react";
import { useT, type T } from "@/lib/i18n";

export function TranslatedNav({ label, vars, ...nav }: { label: string; vars?: ComponentProps<typeof T>["vars"] } & ComponentProps<"nav">) {
  const tr = useT();
  return <nav aria-label={tr(label, vars)} {...nav} />;
}
