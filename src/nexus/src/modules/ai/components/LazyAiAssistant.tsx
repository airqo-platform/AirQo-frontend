'use client';

import dynamic from 'next/dynamic';
import { AqMagicWand01, AqXClose } from '@airqo/icons-react';
import { useAiAssistantContext } from '../context/ai-assistant-provider';

const AiAssistantLoading = () => {
  const { isEnabled, isOpen, close } = useAiAssistantContext();

  if (!isEnabled || !isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Ask AirQo"
      className="fixed inset-1 z-[10001] flex flex-col overflow-hidden rounded-lg border border-border bg-background shadow-2xl md:inset-x-auto md:right-1 md:top-1 md:bottom-1 md:w-[400px]"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
            <AqMagicWand01 className="h-4 w-4 text-foreground" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Ask AirQo</h2>
            <p className="mb-0 text-xs text-muted-foreground">
              Loading assistant
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={close}
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Close assistant"
          title="Close"
        >
          <AqXClose className="h-4 w-4" />
        </button>
      </div>
      <div role="status" aria-live="polite" className="space-y-3 px-4 py-5">
        <span className="sr-only">Loading Ask AirQo assistant</span>
        <div className="h-3 w-4/5 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
        <div className="h-3 w-3/5 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
        <div className="h-3 w-2/5 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
      </div>
    </div>
  );
};

const AiAssistant = dynamic(
  () => import('./AiAssistant').then(module => module.AiAssistant),
  { ssr: false, loading: AiAssistantLoading }
);

/** Keep the assistant bundle off application routes when the feature is disabled. */
export const LazyAiAssistant = () => {
  const { isEnabled } = useAiAssistantContext();

  return isEnabled ? <AiAssistant /> : null;
};
