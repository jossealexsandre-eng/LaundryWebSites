"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Pause, Play, RefreshCw } from "lucide-react";

export function AdminQueueAutoRefresh({
  intervalSeconds = 15,
}: {
  intervalSeconds?: number;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  const stampNow = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    setLastUpdated(`${hh}:${mm}:${ss}`);
  };

  useEffect(() => {
    stampNow();
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      if (document.visibilityState !== "visible") return;
      const activeTag = document.activeElement?.tagName;
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT"
      ) {
        return;
      }
      startTransition(() => {
        router.refresh();
      });
      stampNow();
    };

    const timer = window.setInterval(tick, intervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [enabled, intervalSeconds, router]);

  const handleManualRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
    stampNow();
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--navy)]">
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--white)] border border-[var(--navy)]/12">
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full ${
            enabled ? "bg-[var(--teal)]" : "bg-[var(--navy)]/30"
          }`}
        />
        <span className="font-medium">
          {enabled
            ? `Auto-refresh ${intervalSeconds} dtk`
            : "Auto-refresh dijeda"}
        </span>
        {lastUpdated ? (
          <span className="text-[var(--navy)]/65 tabular-nums">
            · {lastUpdated}
          </span>
        ) : null}
      </span>

      <button
        type="button"
        onClick={() => setEnabled((v) => !v)}
        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-[var(--white)] border border-[var(--navy)]/15 hover:bg-[var(--beige)] font-medium cursor-pointer"
      >
        {enabled ? (
          <>
            <Pause className="w-3.5 h-3.5 text-[var(--teal)]" />
            <span>Jeda</span>
          </>
        ) : (
          <>
            <Play className="w-3.5 h-3.5 text-[var(--teal)]" />
            <span>Aktifkan</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={handleManualRefresh}
        disabled={isPending}
        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-[var(--white)] border border-[var(--navy)]/15 hover:bg-[var(--beige)] font-medium cursor-pointer disabled:opacity-60"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 text-[var(--teal)] ${isPending ? "animate-spin" : ""}`}
        />
        <span>Muat ulang</span>
      </button>
    </div>
  );
}
