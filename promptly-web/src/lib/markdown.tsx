/**
 * Minimal, safe markdown renderer for Promptly outputs.
 *
 * Constraints:
 * - No additional dependencies.
 * - No raw HTML support (prevents XSS).
 * - Supports a small subset: inline code, bold, italic.
 */

import type { ReactNode } from 'react';

type Token =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; value: Token[] }
  | { type: 'em'; value: Token[] };

function tokenizeInline(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Inline code: `code`
    if (ch === '`') {
      const end = input.indexOf('`', i + 1);
      if (end !== -1) {
        tokens.push({ type: 'code', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Bold: **text**
    if (ch === '*' && input[i + 1] === '*') {
      const end = input.indexOf('**', i + 2);
      if (end !== -1) {
        tokens.push({ type: 'strong', value: tokenizeInline(input.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    // Italic: *text*
    if (ch === '*') {
      const end = input.indexOf('*', i + 1);
      if (end !== -1) {
        tokens.push({ type: 'em', value: tokenizeInline(input.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    // Plain text: consume until next special char.
    let next = input.length;
    const nextTick = input.indexOf('`', i);
    if (nextTick !== -1) next = Math.min(next, nextTick);
    const nextStar = input.indexOf('*', i);
    if (nextStar !== -1) next = Math.min(next, nextStar);

    if (next === i) {
      tokens.push({ type: 'text', value: ch });
      i += 1;
      continue;
    }

    tokens.push({ type: 'text', value: input.slice(i, next) });
    i = next;
  }

  return tokens;
}

function renderTokens(tokens: Token[], keyPrefix: string): ReactNode[] {
  return tokens.map((t, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (t.type === 'text') return t.value;
    if (t.type === 'code') {
      return (
        <code key={key} className="rounded bg-zinc-200/10 px-1 py-0.5">
          {t.value}
        </code>
      );
    }
    if (t.type === 'strong') return <strong key={key}>{renderTokens(t.value, key)}</strong>;
    if (t.type === 'em') return <em key={key}>{renderTokens(t.value, key)}</em>;
    return null;
  });
}

export function renderMarkdownInline(input: string): ReactNode[] {
  return renderTokens(tokenizeInline(input), 'md');
}
