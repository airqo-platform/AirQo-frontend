type SanitizedErrorLog = {
  code?: string | number;
  message?: string;
  method?: string;
  name?: string;
  status?: number;
  statusText?: string;
};

const redactSensitiveMatch = (
  _match: string,
  keyQuote: string,
  label: string,
  separator: string,
  sensitiveValue: string
): string => {
  const openingQuote = sensitiveValue.match(/^(\\*)(["'])/);
  const closingQuote = sensitiveValue.match(/(\\*)(["'])$/);
  const isQuotedValue =
    openingQuote && closingQuote && openingQuote[2] === closingQuote[2];

  const redactedValue =
    isQuotedValue && keyQuote
      ? `${openingQuote[0]}[REDACTED]${closingQuote[0]}`
      : '[REDACTED]';

  return `${keyQuote}${label}${keyQuote}${separator}${redactedValue}`;
};

const redactQuotedAuthorizationMatch = (
  _match: string,
  keyQuote: string,
  label: string,
  separator: string,
  valueQuote: string
): string =>
  `${keyQuote}${label}${keyQuote}${separator}${valueQuote}[REDACTED]${valueQuote}`;

const sanitizeSensitiveText = (value: string): string =>
  value
    .replace(
      /((?:\\)*["']?)(authorization)\1(\s*[:=]\s*)((?:\\)*["'])([^"']*)\4/gi,
      redactQuotedAuthorizationMatch
    )
    .replace(
      /((?:\\)*["']?)(authorization)\1(\s*[:=]\s*)(?!(?:\\)*["'])((?:[A-Za-z][A-Za-z0-9_-]*[ \t]+)?[^\s,;]+)/gi,
      redactSensitiveMatch
    )
    .replace(
      /(["']?)(\b(?:access[_-]?token|refresh[_-]?token|id[_-]?token|password|secret)\b)\1(\s*[:=]\s*)("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;]+)/gi,
      redactSensitiveMatch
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
