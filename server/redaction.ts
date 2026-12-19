import type { RedactionResult } from './types.ts';

interface SecretPattern {
  category: string;
  regex: RegExp;
  replacement: string;
}

const SECRET_PATTERNS: SecretPattern[] = [
  {
    category: 'Private Key',
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g,
    replacement: '[REDACTED:PRIVATE_KEY]',
  },
  {
    category: 'API Key',
    regex: /\b(?:sk-[a-zA-Z0-9_-]{16,}|gsk_[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[a-zA-Z0-9]{20,}|xox[baprs]-[a-zA-Z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g,
    replacement: '[REDACTED:API_KEY]',
  },
  {
    category: 'JWT / Bearer Token',
    regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
    replacement: 'Bearer [REDACTED:TOKEN]',
  },
  {
    category: 'JWT / Bearer Token',
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replacement: '[REDACTED:JWT]',
  },
  {
    category: 'Database Credentials',
    regex: /\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/([^:\s]+):([^@\s]+)@/gi,
    replacement: '$1://$2:[REDACTED:PASSWORD]@',
  },
  {
    category: 'Password / Secret Assignment',
    regex: /(["']?(?:password|passwd|pwd|secret|client_secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)["']?\s*[:=]\s*["']?)([^\s"',;}\]]{4,})/gi,
    replacement: '$1[REDACTED:SECRET]',
  },
];

export function redactSecrets(input: string): RedactionResult {
  if (!input) {
    return {
      redactedText: '',
      summary: { totalRedacted: 0, categories: {} },
    };
  }

  let output = input;
  let totalRedacted = 0;
  const categories: Record<string, number> = {};

  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern.regex, (match, ...args) => {
      // Skip double-counting already redacted placeholders
      if (match.includes('[REDACTED:')) {
        return match;
      }
      totalRedacted += 1;
      categories[pattern.category] = (categories[pattern.category] || 0) + 1;

      if (pattern.replacement.includes('$1') && pattern.replacement.includes('$2')) {
        return pattern.replacement
          .replace('$1', String(args[0] ?? ''))
          .replace('$2', String(args[1] ?? ''));
      }
      if (pattern.replacement.includes('$1')) {
        return pattern.replacement.replace('$1', String(args[0] ?? ''));
      }
      return pattern.replacement;
    });
  }

  return {
    redactedText: output,
    summary: {
      totalRedacted,
      categories,
    },
  };
}
