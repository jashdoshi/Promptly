/**
 * Dashboard workspace UI that preserves the original layout but uses real data.
 */

import { motion } from 'framer-motion';
import { Sparkles, ArrowUp, Image as ImageIcon, Film, Zap, PenLine } from 'lucide-react';
import type { PromptIntent } from '../lib/types';
import { useCallback, useEffect, useMemo, useRef } from 'react';

interface DashboardWorkspaceProps {
  prompt: string;
  intent: PromptIntent;
  useAutoIntent: boolean;
  creating: boolean;
  error: string | null;
  onPromptChange: (value: string) => void;
  onIntentChange: (value: PromptIntent) => void;
  onAutoIntentChange: (value: boolean) => void;
  onCreate: () => void;
  onRequireLogin: () => void;
  isAuthenticated: boolean;
  userFirstName?: string | null;
}

export default function DashboardWorkspace({
  prompt,
  intent,
  useAutoIntent,
  creating,
  error,
  onPromptChange,
  onIntentChange,
  onAutoIntentChange,
  onCreate,
  onRequireLogin,
  isAuthenticated,
  userFirstName,
}: DashboardWorkspaceProps) {
  const MIN_VISIBLE_LINES = 4;
  const MAX_VISIBLE_LINES = 9;
  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const greeting = useMemo(() => {
    const loggedOutGreetings = [
      'Welcome to Promptly',
      'Ready to refine a prompt?',
      "Let's build a better prompt",
    ];
    const loggedInGreetings = [
      `Welcome back${userFirstName ? `, ${userFirstName}` : ''}`,
      `What's on your mind${userFirstName ? `, ${userFirstName}` : ''}?`,
      `Let's optimize something${userFirstName ? `, ${userFirstName}` : ''}`,
    ];

    const candidates = isAuthenticated ? loggedInGreetings : loggedOutGreetings;

    // Keep greeting stable per mount.
    const idx = Math.floor(Math.random() * candidates.length);
    return candidates[idx] ?? candidates[0] ?? 'Welcome';
  }, [isAuthenticated, userFirstName]);

  const intentCards = useMemo(
    () =>
      [
        {
          intent: 'GENERIC' as const,
          name: 'Prompt Optimizer',
          description: 'Clarify goals, constraints, and tone for stronger results.',
          icon: Zap,
          pill: 'Generic',
        },
        {
          intent: 'IMAGE' as const,
          name: 'Image Prompt Generator',
          description: 'Turn an image idea into a detailed, model-friendly prompt.',
          icon: ImageIcon,
          pill: 'Image',
        },
        {
          intent: 'VIDEO' as const,
          name: 'Video Prompt Generator',
          description: 'Translate a video concept into shots, style, and pacing cues.',
          icon: Film,
          pill: 'Video',
        },
      ] as const,
    []
  );

  const resizePromptInput = useCallback(() => {
    const el = promptRef.current;
    if (!el) return;

    const computed = window.getComputedStyle(el);
    const lineHeight = Number.parseFloat(computed.lineHeight) || 24;
    const verticalPadding =
      Number.parseFloat(computed.paddingTop) + Number.parseFloat(computed.paddingBottom);

    const minHeight = lineHeight * MIN_VISIBLE_LINES + verticalPadding;
    const maxHeight = lineHeight * MAX_VISIBLE_LINES + verticalPadding;

    // Reset first so shrinking after deleting content works correctly.
    el.style.height = '0px';
    const nextHeight = Math.min(Math.max(el.scrollHeight, minHeight), maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [MAX_VISIBLE_LINES, MIN_VISIBLE_LINES]);

  useEffect(() => {
    resizePromptInput();
  }, [prompt, resizePromptInput]);

  useEffect(() => {
    resizePromptInput();
    window.addEventListener('resize', resizePromptInput);
    return () => window.removeEventListener('resize', resizePromptInput);
  }, [resizePromptInput]);

  return (
    <div className="flex-1 flex flex-col items-center justify-between text-center w-full max-w-4xl mx-auto pb-6 md:pb-0">
      <div className="flex flex-col items-center w-full">
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-medium text-brand-gray-light/90 mb-4 md:mb-10 mt-6 md:mt-12 transition-colors leading-tight">
          {greeting}
        </h1>
      </div>

      <div className="w-full mt-auto flex flex-col items-center gap-4 md:gap-6">
        <div className="w-full relative">
          <div className="absolute inset-0 bg-brand-purple/50 rounded-4xl blur-lg -z-10 opacity-20"></div>
          <div className="relative flex flex-col w-full bg-brand-surface border border-brand-purple/30 rounded-4xl p-3 md:p-4 shadow-glow-purple min-h-[170px] md:min-h-[210px] transition-colors">
            <div className="flex-1 flex">
              <PenLine className="w-5 h-5 text-brand-purple mr-4 flex-shrink-0 mt-1" />
              <textarea
                placeholder="Ask anything..."
                className="flex-1 bg-transparent text-brand-gray-light placeholder-brand-gray focus:outline-none resize-none text-base leading-relaxed pr-1"
                value={prompt}
                onChange={(event) => onPromptChange(event.target.value)}
                ref={promptRef}
                rows={MIN_VISIBLE_LINES}
                onKeyDown={(event) => {
                  // UX: Enter submits; Shift+Enter inserts a newline.
                  // Avoid interfering with IME composition.
                  const native = event.nativeEvent as unknown as { isComposing?: boolean };
                  if (native?.isComposing) return;
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    onCreate();
                  }
                }}
              />
            </div>
            <div className="flex items-center justify-between mt-3 md:mt-4">
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 md:gap-6 text-xs sm:text-sm text-brand-gray">
                <button
                  type="button"
                  aria-pressed={useAutoIntent}
                  onClick={() => onAutoIntentChange(!useAutoIntent)}
                  aria-label="Auto Detect"
                  className={[
                    'group inline-flex items-center rounded-full border',
                    'h-11 w-11 overflow-hidden',
                    'transition-[width,background-color,border-color,color] duration-200 ease-out',
                    'hover:w-36 focus-visible:w-36',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50',
                    useAutoIntent
                      ? 'border-brand-purple/80 bg-brand-purple/15 text-brand-gray-light shadow-[0_0_0_1px_rgba(168,85,247,0.35)]'
                      : 'border-brand-border bg-brand-surface/40 text-brand-gray-light/80 hover:text-brand-gray-light hover:border-brand-purple/40',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'inline-flex h-11 w-11 shrink-0 items-center justify-center',
                    ].join(' ')}
                    aria-hidden="true"
                  >
                    <Sparkles className={useAutoIntent ? 'h-4 w-4 text-brand-purple' : 'h-4 w-4 text-brand-gray-light'} />
                  </span>
                  <span
                    className={[
                      'pr-6 text-sm leading-none whitespace-nowrap',
                      'opacity-0 translate-x-1 transition-all duration-200',
                      'group-hover:opacity-100 group-hover:translate-x-0',
                      'group-focus-visible:opacity-100 group-focus-visible:translate-x-0',
                    ].join(' ')}
                  >
                    Auto Detect
                  </span>
                </button>
                <label className="flex items-center gap-2 rounded-md px-2 py-2 md:px-0 md:py-0">
                  <span>Intent</span>
                  <select
                    value={intent}
                    onChange={(event) => {
                      // Manual selection is an explicit override, so turn off auto-detect.
                      onIntentChange(event.target.value as PromptIntent);
                      onAutoIntentChange(false);
                    }}
                    className="h-11 md:h-auto rounded-lg border border-brand-border bg-brand-black px-3 py-2 md:px-2 md:py-1 text-sm md:text-xs"
                  >
                    <option value="GENERIC">GENERIC</option>
                    <option value="IMAGE">IMAGE</option>
                    <option value="VIDEO">VIDEO</option>
                  </select>
                </label>
              </div>
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                disabled={creating}
                onClick={onCreate}
                className="min-h-[44px] min-w-[44px] p-3 bg-brand-purple rounded-full text-white shadow-lg shadow-brand-purple/30 disabled:opacity-60"
                aria-label="Create session"
              >
                <ArrowUp className="w-5 h-5" />
              </motion.button>
            </div>

            {error ? <p className="mt-2 text-left text-xs text-red-500">{error}</p> : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4 w-full mt-1 md:mt-4">
          {intentCards.map((card) => {
            const Icon = card.icon;
            return (
              <motion.button
                key={card.intent}
                type="button"
                whileHover={{ y: -3, boxShadow: '0 0 20px rgba(168, 85, 247, 0.2)' }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  // Selecting a card is an explicit intent override.
                  onIntentChange(card.intent);
                  onAutoIntentChange(false);
                  // Keep the primary action fast: focus the input so the next keystroke works.
                  promptRef.current?.focus();
                }}
                className="bg-brand-surface/50 border border-brand-border rounded-4xl p-4 md:p-6 text-left transition-colors"
              >
                <div className="flex justify-between items-start mb-3 md:mb-4">
                  <div className="w-10 h-10 bg-zinc-200 dark:bg-zinc-800/50 rounded-lg flex items-center justify-center border border-brand-border">
                    <Icon className="w-5 h-5 text-brand-gray-light" />
                  </div>
                  <div className="bg-zinc-200 dark:bg-zinc-800 text-xs text-brand-gray-light px-3 py-1 rounded-full border border-brand-border">
                    {card.pill}
                  </div>
                </div>
                <h3 className="font-semibold text-brand-gray-light mb-1">{card.name}</h3>
                <p className="text-sm text-brand-gray leading-snug">{card.description}</p>
              </motion.button>
            );
          })}
        </div>

        <div className="w-full mt-1 md:mt-4">
          {!isAuthenticated ? (
            <div className="col-span-full text-sm text-brand-gray">
              Log in to see your sessions and use the library.{' '}
              <button type="button" className="text-brand-purple" onClick={onRequireLogin}>
                Log in
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
