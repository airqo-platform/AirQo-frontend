"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AqArrowLeft, AqArrowRight, AqXClose } from "@airqo/icons-react";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/track";

export interface TourStep {
  /** A CSS selector; the first visible match is highlighted. */
  target: string;
  /** Tried when nothing matching `target` is visible, e.g. on a phone. */
  fallback?: string;
  /** What to say when the fallback is the one highlighted. */
  fallbackDescription?: string;
  title: string;
  description: string;
}

/**
 * The home tour, in page order, then the parts of the frame people look for. Steps whose
 * target isn't on screen (no recent pages yet, a sidebar hidden on a phone, no admin panel) are
 * left out when the tour starts.
 */
export const HOME_TOUR_STEPS: TourStep[] = [
  {
    target: '[data-tour="home-setup"]',
    title: "Get your workspace set up",
    description: "These steps get your first device sending data. Each one opens what you need right here.",
  },
  {
    target: '[data-tour="home-status"]',
    title: "Your devices at a glance",
    description: "Each card counts devices in one state. Select a card to open the device list filtered to it.",
  },
  {
    target: '[data-tour="home-beacon"]',
    title: "Device health lives in Beacon",
    description:
      "Beacon diagnoses each device and says what to fix. Device, site and cohort pages here also show a short health summary.",
  },
  {
    target: '[data-tour="home-recent"]',
    title: "Pick up where you left off",
    description: "The last pages you opened in Vertex, so you can go straight back.",
  },
  {
    target: '[data-tour="home-jump"]',
    title: "Jump right in",
    description:
      "Shortcuts to the pages people use most. A card with a lock needs a permission your role doesn't have yet.",
  },
  {
    target: '[data-tour="home-admin"]',
    title: "Administration",
    description: "Platform-wide pages for AirQo staff. The Administrative Panel in the main menu has the same list.",
  },
  {
    target: "[data-vertex-secondary-sidebar-container]",
    // The sidebar is hidden on small screens, where the menu button opens the navigation
    fallback: '[data-tour="app-menu"]',
    fallbackDescription:
      "The menu button opens Home, the Administrative Panel and your recent pages. On a small screen, the cards on Home lead to everything else.",
    title: "Every page in this workspace",
    description:
      "The sidebar lists everything you can open in this workspace. The menu button at the top left switches to the Administrative Panel and lists recent pages.",
  },
  {
    target: '[data-tour="workspace-switcher"]',
    title: "Switch workspace",
    description:
      "Move between your personal workspace and the organisations you belong to. Home and the sidebar change to match.",
  },
  {
    target: '[data-tour="help"]',
    title: "Stuck? Tell us",
    description: "Ask a question or report a problem from any page. Come back to this tour with Show me around.",
  },
];

/** Sits above the top bar (z-999), the main menu (z-1000) and dialogs. */
const TOUR_Z_INDEX = 10050;
const MARGIN = 16;
const GAP = 14;

const isVisible = (element: Element) => {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
};

const findVisible = (selector: string): HTMLElement | null =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find(isVisible) ?? null;

const findVisibleTarget = (step: TourStep): HTMLElement | null =>
  findVisible(step.target) ?? (step.fallback ? findVisible(step.fallback) : null);

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export default function HomeTour({ onClose }: { onClose: () => void }) {
  // Fixed for the whole tour, so the step count doesn't change under the reader
  const steps = useMemo(() => HOME_TOUR_STEPS.filter((step) => findVisibleTarget(step)), []);
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [position, setPosition] = useState({ top: MARGIN, left: MARGIN });
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const furthestRef = useRef(0);
  // Where the press behind a click began and where it was let go. The click's own target can't tell:
  // a press that starts on the card and ends off it (or the reverse) clicks the overlay, which holds both.
  const pressStartedOffCardRef = useRef(false);
  const pressEndedOffCardRef = useRef(false);
  const step = steps[index];

  const isOffCard = (target: EventTarget | null) =>
    !(target instanceof Node && cardRef.current?.contains(target));

  // What's under the pointer where it was let go. A touch sends its events to where it started.
  const releasedOn = (event: React.PointerEvent) =>
    document.elementFromPoint?.(event.clientX, event.clientY) ?? event.target;

  const close = React.useCallback(
    (completed: boolean) => {
      trackEvent("home_tour_closed", {
        completed,
        steps_seen: furthestRef.current + 1,
        step_count: steps.length,
      });
      onClose();
    },
    [onClose, steps.length]
  );

  useEffect(() => {
    furthestRef.current = Math.max(furthestRef.current, index);
  }, [index]);

  useEffect(() => {
    if (steps.length === 0) onClose();
  }, [steps.length, onClose]);

  useEffect(() => {
    const sync = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  // Follow the target while the page scrolls, resizes or re-renders under the tour
  useEffect(() => {
    if (!step) return;
    const target = findVisibleTarget(step);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });

    const update = () => setTargetRect(findVisibleTarget(step)?.getBoundingClientRect() ?? null);
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [step]);

  // Below the target when it fits, else above, else at the bottom of the screen
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || viewport.width === 0) return;
    const { width, height } = card.getBoundingClientRect();
    const maxLeft = Math.max(MARGIN, viewport.width - width - MARGIN);
    const maxTop = Math.max(MARGIN, viewport.height - height - MARGIN);

    let top = viewport.height - height - MARGIN;
    let left = (viewport.width - width) / 2;
    if (targetRect) {
      top = targetRect.bottom + GAP;
      if (top + height > viewport.height - MARGIN) top = targetRect.top - GAP - height;
      if (top < MARGIN) {
        // Tall targets (the sidebar): beside them instead
        top = Math.min(Math.max(MARGIN, targetRect.top), maxTop);
        left = targetRect.right + GAP <= maxLeft ? targetRect.right + GAP : targetRect.left;
      } else {
        left = targetRect.left;
      }
    }

    const next = {
      top: Math.min(Math.max(MARGIN, top), maxTop),
      left: Math.min(Math.max(MARGIN, left), maxLeft),
    };
    setPosition((previous) => (previous.top === next.top && previous.left === next.left ? previous : next));
  }, [targetRect, viewport, index]);

  // Runs before focus moves into the card, so it still sees what opened the tour (Show me around),
  // and hands focus back to it however the tour closes
  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    primaryRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(false);
        return;
      }
      if (event.key === "ArrowRight") setIndex((value) => Math.min(value + 1, steps.length - 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(value - 1, 0));
      if (event.key !== "Tab" || !cardRef.current) return;

      // Keep focus inside the tour card
      const focusable = Array.from(cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!cardRef.current.contains(active) || (event.shiftKey && active === first)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, steps.length]);

  if (!step || typeof document === "undefined") return null;

  const isLast = index === steps.length - 1;
  const description =
    step.fallbackDescription && !findVisible(step.target) ? step.fallbackDescription : step.description;

  return createPortal(
    // A click anywhere off the card closes the tour, like the close button. The page underneath
    // doesn't get the click.
    <div
      className="fixed inset-0"
      style={{ zIndex: TOUR_Z_INDEX }}
      data-testid="home-tour"
      onPointerDown={(event) => {
        pressStartedOffCardRef.current = isOffCard(event.target);
      }}
      onPointerUp={(event) => {
        pressEndedOffCardRef.current = isOffCard(releasedOn(event));
      }}
      onClick={(event) => {
        if (pressStartedOffCardRef.current && pressEndedOffCardRef.current && isOffCard(event.target)) {
          close(false);
        }
      }}
    >
      {targetRect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-lg shadow-[0_0_0_9999px_rgb(15_23_42/0.5)] ring-2 ring-primary transition-[top,left,width,height] duration-200 motion-reduce:transition-none"
          style={{
            top: Math.max(0, targetRect.top - 6),
            left: Math.max(0, targetRect.left - 6),
            width: targetRect.width + 12,
            height: targetRect.height + 12,
          }}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-black/45" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-tour-title"
        aria-describedby="home-tour-description"
        className="fixed w-[min(24rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg border border-gray-200 bg-card p-5 shadow-xl dark:border-gray-600"
        style={{ top: position.top, left: position.left }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Vertex tour · {index + 1} of {steps.length}
            </p>
            <h2 id="home-tour-title" className="text-lg font-semibold text-foreground">
              {step.title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close tour"
            onClick={() => close(false)}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <AqXClose className="h-4 w-4" />
          </button>
        </div>
        <p id="home-tour-description" className="mt-2 text-sm text-muted-foreground">
          {description}
        </p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="flex gap-1" aria-hidden="true">
            {steps.map((item, stepIndex) => (
              <span
                key={item.target}
                className={`h-1.5 rounded-full transition-all ${stepIndex === index ? "w-5 bg-primary" : "w-1.5 bg-gray-200 dark:bg-gray-600"}`}
              />
            ))}
          </span>
          <div className="flex gap-2">
            {index > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setIndex((value) => value - 1)}>
                <AqArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                Back
              </Button>
            )}
            <Button
              ref={primaryRef}
              size="sm"
              onClick={() => (isLast ? close(true) : setIndex((value) => value + 1))}
            >
              {isLast ? "Done" : "Next"}
              {!isLast && <AqArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
