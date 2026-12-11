"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./games.module.css";

// Going back pops this screen off the history instead of stacking a new entry.
export function useGoBack(fallback: string): () => void {
  const router = useRouter();
  return () =>
    window.history.length > 1 ? router.back() : router.replace(fallback);
}

export function GamesBackButton({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: string;
}) {
  const goBack = useGoBack(fallback);

  return (
    <button className={styles.back} onClick={goBack} type="button">
      <ArrowLeft aria-hidden="true" size={20} />
      {children}
    </button>
  );
}
