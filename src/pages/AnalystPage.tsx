import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  RotateCcw,
  Send,
  Trash2,
  Wrench,
} from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ChatMessage, ForecastDays } from '../types/dashboard';

interface AnalystPageProps {
  days: ForecastDays;
  dataEnd?: string;
}

const SUGGESTED_PROMPTS: Array<{ title: string; prompt: string }> = [
  {
    title: '14-Day Forecast',
    prompt: 'Give me a 14-day sales forecast report with executive summary, KPIs, daily breakdown table, model accuracy, and limitations.',
  },
  {
    title: 'Model Accuracy',
    prompt: 'Compare our 7-day and 30-day forecast accuracy (Ridge vs. baseline) using MAE in PKR and WAPE as a percentage.',
  },
  {
    title: 'Top Revenue Drivers',
    prompt: 'Summarize which region, category, product, and channel drive the most revenue, with a compact table.',
  },
  {
    title: '30-Day Risk Range',
    prompt: 'Forecast the next 30 days and highlight the total revenue, low–high range, and key insights.',
  },
];

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function AnalystPage({ days, dataEnd }: AnalystPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    setLastFailedPrompt(null);
    setInput('');

    const historyPayload = messages
      .filter((m) => !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          days,
          history: historyPayload,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        answer?: string;
        toolsUsed?: Array<{ name: string; status: 'ok' | 'error'; argsSummary?: string }>;
        error?: string;
      } | null;

      if (!response.ok || !payload?.answer) {
        const errorText = payload?.error || 'Unable to generate a response right now. Please try again.';
        setLastFailedPrompt(text);
        setMessages((prev) => [
          ...prev,
          {
            id: generateId(),
            role: 'assistant',
            content: errorText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isError: true,
          },
        ]);
        return;
      }

      const assistantMsg: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: payload.answer,
        toolsUsed: Array.isArray(payload.toolsUsed) ? payload.toolsUsed : [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setLastFailedPrompt(text);
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: 'assistant',
          content: 'Network error while reaching the AI Analyst service. Please check your connection and retry.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleRetryLast = () => {
    if (!lastFailedPrompt || sending) return;
    const promptToRetry = lastFailedPrompt;
    setMessages((prev) => prev.filter((m, idx) => !(idx === prev.length - 1 && m.isError)));
    void sendMessage(promptToRetry);
  };

  return (
    <div className="flex h-[calc(100dvh-7.75rem)] min-h-[540px] flex-col animate-view-enter">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between shrink-0">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            AI Analyst
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ask about revenue trends, model accuracy, or live MCP forecasts.
            {dataEnd ? ` Context through ${dataEnd}.` : ''}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setLastFailedPrompt(null);
            }}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear chat</span>
          </button>
        )}
      </div>

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-7">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-6 text-center">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-500/12 dark:text-teal-400 border border-teal-100 dark:border-teal-800/60">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                  <path d="M4 17V11M10 17V7M16 17V10M20 5l-5 4-4-2-7 5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Explore your sales data in plain language
              </h3>
              <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                Answers are grounded in your dashboard metrics and live MCP tools such as{' '}
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300">get_sales_forecast</span>.
              </p>

              <div className="mt-7 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 text-left">
                {SUGGESTED_PROMPTS.map(({ title, prompt }) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="group flex flex-col justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 px-4 py-3.5 text-left transition-colors hover:border-teal-600/50 hover:bg-teal-50/40 dark:hover:border-teal-500/50 dark:hover:bg-teal-500/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {title}
                      </span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-700 dark:group-hover:text-teal-400"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const successfulTools = (msg.toolsUsed ?? []).filter((t) => t.status === 'ok');
                const failedTools = (msg.toolsUsed ?? []).filter((t) => t.status === 'error');

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {isUser ? 'You' : 'AI Analyst'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{msg.timestamp}</span>
                    </div>

                    {msg.isError ? (
                      <div
                        role="alert"
                        className="w-full max-w-xl rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-200"
                      >
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                          <div className="space-y-2.5">
                            <p>{msg.content}</p>
                            {lastFailedPrompt && (
                              <button
                                type="button"
                                onClick={handleRetryLast}
                                className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Retry</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : isUser ? (
                      <div className="max-w-[85%] rounded-lg bg-teal-700 px-4 py-2.5 text-sm leading-relaxed text-white dark:bg-teal-500 dark:text-slate-950">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full max-w-[96%] space-y-2">
                        {/* Show "Tool used" badge strictly after a successful actual tool call */}
                        {successfulTools.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {successfulTools.map((tool, idx) => (
                              <span
                                key={`${tool.name}-${idx}`}
                                className="inline-flex items-center gap-1.5 rounded-md border border-teal-200 bg-teal-50/90 px-2.5 py-1 text-xs font-medium text-teal-800 dark:border-teal-800/80 dark:bg-teal-500/12 dark:text-teal-300"
                              >
                                <Wrench className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>Tool used:</span>
                                <span className="font-mono">{tool.name}</span>
                                {tool.argsSummary && (
                                  <span className="font-mono text-[11px] opacity-80">
                                    ({tool.argsSummary})
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}

                        {failedTools.length > 0 && (
                          <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Live external tool{' '}
                              <span className="font-mono">{failedTools.map((t) => t.name).join(', ')}</span>{' '}
                              could not be completed for this reply.
                            </span>
                          </div>
                        )}

                        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/35 px-4 py-4 sm:px-5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              h1: ({ children }) => (
                                <h3 className="mb-2 mt-4 border-b border-slate-200/70 dark:border-slate-700/70 pb-1 text-base font-semibold text-slate-900 dark:text-slate-50 first:mt-0">
                                  {children}
                                </h3>
                              ),
                              h2: ({ children }) => (
                                <h4 className="mb-2 mt-4 text-[15px] font-semibold text-slate-900 dark:text-slate-50 first:mt-0">
                                  {children}
                                </h4>
                              ),
                              h3: ({ children }) => (
                                <h5 className="mb-1.5 mt-3 text-sm font-semibold text-slate-900 dark:text-slate-50 first:mt-0">
                                  {children}
                                </h5>
                              ),
                              h4: ({ children }) => (
                                <h6 className="mb-1 mt-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 first:mt-0">
                                  {children}
                                </h6>
                              ),
                              p: ({ children }) => <p className="mb-2.5 last:mb-0">{children}</p>,
                              ul: ({ children }) => (
                                <ul className="mb-2.5 list-disc space-y-1 pl-5 last:mb-0 marker:text-teal-700 dark:marker:text-teal-400">
                                  {children}
                                </ul>
                              ),
                              ol: ({ children }) => (
                                <ol className="mb-2.5 list-decimal space-y-1 pl-5 last:mb-0 marker:text-teal-700 dark:marker:text-teal-400">
                                  {children}
                                </ol>
                              ),
                              li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                              strong: ({ children }) => (
                                <strong className="font-semibold text-slate-900 dark:text-slate-50">{children}</strong>
                              ),
                              em: ({ children }) => <em className="italic text-slate-700 dark:text-slate-300">{children}</em>,
                              hr: () => <hr className="my-3.5 border-slate-200 dark:border-slate-700" />,
                              blockquote: ({ children }) => (
                                <blockquote className="my-2.5 rounded-md bg-slate-100/80 dark:bg-slate-800/70 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-300">
                                  {children}
                                </blockquote>
                              ),
                              code: ({ children, className }) => {
                                const isBlock = Boolean(className?.includes('language-'));
                                if (isBlock) {
                                  return (
                                    <code className="block overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-xs text-slate-100 dark:bg-slate-950">
                                      {children}
                                    </code>
                                  );
                                }
                                return (
                                  <code className="rounded bg-slate-200/70 dark:bg-slate-700/70 px-1.5 py-0.5 font-mono text-xs text-slate-900 dark:text-slate-100">
                                    {children}
                                  </code>
                                );
                              },
                              pre: ({ children }) => <pre className="my-3 overflow-x-auto">{children}</pre>,
                              table: ({ children }) => (
                                <div className="my-3.5 overflow-x-auto rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                                  <table className="w-full border-collapse text-left text-xs">{children}</table>
                                </div>
                              ),
                              thead: ({ children }) => (
                                <thead className="bg-slate-100/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300">
                                  {children}
                                </thead>
                              ),
                              tbody: ({ children }) => (
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{children}</tbody>
                              ),
                              tr: ({ children }) => (
                                <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">{children}</tr>
                              ),
                              th: ({ children, style }) => (
                                <th
                                  style={style}
                                  className="px-3 py-2 font-semibold whitespace-nowrap border-b border-slate-200 dark:border-slate-700"
                                >
                                  {children}
                                </th>
                              ),
                              td: ({ children, style }) => (
                                <td
                                  style={style}
                                  className="px-3 py-2 font-mono tabular-nums whitespace-nowrap text-slate-800 dark:text-slate-200"
                                >
                                  {children}
                                </td>
                              ),
                              a: ({ href, children }) => (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-teal-700 dark:text-teal-400 underline underline-offset-2"
                                >
                                  {children}
                                </a>
                              ),
                            }}
                          >
                            {msg.content}
                          </ReactMarkdown>

                          <div className="mt-3 flex items-center justify-end border-t border-slate-200/70 dark:border-slate-700/60 pt-2">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                                  <span className="text-teal-700 dark:text-teal-400">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="flex flex-col items-start" aria-live="polite">
                  <span className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    AI Analyst
                  </span>
                  <div className="w-64 space-y-2 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/35 px-4 py-3.5">
                    <div className="h-3 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="h-3 w-36 animate-pulse rounded bg-slate-200/80 dark:bg-slate-700/70" />
                    <span className="sr-only">Analyzing sales data and querying forecast tools</span>
                  </div>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-3 sm:px-5 sm:py-3.5 shrink-0"
        >
          <div className="mx-auto max-w-3xl space-y-1.5">
            <div className="flex items-end gap-2.5">
              <label htmlFor="analyst-prompt" className="sr-only">
                Ask the AI Analyst
              </label>
              <textarea
                id="analyst-prompt"
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sending}
                maxLength={2000}
                placeholder="Ask for a forecast, revenue driver, or accuracy comparison…"
                className="flex-1 resize-none rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:focus:ring-teal-400 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || input.trim().length === 0}
                className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 whitespace-nowrap"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
              <span>Press Enter to send · Shift+Enter for a new line</span>
              {input.length > 1500 && (
                <span className="font-mono tabular-nums">{input.length}/2000</span>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
