type SanitizedErrorLog = {
  code?: string | number;
  message?: string;
  method?: string;
  name?: string;
  status?: number;
  statusText?: string;
};

const sanitizeSensitiveText = (value: string): string =>
  value
    .replace(
      /(\b(?:authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|password|secret)\b\s*[:=]\s*)(?:"[^"]*"|'[^']*'|(?:Bearer|JWT)\s+[^\s,;]+|[^\s,;]+)/gi,
      '$1[REDACTED]'
    )
    .replace(/\b(Bearer|JWT)\s+[^\s,;]+/gi, '$1 [REDACTED]');

export const sanitizeErrorForLogging = (error: unknown): SanitizedErrorLog => {
  if (!error || typeof error !== 'object') {
    return {
      message: sanitizeSensitiveText(String(error)),
    };
  }

  const candidate = error as {
    code?: unknown;
    message?: unknown;
    name?: unknown;
    response?: {
      status?: unknown;
      statusText?: unknown;
    };
    config?: {
      method?: unknown;
    };
    status?: unknown;
  };

  const status =
    typeof candidate.status === 'number'
      ? candidate.status
      : typeof candidate.response?.status === 'number'
        ? candidate.response.status
        : undefined;

  return {
    code:
      typeof candidate.code === 'string' || typeof candidate.code === 'number'
        ? candidate.code
        : undefined,
    message:
      typeof candidate.message === 'string'
        ? sanitizeSensitiveText(candidate.message)
        : undefined,
    method:
      typeof candidate.config?.method === 'string'
        ? candidate.config.method.toUpperCase()
        : undefined,
    name: typeof candidate.name === 'string' ? candidate.name : undefined,
    status,
    statusText:
      typeof candidate.response?.statusText === 'string'
        ? candidate.response.statusText
        : undefined,
  };
};
