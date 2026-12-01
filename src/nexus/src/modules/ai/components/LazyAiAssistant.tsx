'use client';

import dynamic from 'next/dynamic';
import { useAiAssistantContext } from '../context/ai-assistant-provider';

const AiAssistant = dynamic(
  () => import('./AiAssistant').then(module => module.AiAssistant),
  { ssr: false, loading: () => null }
);

/** Keep the assistant bundle off application routes when the feature is disabled. */
export const LazyAiAssistant = () => {
  const { isEnabled } = useAiAssistantContext();

  return isEnabled ? <AiAssistant /> : null;
};
