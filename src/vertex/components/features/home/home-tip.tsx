"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AqArrowRight, AqLightbulb02, AqLinkExternal01 } from "@airqo/icons-react";
import { trackEvent } from "@/lib/track";
import type { HomeTip as HomeTipItem } from "./home-features";

const TIP_INTERVAL_MS = 7000;
const TIP_FADE_MS = 200;
const RING_RADIUS = 7.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** Still until the browser says motion is fine, and again as soon as reduced motion is turned on. */
const useReducedMotion = () => {
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    const media = window.matchMedia?.(REDUCED_MOTION);
    if (!media) return;
    const sync = () => setReduce(media.matches);
    sync();
    media.addEventListener?.("change", sync);
    return () => media.removeEventListener?.("change", sync);
  }, []);
  return reduce;
};

const LINK_CLASSES =
  "group inline-flex items-center gap-2 rounded-sm text-left underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

/**
 * One tip at a time, changing every few seconds. It holds still while the pointer or focus is on
 * it, so nobody loses the tip they were about to select, and stops as soon as reduced motion is on.
 */
export const HomeTip = ({
  tips,
  onSection,
}: {
  tips: HomeTipItem[];
  onSection: (section: NonNullable<HomeTipItem["section"]>) => void;
}) => {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const reduceMotion = useReducedMotion();
  const canRotate = !reduceMotion && tips.length > 1;
  // Kept apart so moving the pointer away doesn't restart a tip that still has keyboard focus
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const arcRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (!canRotate) return;

    // Time only counts while the tip isn't paused, so the ring and the swap stay in step
    let elapsed = 0;
    // How far into the fade-out, or null while the tip is showing
    let fading: number | null = null;
    let last = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      // A hidden tab hands back one long frame; don't let it skip several tips at once
      const delta = Math.max(0, Math.min(now - last, 100));
      last = now;

      if (hoveredRef.current || focusedRef.current) {
        // Reached for mid-fade: bring the tip back and change it only once they've left
        if (fading !== null) {
          fading = null;
          setVisible(true);
        }
      } else if (elapsed < TIP_INTERVAL_MS) {
        elapsed = Math.min(elapsed + delta, TIP_INTERVAL_MS);
      } else if (fading === null) {
        fading = 0;
        setVisible(false);
      } else {
        fading += delta;
        if (fading >= TIP_FADE_MS) {
          fading = null;
          elapsed = 0;
          setIndex((current) => (current + 1) % tips.length);
          setVisible(true);
        }
      }

      if (arcRef.current) {
        arcRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - elapsed / TIP_INTERVAL_MS));
      }
      frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      // Stopped mid-fade (reduced motion turned on): never leave the tip invisible
      setVisible(true);
    };
  }, [canRotate, tips.length]);

  const tip = tips[index % tips.length];
  if (!tip) return null;

  const track = () => trackEvent("home_action_selected", { action: "tip", tip: tip.id });
  const label = (
    <>
      {tip.text}
      {tip.externalHref ? (
        <AqLinkExternal01 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      ) : (
        <AqArrowRight
          className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      )}
    </>
  );

  let link: React.ReactNode;
  if (tip.href) {
    link = (
      <Link href={tip.href} onClick={track} className={LINK_CLASSES}>
        {label}
      </Link>
    );
  } else if (tip.externalHref) {
    link = (
      <a
        href={tip.externalHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          track();
          trackEvent("app_link_opened", { destination: "beacon", source: "home_tip" });
        }}
        className={LINK_CLASSES}
      >
        {label}
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    );
  } else {
    const section = tip.section;
    link = (
      <button
        type="button"
        onClick={() => {
          track();
          if (section) onSection(section);
        }}
        className={LINK_CLASSES}
      >
        {label}
      </button>
    );
  }

  return (
    <div
      data-tour="home-tip"
      onMouseEnter={() => {
        hoveredRef.current = true;
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
      }}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) focusedRef.current = false;
      }}
      className="relative flex h-full min-h-28 flex-col justify-between overflow-hidden rounded-xl border border-primary/15 bg-primary/[0.03] p-4 shadow-sm transition-colors hover:border-primary/30 sm:p-5"
    >
      {canRotate && (
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className="absolute right-4 top-4 h-5 w-5 -rotate-90 sm:right-5 sm:top-5"
        >
          <circle cx="10" cy="10" r={RING_RADIUS} fill="none" strokeWidth="2" className="stroke-primary/20" />
          <circle
            ref={arcRef}
            cx="10"
            cy="10"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            className="stroke-primary"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE}
          />
        </svg>
      )}
      <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-primary">
        <AqLightbulb02 className="h-4 w-4" aria-hidden="true" />
        Try this in Vertex
      </div>
      {/* No aria-live: announcing a new tip every few seconds would talk over everything else */}
      <p
        className={`text-base font-medium text-foreground transition-opacity duration-200 motion-reduce:transition-none ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      >
        {link}
      </p>
    </div>
  );
};

export default HomeTip;
