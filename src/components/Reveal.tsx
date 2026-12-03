"use client";

import { useEffect, useRef, useState } from "react";

export function Reveal({
  children,
  className = "",
  variant = "content",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  variant?: "content" | "float" | "scale";
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"visible" | "hidden">("visible");

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) return;

    const rect = el.getBoundingClientRect();
    // Already in view or already scrolled past -> stay immediately visible
    if (rect.top < window.innerHeight * 0.96) {
      setState("visible");
      return;
    }

    setState("hidden");
    let revealed = false;
    const show = () => {
      if (revealed) return;
      revealed = true;
      setState("visible");
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (
            e.isIntersecting ||
            e.boundingClientRect.top <= window.innerHeight * 0.94
          ) {
            show();
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -36px 0px" }
    );
    observer.observe(el);

    const onScrollOrHash = () => {
      const r = el.getBoundingClientRect();
      if (r.top <= window.innerHeight * 0.96) {
        show();
        observer.disconnect();
      }
    };
    window.addEventListener("scroll", onScrollOrHash, { passive: true });
    window.addEventListener("hashchange", onScrollOrHash);

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScrollOrHash);
      window.removeEventListener("hashchange", onScrollOrHash);
    };
  }, []);

  const variantClass =
    variant === "float"
      ? "reveal-float"
      : variant === "scale"
        ? "reveal-scale"
        : "reveal-item";

  return (
    <div
      ref={ref}
      data-reveal-state={state}
      style={delay > 0 ? { transitionDelay: `${delay}ms` } : undefined}
      className={`${variantClass} ${className}`}
    >
      {children}
    </div>
  );
}
