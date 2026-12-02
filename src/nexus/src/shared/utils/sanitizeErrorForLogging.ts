type SanitizedErrorLog = {
  code?: string | number;
  message?: string;
  method?: string;
  name?: string;
  status?: number;
  statusText?: string;
};

const SENSITIVE_LABEL_PATTERN =
  /^(?:authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|password|secret)$/i;

type SanitizedStructuredValue = {
  value: unknown;
  changed: boolean;
};

const redactSensitiveMatch = (
  _match: string,
  keyPrefix: string,
  label: string,
  keySuffix: string,
  separator: string,
  sensitiveValue: string
): string => {
  const hasQuotedValue =
    /^"(?:\\.|[^"\\])*"$/.test(sensitiveValue) ||
    /^'(?:\\.|[^'\\])*'$/.test(sensitiveValue);
  const redactedValue =
    hasQuotedValue && (keyPrefix || keySuffix)
      ? `${sensitiveValue[0]}[REDACTED]${sensitiveValue[sensitiveValue.length - 1]}`
      : '[REDACTED]';

  return `${keyPrefix}${label}${keySuffix}${separator}${redactedValue}`;
};

const redactQuotedAuthorizationMatch = (
  _match: string,
  keyPrefix: string,
  label: string,
  keySuffix: string,
  separator: string,
  valueQuote: string
): string =>
  `${keyPrefix}${label}${keySuffix}${separator}${valueQuote}[REDACTED]${valueQuote}`;

const redactUnquotedDigestMatch = (
  _match: string,
  keyPrefix: string,
  label: string,
  keySuffix: string,
  separator: string
): string => `${keyPrefix}${label}${keySuffix}${separator}[REDACTED]`;

function sanitizeSensitiveText(value: string, depth = 0): string {
  const structuredText = sanitizeStructuredText(value, depth);
  return structuredText === undefined
    ? sanitizePlainText(value)
    : structuredText;
}

function sanitizeStructuredText(
  value: string,
  depth: number
): string | undefined {
  if (depth > 4) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    const sanitized = sanitizeStructuredValue(parsed, depth + 1);
    return sanitized.changed ? JSON.stringify(sanitized.value) : undefined;
  } catch {
    return undefined;
  }
}

function sanitizeStructuredValue(
  value: unknown,
  depth: number
): SanitizedStructuredValue {
  if (depth > 16) {
    return { value: '[REDACTED]', changed: true };
  }

  if (typeof value === 'string') {
    const sanitized = sanitizeSensitiveText(value, depth);
    return { value: sanitized, changed: sanitized !== value };
  }

  if (Array.isArray(value)) {
    const entries = value.map(item => sanitizeStructuredValue(item, depth + 1));
    return {
      value: entries.map(entry => entry.value),
      changed: entries.some(entry => entry.changed),
    };
  }

  if (value && typeof value === 'object') {
    let changed = false;
    const entries = Object.entries(value).map(([key, item]) => {
      if (SENSITIVE_LABEL_PATTERN.test(key)) {
        changed = changed || item !== '[REDACTED]';
        return [key, '[REDACTED]'];
      }

      const sanitized = sanitizeStructuredValue(item, depth + 1);
      changed = changed || sanitized.changed;
      return [key, sanitized.value];
    });

    return {
      value: Object.fromEntries(entries),
      changed,
    };
  }

  return { value, changed: false };
}

function sanitizePlainText(value: string): string {
  return value
    .replace(
      /((?:\\)*["']?)(authorization)((?:\\)*["']?)(\s*[:=]\s*)((?:\\)*["'])(?:\\.|[^\\])*?\5/gi,
      redactQuotedAuthorizationMatch
    )
    .replace(
      /((?:\\)*["']?)(authorization)((?:\\)*["']?)(\s*[:=]\s*)Digest\b[^\r\n]*/gi,
      redactUnquotedDigestMatch
    )
    .replace(
      /((?:\\)*["']?)(authorization)((?:\\)*["']?)(\s*[:=]\s*)(?!(?:\\)*["'])(?:[A-Za-z][A-Za-z0-9_-]*[ \t]+)?[^\s,;]+/gi,
      redactSensitiveMatch
    )
    .replace(
      /((?:\\)*["']?)(authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|password|secret)((?:\\)*["']?)(\s*[:=]\s*)("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;]+)/gi,
      redactSensitiveMatch
    )
    .replace(/\b(Bearer|JWT)\s+[^\s,;]+/gi, '$1 [REDACTED]');
}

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
