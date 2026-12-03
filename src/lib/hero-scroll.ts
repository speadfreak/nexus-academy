// ═══════════════════════════════════════════════════════════════════════
// hero-scroll — SCOPED Lenis smooth scrolling for the Landing hero.
//
// Lenis was deliberately removed from the global app years ago (see the
// note in main.tsx): hijacking every wheel event made trackpads rubbery
// and fought mobile momentum. This module brings it back STRICTLY scoped
// to the cinematic hero, exactly per the product spec:
//
//   • Desktop only      — requires (hover: hover) and (pointer: fine).
//   • Motion only       — respects prefers-reduced-motion AND the app's
//                         html.reduce-motion accessibility setting.
//   • Hero only         — a chunky `import("lenis")` loads lazily the
//                         first time the hero intersects the viewport; the
//                         instance is destroyed the moment the hero leaves
//                         it, so the rest of the page scrolls natively.
//   • Mobile/touch      — never created; native momentum scroll untouched.
//
// Anchor links (#how, #library, …) are intercepted in capture phase only
// while Lenis is alive, and routed through lenis.scrollTo so the pinned
// hero hands off smoothly.
// ═══════════════════════════════════════════════════════════════════════

import type Lenis from "lenis";

let lenis: Lenis | null = null;
let rafId = 0;

function motionAllowed(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (document.documentElement.classList.contains("reduce-motion")) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

async function create(): Promise<void> {
  if (lenis) return;
  try {
    const { default: LenisCtor } = await import("lenis");
    // Defensive: media may have changed while the chunk was in flight.
    if (!motionAllowed() || lenis) return;
    lenis = new LenisCtor({ lerp: 0.115, smoothWheel: true });
    document.documentElement.classList.add("lenis-active");
    const raf = (time: number) => {
      lenis?.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
  } catch {
    // Chunk failed to load — native scrolling keeps working. Silent.
    lenis = null;
  }
}

function destroy(): void {
  cancelAnimationFrame(rafId);
  lenis?.destroy();
  lenis = null;
  document.documentElement.classList.remove("lenis-active");
}

export function isHeroSmoothScrollActive(): boolean {
  return lenis !== null;
}

/** Smooth-scroll to an in-page anchor, Lenis-aware with a nav offset. */
export function scrollToAnchor(hash: string): void {
  if (lenis) {
    lenis.scrollTo(hash, { offset: 0, duration: 1.15 });
  } else {
    document
      .querySelector(hash)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

/**
 * Wire the hero-scoped smooth scroll. Returns a cleanup function.
 * `heroEl` is the tall pinned hero <section>; smooth scrolling exists
 * only while it intersects the viewport.
 */
export function initHeroSmoothScroll(heroEl: HTMLElement): () => void {
  if (!motionAllowed()) return () => undefined;

  // Anchor interception — capture phase, only while Lenis is driving.
  const onAnchorClick = (e: MouseEvent) => {
    if (!lenis) return;
    const a = (e.target as HTMLElement | null)?.closest?.(
      'a[href^="#"]',
    ) as HTMLAnchorElement | null;
    if (!a) return;
    const href = a.getAttribute("href");
    if (!href || href === "#") return;
    const target = document.querySelector(href);
    if (!target) return;
    e.preventDefault();
    lenis.scrollTo(href, { offset: 0, duration: 1.15 });
  };
  document.addEventListener("click", onAnchorClick, true);

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          if (motionAllowed()) void create();
        } else {
          destroy();
        }
      }
    },
    { rootMargin: "0px", threshold: 0 },
  );
  io.observe(heroEl);

  // If the user flips reduced-motion mid-session, tear down instantly.
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  const onMq = () => {
    if (!motionAllowed()) destroy();
  };
  mq.addEventListener?.("change", onMq);

  return () => {
    mq.removeEventListener?.("change", onMq);
    document.removeEventListener("click", onAnchorClick, true);
    io.disconnect();
    destroy();
  };
}
