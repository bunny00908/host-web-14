const SENSITIVE_KEY_PATTERNS = [
  /token/i,
  /secret/i,
  /password/i,
  /key/i,
  /auth/i,
  /api_hash/i,
  /private/i,
  /credential/i,
];

// Patterns inside text logs (e.g. "BOT_TOKEN=123456:ABC-DEF", "Bearer ...", Telegram bot tokens)
const SENSITIVE_VALUE_REGEXES = [
  // Telegram Bot Token pattern: 123456789:ABCdefGHIjklMNOpqrsTUVwxyz
  /\b[0-9]{8,11}:[a-zA-Z0-9_-]{35}\b/g,
  // Generic token / secret assignments: KEY=value
  /(?:BOT_TOKEN|API_KEY|API_HASH|SECRET_KEY|DATABASE_URL|PASSWORD|TOKEN)\s*[:=]\s*(['"]?)([^\s'"\n]+)\1/gi,
  // Bearer tokens
  /Bearer\s+[a-zA-Z0-9_\-\.]{20,}/gi,
];

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

export function maskSecret(val: string): string {
  if (!val || val.length <= 6) {
    return '******';
  }
  const start = val.slice(0, 3);
  const end = val.slice(-3);
  return `${start}••••••${end}`;
}

export function maskEnvObject(env: Record<string, string>): Record<string, string> {
  const masked: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) {
    if (isSensitiveKey(k)) {
      masked[k] = maskSecret(v);
    } else {
      masked[k] = v;
    }
  }
  return masked;
}

export function maskLogText(text: string, knownSecrets: string[] = []): string {
  if (!text) return '';
  let result = text;

  // Mask known project secrets
  for (const secret of knownSecrets) {
    if (secret && secret.length >= 4) {
      const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      result = result.replace(new RegExp(escaped, 'g'), maskSecret(secret));
    }
  }

  // Mask Telegram bot tokens
  result = result.replace(/\b([0-9]{8,11}:)([a-zA-Z0-9_-]{35})\b/g, '$1•••••••••••••••••••••••••••••••••••');

  // Mask KEY=VALUE lines
  result = result.replace(
    /(BOT_TOKEN|API_KEY|API_HASH|SECRET_KEY|DATABASE_URL|PASSWORD|TOKEN)\s*[:=]\s*(['"]?)([^\s'"\n]+)\2/gi,
    (match, key, quote, val) => {
      return `${key}=${quote}${maskSecret(val)}${quote}`;
    }
  );

  return result;
}
