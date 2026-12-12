"use client";

import React from "react";
import Link from "next/link";
import {
  AqActivityHeart,
  AqArrowRight,
  AqLinkExternal01,
  AqLock01,
  AqPlayCircle,
} from "@airqo/icons-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/track";
import type { RecentPage } from "@/core/hooks/useRecentlyVisited";
import { getFeatureGridClass, type HomeFeature } from "./home-features";

export const SectionTitle = ({
  id,
  children,
  aside,
}: {
  id: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) => (
  <div className="flex flex-wrap items-baseline justify-between gap-2">
    <h2 id={id} className="text-lg font-semibold text-foreground">
      {children}
    </h2>
    {aside}
  </div>
);

export const HomeHeader = ({
  greeting,
  title,
  workspace,
  onStartTour,
}: {
  greeting: string;
  title: string;
  workspace: React.ReactNode;
  onStartTour: () => void;
}) => (
  <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{greeting}</p>
      <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">{title}</h1>
      <p className="max-w-2xl text-sm text-muted-foreground">{workspace}</p>
    </div>
    <button
      type="button"
      onClick={onStartTour}
      data-tour="home-tour-button"
      className="inline-flex shrink-0 items-center gap-2 self-start rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <AqPlayCircle className="h-4 w-4" aria-hidden="true" />
      Show me around
    </button>
  </header>
);

const cardBody = (feature: HomeFeature) => {
  const Icon = feature.icon;
  return (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">{feature.title}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{feature.description}</span>
      </span>
    </>
  );
};

const CARD_CLASSES =
  "group flex h-full w-full items-start gap-4 rounded-lg p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary";

export const FeatureCard = ({
  feature,
  source,
  onAction,
}: {
  feature: HomeFeature;
  source: string;
  onAction: (feature: HomeFeature) => void;
}) => {
  if (feature.lockedReason) {
    const Icon = feature.icon;
    return (
      <div className="flex h-full items-start gap-4 rounded-lg border border-dashed border-gray-300 p-5 dark:border-gray-600">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">{feature.title}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{feature.description}</span>
          <span className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <AqLock01 className="h-3.5 w-3.5" aria-hidden="true" />
            {feature.lockedReason}
          </span>
        </span>
      </div>
    );
  }

  const track = () => trackEvent("home_action_selected", { action: "feature_card", feature: feature.id, source });
  const arrow = (
    <AqArrowRight
      className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
      aria-hidden="true"
    />
  );

  let content: React.ReactNode;
  if (feature.href) {
    content = (
      <Link href={feature.href} onClick={track} className={CARD_CLASSES}>
        {cardBody(feature)}
        {arrow}
      </Link>
    );
  } else if (feature.externalHref) {
    content = (
      <a
        href={feature.externalHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          track();
          trackEvent("app_link_opened", { destination: "nexus", source: `home_${feature.id}` });
        }}
        className={CARD_CLASSES}
      >
        {cardBody(feature)}
        <AqLinkExternal01 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    );
  } else {
    content = (
      <button
        type="button"
        onClick={() => {
          track();
          onAction(feature);
        }}
        className={CARD_CLASSES}
      >
        {cardBody(feature)}
        {arrow}
      </button>
    );
  }

  return <Card className="h-full transition-shadow hover:shadow-md hover:border-primary/40">{content}</Card>;
};

export const FeatureGrid = ({
  features,
  source,
  onAction,
}: {
  features: HomeFeature[];
  source: string;
  onAction: (feature: HomeFeature) => void;
}) => (
  <div className={cn("grid gap-3", getFeatureGridClass(features.length))}>
    {features.map((feature) => (
      <FeatureCard key={feature.id} feature={feature} source={source} onAction={onAction} />
    ))}
  </div>
);

export const RecentPages = ({ pages }: { pages: RecentPage[] }) => (
  <Card
    className={cn(
      "grid divide-y divide-gray-200 overflow-hidden dark:divide-gray-600 sm:divide-x sm:divide-y-0",
      pages.length === 3 && "sm:grid-cols-3",
      pages.length === 2 && "sm:grid-cols-2"
    )}
  >
    {pages.map((page, index) => (
      <Link
        key={page.href}
        href={page.href}
        onClick={() =>
          trackEvent("home_action_selected", { action: "continue_recent", page: page.href, position: index })
        }
        className={cn(
          "group flex items-center justify-between gap-3 p-4 text-sm font-medium text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
          // The latest page is the likeliest one to go back to
          index === 0 ? "bg-primary/[0.04] hover:bg-primary/[0.08]" : "hover:bg-muted"
        )}
      >
        {page.label}
        <AqArrowRight
          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    ))}
  </Card>
);

export const BeaconCard = ({ href }: { href: string }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    data-tour="home-beacon"
    onClick={() => trackEvent("app_link_opened", { destination: "beacon", source: "home_beacon_card" })}
    className="group flex min-h-28 w-full items-center gap-4 rounded-xl border border-primary/15 bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/30 hover:bg-primary/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:p-5"
  >
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
      <AqActivityHeart className="h-5 w-5" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold text-foreground">Device health in Beacon</span>
      <span className="mt-1 block text-sm text-muted-foreground">
        See which devices need attention, why, and what to do about it.
      </span>
    </span>
    <AqLinkExternal01
      className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary"
      aria-hidden="true"
    />
    <span className="sr-only">(opens in a new tab)</span>
  </a>
);
