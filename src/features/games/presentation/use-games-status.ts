"use client";

import { useEffect, useState } from "react";
import { requestApiJson } from "@/shared/lib/api-client";
import {
  gamesStatusSchema,
  type GamesStatus,
} from "../application/games-api.schema";

export function useGamesStatus() {
  const [status, setStatus] = useState<GamesStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    requestApiJson("/api/games", gamesStatusSchema, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((data) => {
        setFailed(false);
        setStatus(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [reload]);

  return { status, failed, retry: () => setReload((count) => count + 1) };
}
