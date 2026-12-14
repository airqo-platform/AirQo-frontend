import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomeTip from "./home-tip";
import type { HomeTip as HomeTipItem } from "./home-features";

vi.mock("@/lib/track", () => ({ trackEvent: vi.fn() }));

const TIPS: HomeTipItem[] = [
  { id: "one", text: "First tip", href: "/one" },
  { id: "two", text: "Second tip", href: "/two" },
  { id: "three", text: "Third tip", href: "/three" },
];

/** A prefers-reduced-motion query whose answer the test can change later. */
const mockReducedMotion = (reduce: boolean) => {
  let onChange: (() => void) | undefined;
  const media = {
    matches: reduce,
    addEventListener: (_: string, listener: () => void) => {
      onChange = listener;
    },
    removeEventListener: vi.fn(),
  };
  window.matchMedia = vi.fn().mockReturnValue(media) as unknown as typeof window.matchMedia;
  return (next: boolean) => {
    media.matches = next;
    act(() => onChange?.());
  };
};

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const tipText = () => screen.getByRole("link").textContent;
const isShowing = () => screen.getByRole("link").closest("p")?.classList.contains("opacity-100");
const container = () => document.querySelector<HTMLElement>('[data-tour="home-tip"]')!;
/** The progress ring; the lightbulb icon is an svg too. */
const ring = () => container().querySelector("circle");

describe("HomeTip", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout", "Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("moves on to the next tip after a while", () => {
    mockReducedMotion(false);
    render(<HomeTip tips={TIPS} onSection={vi.fn()} />);

    expect(tipText()).toBe("First tip");
    advance(7500);
    expect(tipText()).toBe("Second tip");
    expect(isShowing()).toBe(true);
  });

  it("brings back a tip reached for mid-fade, and changes it only after the pointer leaves", () => {
    mockReducedMotion(false);
    render(<HomeTip tips={TIPS} onSection={vi.fn()} />);

    advance(7050);
    expect(isShowing()).toBe(false);

    fireEvent.mouseEnter(container());
    advance(2000);
    expect(tipText()).toBe("First tip");
    expect(isShowing()).toBe(true);

    fireEvent.mouseLeave(container());
    advance(500);
    expect(tipText()).toBe("Second tip");
  });

  it("stays put while focused, even after the pointer has come and gone", () => {
    mockReducedMotion(false);
    render(<HomeTip tips={TIPS} onSection={vi.fn()} />);

    act(() => screen.getByRole("link").focus());
    fireEvent.mouseEnter(container());
    fireEvent.mouseLeave(container());
    advance(10000);
    expect(tipText()).toBe("First tip");

    act(() => screen.getByRole("link").blur());
    advance(7500);
    expect(tipText()).toBe("Second tip");
  });

  it("stops, with the tip showing and no ring, as soon as reduced motion is turned on", () => {
    const setReducedMotion = mockReducedMotion(false);
    render(<HomeTip tips={TIPS} onSection={vi.fn()} />);
    expect(ring()).not.toBeNull();

    advance(7050);
    expect(isShowing()).toBe(false);

    setReducedMotion(true);
    expect(isShowing()).toBe(true);
    expect(ring()).toBeNull();

    advance(20000);
    expect(tipText()).toBe("First tip");
  });

  it("never moves with reduced motion on from the start", () => {
    mockReducedMotion(true);
    render(<HomeTip tips={TIPS} onSection={vi.fn()} />);

    advance(20000);
    expect(tipText()).toBe("First tip");
    expect(ring()).toBeNull();
  });
});
