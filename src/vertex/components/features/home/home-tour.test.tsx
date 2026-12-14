import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomeTour from "./home-tour";
import { trackEvent } from "@/lib/track";

vi.mock("@/lib/track", () => ({ trackEvent: vi.fn() }));

/** jsdom lays nothing out, so give the elements the tour should find a size. */
const addTarget = (attributes: Record<string, string>, size = { width: 200, height: 80 }, top = 100) => {
  const element = document.createElement("div");
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  element.getBoundingClientRect = () =>
    ({ top, left: 100, bottom: top + size.height, right: 100 + size.width, ...size, x: 100, y: top, toJSON: () => ({}) }) as DOMRect;
  element.scrollIntoView = vi.fn();
  document.body.appendChild(element);
  return element;
};

describe("HomeTour", () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    // Unmount the portal before removing the targets around it
    cleanup();
    document.body.innerHTML = "";
    vi.clearAllMocks();
  });

  it("only visits what is on screen, in page order", async () => {
    addTarget({ "data-tour": "home-jump" });
    addTarget({ "data-tour": "home-status" });
    // A sidebar hidden on small screens has no size and is skipped
    addTarget({ "data-vertex-secondary-sidebar-container": "" }, { width: 0, height: 0 });
    addTarget({ "data-tour": "help" });

    render(<HomeTour onClose={vi.fn()} />);

    expect(screen.getByRole("dialog")).toHaveTextContent("1 of 3");
    expect(screen.getByRole("heading", { name: "Your devices at a glance" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByRole("heading", { name: "Jump right in" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(screen.getByRole("heading", { name: "Your devices at a glance" })).toBeInTheDocument();
  });

  it("prefers the sidebar to the menu button when both are on screen", () => {
    addTarget({ "data-tour": "app-menu" }, { width: 40, height: 40 }, 10);
    addTarget({ "data-vertex-secondary-sidebar-container": "" }, { width: 256, height: 800 }, 60);

    render(<HomeTour onClose={vi.fn()} />);
    expect(screen.getByRole("dialog")).toHaveTextContent("1 of 1");
    // The highlight sits 6px outside the sidebar, not around the menu button
    const highlight = document.querySelector<HTMLElement>("[data-testid='home-tour'] .ring-2");
    expect(highlight?.style.top).toBe("54px");
    expect(highlight?.style.height).toBe("812px");
  });

  it("falls back to the menu button when the sidebar is hidden", () => {
    addTarget({ "data-vertex-secondary-sidebar-container": "" }, { width: 0, height: 0 });
    addTarget({ "data-tour": "app-menu" });

    render(<HomeTour onClose={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Every page in this workspace" })).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("On a small screen, the cards on Home lead to everything else.");
  });

  it("records a finished tour", async () => {
    const onClose = vi.fn();
    addTarget({ "data-tour": "home-status" });
    addTarget({ "data-tour": "help" });

    render(<HomeTour onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: /next/i }));
    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith("home_tour_closed", { completed: true, steps_seen: 2, step_count: 2 });
  });

  it("closes with Escape without counting as finished", async () => {
    const onClose = vi.fn();
    addTarget({ "data-tour": "home-status" });
    addTarget({ "data-tour": "help" });

    render(<HomeTour onClose={onClose} />);
    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith("home_tour_closed", { completed: false, steps_seen: 1, step_count: 2 });
  });

  it("closes on a click anywhere off the card without counting as finished", async () => {
    const onClose = vi.fn();
    addTarget({ "data-tour": "home-status" });
    addTarget({ "data-tour": "help" });

    render(<HomeTour onClose={onClose} />);
    await userEvent.click(screen.getByTestId("home-tour"));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith("home_tour_closed", { completed: false, steps_seen: 1, step_count: 2 });
  });

  it("stays open on clicks inside the card", async () => {
    const onClose = vi.fn();
    addTarget({ "data-tour": "home-status" });
    addTarget({ "data-tour": "help" });

    render(<HomeTour onClose={onClose} />);
    await userEvent.click(screen.getByRole("heading", { name: "Your devices at a glance" }));
    await userEvent.click(screen.getByRole("button", { name: /next/i }));

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Stuck? Tell us" })).toBeInTheDocument();
  });

  it("stays open when a press starts in the card and ends off it", async () => {
    const onClose = vi.fn();
    addTarget({ "data-tour": "home-status" });

    render(<HomeTour onClose={onClose} />);
    const overlay = screen.getByTestId("home-tour");
    // Selecting text in the card and letting go outside it: the browser sends the click to the overlay
    await userEvent.pointer([
      { keys: "[MouseLeft>]", target: screen.getByRole("heading", { name: "Your devices at a glance" }) },
      { target: overlay },
      { keys: "[/MouseLeft]", target: overlay },
    ]);

    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open when a press starts off the card and ends in it", async () => {
    const onClose = vi.fn();
    addTarget({ "data-tour": "home-status" });

    render(<HomeTour onClose={onClose} />);
    const overlay = screen.getByTestId("home-tour");
    const heading = screen.getByRole("heading", { name: "Your devices at a glance" });
    // The browser sends this click to the overlay too, as it holds both ends of the press
    await userEvent.pointer([
      { keys: "[MouseLeft>]", target: overlay },
      { target: heading },
      { keys: "[/MouseLeft]", target: heading },
    ]);

    expect(onClose).not.toHaveBeenCalled();
  });

  it("gives focus back to what opened it", async () => {
    addTarget({ "data-tour": "home-status" });
    const opener = document.createElement("button");
    opener.textContent = "Show me around";
    document.body.appendChild(opener);
    opener.focus();

    const { unmount } = render(<HomeTour onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();

    unmount();
    expect(opener).toHaveFocus();
  });

  it("closes straight away when there is nothing to show", () => {
    const onClose = vi.fn();
    render(<HomeTour onClose={onClose} />);
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
