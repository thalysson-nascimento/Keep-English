import type { ReactNode } from "react";
import { Suspense } from "react";
import { headers } from "next/headers";
import { HomeHeaderStats } from "@/features/home/presentation/home-header-stats";
import { AppShell } from "@/shared/components/app-shell";
import styles from "@/shared/components/app-shell.module.css";
import { requireCurrentUserId } from "@/core/auth/session";

// Added to the user agent by the Android remote tab. Changes the layout only, never the access.
const embeddedMarker = "KeepEnglishShell/";

async function AuthenticatedMainLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  await requireCurrentUserId();
  const userAgent = (await headers()).get("user-agent") ?? "";
  return (
    <AppShell
      embedded={userAgent.includes(embeddedMarker)}
      headerStats={
        <Suspense fallback={<div className={styles.headerStatsSkeleton} />}>
          <HomeHeaderStats />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}

export default function MainLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className={styles.shellLoading} />}
    >
      <AuthenticatedMainLayout>{children}</AuthenticatedMainLayout>
    </Suspense>
  );
}
