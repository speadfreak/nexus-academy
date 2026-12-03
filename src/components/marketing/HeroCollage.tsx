// ═══════════════════════════════════════════════════════════════════════
// HeroCollage — the desktop-only floating product-card composition of the
// cinematic hero, as its own LAZY CHUNK.
//
// Desktop-only on purpose: the pointer-follow spotlight, the scene tilt
// and the scroll-convergence motion values are dead weight on mobile, so
// the hero renders this module only when (min-width: 1024px) matches.
// Mobile gets the compact card grid from Landing.tsx instead.
//
// Motion: transform/opacity only. The idle drift is a CSS animation
// (killed under prefers-reduced-motion / html.reduce-motion), the tilt +
// spotlight run in one rAF loop gated by an IntersectionObserver, and the
// convergence reads the shared hero scroll progress MotionValue.
// ═══════════════════════════════════════════════════════════════════════

import { useEffect, useRef } from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  BookCard,
  SquadCard,
  StreakCard,
  TimerCard,
  TutorCard,
  type HeroCardLabels,
} from "@/components/marketing/HeroCards";

type Progress = MotionValue<number>;

const COLLAGE = [
  { key: "book", pos: "left-[3%] top-[13%]", depth: 1.25, drift: "hero-drift-a", w: "w-52" },
  { key: "timer", pos: "right-[4%] top-[17%]", depth: 0.85, drift: "hero-drift-b", w: "w-44" },
  { key: "tutor", pos: "left-[4%] bottom-[15%]", depth: 0.95, drift: "hero-drift-c", w: "w-60" },
  { key: "squad", pos: "right-[5%] bottom-[14%]", depth: 1.05, drift: "hero-drift-a", w: "w-48" },
  { key: "streak", pos: "right-[24%] top-[10%]", depth: 1.35, drift: "hero-drift-b", w: "w-40" },
] as const;

function CollageCard({
  card,
  reduced,
  progress,
  labels,
}: {
  card: (typeof COLLAGE)[number];
  reduced: boolean;
  progress: Progress;
  labels: HeroCardLabels;
}) {
  // Convergence: every card drifts toward the center as the pin scrolls,
  // each at its own depth speed, fading out as the next section arrives.
  const y = useTransform(progress, [0, 1], [0, 170 * card.depth]);
  const x = useTransform(
    progress,
    [0, 1],
    [0, card.key === "book" || card.key === "tutor" ? 120 : -120],
  );
  const scale = useTransform(progress, [0, 1], [1, 0.88]);
  const opacity = useTransform(progress, [0, 0.72], [1, 0]);

  const style = reduced ? {} : { y, x, scale, opacity };

  const inner = (() => {
    switch (card.key) {
      case "book":
        return <BookCard label={labels.book} />;
      case "tutor":
        return <TutorCard lines={labels.tutorLines} />;
      case "timer":
        return <TimerCard label={labels.timer} />;
      case "streak":
        return <StreakCard label={labels.streak} />;
      case "squad":
        return <SquadCard label={labels.squad} />;
    }
  })();

  return (
    <motion.div style={style} className={cn("absolute", card.pos)}>
      {/* depth wrapper (static translateZ) → drift loop (CSS) → card */}
      <div
        style={{
          transform: `translateZ(${(card.depth * 34).toFixed(0)}px)`,
          transformStyle: "preserve-3d",
        }}
      >
        <div className={cn("hero-card-drift", card.drift, card.w)}>{inner}</div>
      </div>
    </motion.div>
  );
}

export default function HeroCollage({
  reduced,
  progress,
  labels,
}: {
  reduced: boolean;
  progress: Progress;
  labels: HeroCardLabels;
}) {
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const spotRef = useRef<HTMLDivElement | null>(null);

  // One rAF loop drives BOTH the pointer spotlight and the scene tilt —
  // transform writes only, paused whenever the hero is off-screen.
  useEffect(() => {
    if (reduced) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const tilt = tiltRef.current;
    const spot = spotRef.current;
    if (!tilt || !spot) return;

    let visible = true;
    let px = 0, py = 0, cx = 0, cy = 0; // tilt target/current (-1..1)
    let sx = 0, sy = 0, scx = 0, scy = 0; // spotlight target/current (px)
    let spotOn = false;
    let raf = 0;

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0 },
    );
    io.observe(tilt);

    const onMove = (e: PointerEvent) => {
      px = (e.clientX / window.innerWidth - 0.5) * 2;
      py = (e.clientY / window.innerHeight - 0.5) * 2;
      const host = tilt.parentElement;
      if (host) {
        const r = host.getBoundingClientRect();
        sx = e.clientX - r.left;
        sy = e.clientY - r.top;
        if (!spotOn) {
          spotOn = true;
          spot.style.opacity = "1";
        }
      }
    };
    const onLeave = () => {
      spotOn = false;
      spot.style.opacity = "0";
    };
    const loop = () => {
      if (visible) {
        cx += (px - cx) * 0.07;
        cy += (py - cy) * 0.07;
        tilt.style.transform = `perspective(1200px) rotateX(${(-cy * 2.6).toFixed(3)}deg) rotateY(${(cx * 2.6).toFixed(3)}deg)`;
        scx += (sx - scx) * 0.09;
        scy += (sy - scy) * 0.09;
        spot.style.transform = `translate3d(${(scx - 310).toFixed(1)}px, ${(scy - 310).toFixed(1)}px, 0)`;
      }
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [reduced]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 hidden lg:block"
    >
      {/* Pointer-follow spotlight (desktop, fine pointer, motion only) */}
      <div ref={spotRef} className="hero-spotlight" />
      {/* Scene tilt — every card shares one gentle rotate toward the pointer */}
      <div ref={tiltRef} className="absolute inset-0 will-change-transform">
        {COLLAGE.map((c) => (
          <CollageCard
            key={c.key}
            card={c}
            reduced={reduced}
            progress={progress}
            labels={labels}
          />
        ))}
      </div>
    </div>
  );
}
