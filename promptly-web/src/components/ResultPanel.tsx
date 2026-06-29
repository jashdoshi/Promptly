/**
 * Optimized prompt and read-only metrics display.
 */

import type { ResultResponse } from '../lib/types';
import { log } from '../lib/logger';
import { renderMarkdownInline } from '../lib/markdown';
import { useMemo, useState } from 'react';
import { Check, Copy, RotateCw } from 'lucide-react';

interface ResultPanelProps {
  result: ResultResponse;
  onProcessAnother: () => void;
}

async function copyToClipboard(text: string): Promise<boolean> {
  // Clipboard APIs are strict on mobile: they often require HTTPS (secure context),
  // and can fail on LAN/http dev URLs. Try the modern API first, then fall back.
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy path.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function openProvider(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function formatSeconds(ms: number): string {
  if (!Number.isFinite(ms)) {
    return '0.00';
  }
  return (ms / 1000).toFixed(2);
}

type PromptBlock =
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] };

type PromptSection = {
  title: string | null;
  blocks: PromptBlock[];
};

function parsePromptSections(input: string): PromptSection[] {
  const text = (input ?? '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return [{ title: null, blocks: [] }];
  }

  const lines = text.split('\n');
  const sections: PromptSection[] = [{ title: null, blocks: [] }];

  let paragraphBuffer: string[] = [];
  let ulBuffer: string[] | null = null;
  let olBuffer: string[] | null = null;

  function flushParagraph() {
    const joined = paragraphBuffer.join(' ').trim();
    if (joined) {
      sections[sections.length - 1].blocks.push({ kind: 'p', text: joined });
    }
    paragraphBuffer = [];
  }

  function flushLists() {
    if (ulBuffer && ulBuffer.length > 0) {
      sections[sections.length - 1].blocks.push({ kind: 'ul', items: ulBuffer });
    }
    if (olBuffer && olBuffer.length > 0) {
      sections[sections.length - 1].blocks.push({ kind: 'ol', items: olBuffer });
    }
    ulBuffer = null;
    olBuffer = null;
  }

  function startSection(title: string) {
    flushParagraph();
    flushLists();
    sections.push({ title, blocks: [] });
  }

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      flushLists();
      continue;
    }

    // Heading patterns:
    // - "Context:" (standalone)
    // - "**Context:** something" (inline heading + content)
    // - "Context: something" (inline heading + content)
    const headingMatch =
      trimmed.match(/^(?:\*\*)?([A-Za-z][A-Za-z0-9 /&_-]{1,48})(?:\*\*)?:\s*(.*)$/);
    if (headingMatch) {
      const label = headingMatch[1].trim();
      const rest = headingMatch[2] ?? '';
      startSection(`${label}:`);
      if (rest.trim()) {
        paragraphBuffer.push(rest.trim());
      }
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      flushParagraph();
      if (olBuffer) {
        flushLists();
      }
      if (!ulBuffer) ulBuffer = [];
      ulBuffer.push(bulletMatch[1].trim());
      continue;
    }

    const orderedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (orderedMatch) {
      flushParagraph();
      if (ulBuffer) {
        flushLists();
      }
      if (!olBuffer) olBuffer = [];
      olBuffer.push(orderedMatch[2].trim());
      continue;
    }

    paragraphBuffer.push(trimmed);
  }

  flushParagraph();
  flushLists();

  // Drop a leading empty section if we never used it.
  if (sections.length > 1 && sections[0].blocks.length === 0 && sections[0].title === null) {
    sections.shift();
  }

  return sections;
}

function RenderPrompt({ text }: { text: string }) {
  const sections = useMemo(() => parsePromptSections(text), [text]);

  return (
    <div className="space-y-6">
      {sections.map((section, idx) => (
        <section key={idx} className="space-y-3">
          {section.title ? (
            <h3 className="text-sm font-semibold leading-6 text-brand-gray-light">
              {section.title}
            </h3>
          ) : null}

          {section.blocks.map((block, blockIdx) => {
            if (block.kind === 'p') {
              return (
                <p
                  key={blockIdx}
                  className="text-sm leading-7 text-brand-gray-light/90"
                >
                  {renderMarkdownInline(block.text)}
                </p>
              );
            }

            if (block.kind === 'ul') {
              return (
                <ul key={blockIdx} className="ml-5 list-disc space-y-2 text-sm leading-7 text-brand-gray-light/90">
                  {block.items.map((item, itemIdx) => (
                    <li key={itemIdx} className="break-words">
                      {renderMarkdownInline(item)}
                    </li>
                  ))}
                </ul>
              );
            }

            if (block.kind === 'ol') {
              return (
                <ol key={blockIdx} className="ml-5 list-decimal space-y-2 text-sm leading-7 text-brand-gray-light/90">
                  {block.items.map((item, itemIdx) => (
                    <li key={itemIdx} className="break-words">
                      {renderMarkdownInline(item)}
                    </li>
                  ))}
                </ol>
              );
            }

            return null;
          })}
        </section>
      ))}
    </div>
  );
}

type LLMProviderId = 'chatgpt' | 'perplexity' | 'claude' | 'gemini' | 'grok';

interface LLMProvider {
  id: LLMProviderId;
  name: string;
  icon: string;
  iconType: 'url';
  urlTemplate?: string;
  requiresCopy: boolean;
  brandColor: string;
  description: string;
}

const LLM_PROVIDERS: LLMProvider[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    // Served from `promptly-web/public/provider-icons/` to avoid CORS/blocked network fetches.
    icon: '/provider-icons/openai.svg',
    iconType: 'url',
    urlTemplate: 'https://chat.openai.com/?q={prompt}',
    requiresCopy: false,
    brandColor: '#10A37F',
    description: 'Open ChatGPT with pre-filled prompt',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    icon: '/provider-icons/perplexity.svg',
    iconType: 'url',
    urlTemplate: 'https://www.perplexity.ai/?q={prompt}',
    requiresCopy: false,
    brandColor: '#1FB6FF',
    description: 'Open Perplexity with pre-filled prompt',
  },
  {
    id: 'claude',
    name: 'Claude',
    icon: '/provider-icons/claude.svg',
    iconType: 'url',
    urlTemplate: 'https://claude.ai/new?q={prompt}',
    requiresCopy: false,
    brandColor: '#CC785C',
    description: 'Open Claude with pre-filled prompt',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    icon: '/provider-icons/gemini.svg',
    iconType: 'url',
    // Best-effort prefill. If Gemini ignores this, the user can still paste from Copy.
    urlTemplate: 'https://gemini.google.com/app?q={prompt}',
    requiresCopy: true,
    brandColor: '#4285F4',
    description: 'Copy prompt and open Gemini (Google)',
  },
  {
    id: 'grok',
    name: 'Grok',
    icon: '/provider-icons/grok.svg',
    iconType: 'url',
    urlTemplate: 'https://grok.com/?q={prompt}',
    requiresCopy: false,
    brandColor: '#FFFFFF',
    description: 'Open Grok with pre-filled prompt',
  },
];

function ProviderIcon({
  providerId,
  label,
  iconUrl,
  brandColor,
}: {
  providerId: string;
  label: string;
  iconUrl: string;
  brandColor?: string;
}) {
  const [failed, setFailed] = useState(false);
  const fallbackText = useMemo(() => {
    // Simple, deterministic fallback: first letter.
    return (label.trim()[0] ?? '?').toUpperCase();
  }, [label]);

  if (failed) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-zinc-200/10 text-[10px] font-semibold text-brand-gray-light"
        title={label}
      >
        {fallbackText}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-4 w-4 items-center justify-center rounded-sm"
      style={{
        // Provide a subtle brand-tinted background behind icons that have transparency.
        backgroundColor: brandColor ? `${brandColor}22` : undefined,
      }}
      title={label}
    >
      <img
        src={iconUrl}
        alt=""
        className="h-4 w-4 rounded-sm"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          // Do not spam logs; this only flips once per provider icon instance.
          log.warn('provider.icon.load_failed', { provider: providerId });
          setFailed(true);
        }}
      />
    </span>
  );
}

function resolveProviderUrl(provider: LLMProvider, prompt: string): string {
  const encoded = encodeURIComponent(prompt);
  if (provider.urlTemplate) {
    return provider.urlTemplate.replace('{prompt}', encoded);
  }
  switch (provider.id) {
    case 'chatgpt':
      return 'https://chat.openai.com/';
    case 'claude':
      return 'https://claude.ai/new';
    case 'gemini':
      return 'https://gemini.google.com/';
    default:
      return 'https://example.com/';
  }
}

export default function ResultPanel({ result, onProcessAnother }: ResultPanelProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  return (
    // Constrain the panel height so the prompt itself can scroll without making the whole page scroll.
    <section className="w-full h-full min-h-0 rounded-2xl border border-brand-border bg-brand-surface/50 p-4 md:p-6 flex flex-col">
      <div className="mb-3 flex items-center justify-between gap-3 shrink-0">
        <h2 className="text-xl font-semibold text-brand-gray-light">Optimized prompt</h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg border border-brand-border bg-brand-black/20 p-2 text-brand-gray-light hover:bg-zinc-200/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
            onClick={() => {
              log.info('result.process_another');
              onProcessAnother();
            }}
            aria-label="Process another"
            title="Process another"
          >
            <RotateCw className="h-4 w-4" />
          </button>

          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-purple px-4 py-2 text-sm font-semibold text-white hover:bg-brand-purple/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
            onClick={() => {
              void copyToClipboard(result.optimized_prompt).then((ok) => {
                log.info('result.copy', { ok });
                if (ok) {
                  setCopyState('copied');
                  window.setTimeout(() => setCopyState('idle'), 1400);
                } else {
                  setCopyState('failed');
                  window.setTimeout(() => setCopyState('idle'), 1600);
                }
              });
            }}
          >
            {copyState === 'copied' ? (
              <>
                <Check className="h-4 w-4" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mb-4 min-h-0 flex-1 overflow-y-auto rounded-lg border border-brand-border bg-brand-black p-4 pr-3">
        <RenderPrompt text={result.optimized_prompt} />
      </div>

      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand-gray">
        <span>Processing time: {formatSeconds(result.metrics.processing_time_ms)} s</span>
        <span aria-hidden="true">·</span>
        <span>Word delta: {result.metrics.word_count_delta}</span>
      </div>

      <div className="mb-4 grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {LLM_PROVIDERS.map((provider) => (
          <button
            key={provider.id}
            type="button"
            className="flex items-center gap-2 rounded-lg border border-brand-border px-3 py-2 text-xs text-brand-gray-light/90 hover:text-brand-gray-light hover:bg-zinc-200/10"
            onClick={() => {
              const url = resolveProviderUrl(provider, result.optimized_prompt);
              if (provider.requiresCopy) {
                void copyToClipboard(result.optimized_prompt).then((ok) => {
                  log.info('provider.open', { provider: provider.id, requires_copy: true, copy_ok: ok });
                  if (!ok) {
                    log.warn('clipboard.copy_failed', { provider: provider.id });
                  }
                  openProvider(url);
                });
                return;
              }
              log.info('provider.open', { provider: provider.id, requires_copy: false });
              openProvider(url);
            }}
            title={provider.description}
          >
            <ProviderIcon
              providerId={provider.id}
              label={provider.name}
              iconUrl={provider.icon}
              brandColor={provider.brandColor}
            />
            <span className="truncate">{provider.name}</span>
          </button>
        ))}
      </div>

    </section>
  );
}
