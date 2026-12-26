import dotenv from 'dotenv';
import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env.local first (if present), then .env, without overriding runtime process.env secrets.
dotenv.config({ path: path.resolve(__dirname, '.env.local'), override: false });
dotenv.config({ path: path.resolve(__dirname, '.env'), override: false });

const PORT = Number(process.env.PORT) || 3000;
const REQUEST_TIMEOUT_MS = 25_000;
const MAX_TOOL_ROUNDS = 4;

function getEnvValue(name: string): string | undefined {
  const raw = process.env[name];
  if (typeof raw !== 'string') return undefined;
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"') && cleaned.length >= 2) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'") && cleaned.length >= 2)
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned || undefined;
}

const app = express();
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '64kb' }));

const dashboardLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' },
});

const chatLimiter = rateLimit({
  windowMs: 60_000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Rate limit reached for AI Analyst. Please wait a minute before sending another message.' },
});

const AllowedDaysSchema = z.union([z.literal(7), z.literal(14), z.literal(30)]);

const ChatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(2000, 'Message is too long.'),
  days: AllowedDaysSchema.optional().default(30),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().transform((s) => s.slice(0, 4000)),
      }),
    )
    .max(12)
    .optional()
    .default([]),
});

const NameRevenueItemSchema = z.object({
  name: z.string(),
  revenue: z.coerce.number().finite(),
});

const DashboardDataSchema = z.object({
  kpis: z.object({
    revenue: z.coerce.number().finite(),
    profit: z.coerce.number().finite(),
    orders: z.coerce.number().finite(),
    avg_order_value: z.coerce.number().finite(),
  }),
  monthly: z
    .array(
      z.object({
        month: z.string(),
        revenue: z.coerce.number().finite(),
        profit: z.coerce.number().finite(),
      }),
    )
    .default([]),
  region: z.array(NameRevenueItemSchema).default([]),
  category: z.array(NameRevenueItemSchema).default([]),
  product: z.array(NameRevenueItemSchema).default([]),
  channel: z.array(NameRevenueItemSchema).default([]),
  recent_daily: z
    .array(
      z.object({
        date: z.string(),
        revenue: z.coerce.number().finite(),
      }),
    )
    .default([]),
  forecast: z
    .array(
      z.object({
        date: z.string(),
        revenue: z.coerce.number().finite(),
        low: z.coerce.number().finite(),
        high: z.coerce.number().finite(),
      }),
    )
    .default([]),
  total_revenue: z.coerce.number().finite().optional(),
  data_end: z.string().optional().default(''),
  data_age_days: z.coerce.number().finite().optional(),
  metrics: z
    .record(
      z.string(),
      z.object({
        ridge: z.object({
          mae: z.coerce.number().finite(),
          wape: z.coerce.number().finite(),
        }),
        baseline: z.object({
          mae: z.coerce.number().finite(),
          wape: z.coerce.number().finite(),
        }),
      }),
    )
    .default({}),
});

type DashboardPayload = z.infer<typeof DashboardDataSchema>;

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  return false;
}

function validateExternalHttpUrl(rawUrl: string | undefined): URL | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isDisallowedHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

class AppHttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function parseDaysParam(raw: unknown): 7 | 14 | 30 | null {
  if (raw === undefined || raw === null || raw === '') return 30;
  if (typeof raw !== 'string') return null;
  if (!/^(7|14|30)$/.test(raw.trim())) return null;
  return Number(raw.trim()) as 7 | 14 | 30;
}

async function fetchDashboardData(days: 7 | 14 | 30): Promise<DashboardPayload> {
  const rawWebhookUrl = getEnvValue('N8N_WEBHOOK_URL');
  const appKey = getEnvValue('APP_KEY');

  const missing: string[] = [];
  if (!rawWebhookUrl) missing.push('N8N_WEBHOOK_URL');
  if (!appKey) missing.push('APP_KEY');

  if (!rawWebhookUrl || !appKey) {
    throw new AppHttpError(
      503,
      'CONFIG_MISSING',
      `Dashboard data source is not configured on the server. Missing environment variable(s): ${missing.join(', ')}. Please verify exact names (case-sensitive) in Settings > Secrets and reload the app.`,
    );
  }

  const webhookUrl = validateExternalHttpUrl(rawWebhookUrl);
  if (!webhookUrl) {
    throw new AppHttpError(
      503,
      'CONFIG_INVALID',
      'N8N_WEBHOOK_URL must be a valid public http:// or https:// URL without quotes or extra spaces.',
    );
  }

  const maxAttempts = 2;
  let response: Response | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetch(webhookUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-api-key': appKey,
        },
        body: JSON.stringify({ days }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new AppHttpError(504, 'UPSTREAM_TIMEOUT', 'Dashboard data request timed out. Please retry.');
      }
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      throw new AppHttpError(502, 'UPSTREAM_UNREACHABLE', 'Unable to reach the dashboard data service. Please retry.');
    }

    if (
      (response.status === 502 || response.status === 503 || response.status === 504) &&
      attempt < maxAttempts
    ) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      continue;
    }

    break;
  }

  if (!response) {
    throw new AppHttpError(502, 'UPSTREAM_UNREACHABLE', 'Unable to reach the dashboard data service. Please retry.');
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AppHttpError(
        502,
        'UPSTREAM_AUTH',
        'Dashboard data service rejected authentication. Please verify APP_KEY in Settings > Secrets.',
      );
    }
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      throw new AppHttpError(
        502,
        'UPSTREAM_GATEWAY',
        `Dashboard webhook returned a gateway error (HTTP ${response.status}). Please check that your n8n workflow is active and its downstream service is running.`,
      );
    }
    throw new AppHttpError(
      502,
      'UPSTREAM_ERROR',
      `Dashboard data service returned an error (HTTP ${response.status}). Please retry shortly.`,
    );
  }

  let rawJson: unknown;
  try {
    rawJson = await response.json();
  } catch {
    throw new AppHttpError(502, 'INVALID_PAYLOAD', 'Dashboard data service returned an unreadable response.');
  }

  const candidate = Array.isArray(rawJson) && rawJson.length > 0 ? rawJson[0] : rawJson;
  const parsed = DashboardDataSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new AppHttpError(502, 'INVALID_SCHEMA', 'Dashboard data did not match the expected format.');
  }

  return parsed.data;
}

function sanitizeJsonSchemaForGemini(inputSchema: unknown): Record<string, unknown> {
  const allowedTypes = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean']);

  const sanitizeNode = (node: unknown): Record<string, unknown> => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      return { type: 'string' };
    }
    const obj = node as Record<string, unknown>;
    const rawType = typeof obj.type === 'string' ? obj.type.toLowerCase() : undefined;
    const result: Record<string, unknown> = {};

    if (rawType && allowedTypes.has(rawType)) {
      result.type = rawType;
    } else if (obj.properties && typeof obj.properties === 'object') {
      result.type = 'object';
    } else if (obj.items) {
      result.type = 'array';
    } else {
      result.type = 'string';
    }

    if (typeof obj.description === 'string' && obj.description.trim()) {
      result.description = obj.description.slice(0, 500);
    }

    if (Array.isArray(obj.enum) && obj.enum.length > 0) {
      const validEnums = obj.enum.filter(
        (v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean',
      );
      if (validEnums.length > 0) {
        result.enum = validEnums;
      }
    }

    if (result.type === 'object') {
      const rawProps = obj.properties;
      const sanitizedProps: Record<string, unknown> = {};
      if (rawProps && typeof rawProps === 'object' && !Array.isArray(rawProps)) {
        for (const [key, val] of Object.entries(rawProps)) {
          if (key && typeof key === 'string') {
            sanitizedProps[key] = sanitizeNode(val);
          }
        }
      }
      if (Object.keys(sanitizedProps).length > 0) {
        result.properties = sanitizedProps;
        if (Array.isArray(obj.required)) {
          const validReq = obj.required.filter(
            (r): r is string => typeof r === 'string' && Object.hasOwn(sanitizedProps, r),
          );
          if (validReq.length > 0) {
            result.required = validReq;
          }
        }
      }
    } else if (result.type === 'array' && obj.items) {
      result.items = sanitizeNode(obj.items);
    }

    return result;
  };

  const sanitized = sanitizeNode(inputSchema);
  if (sanitized.type !== 'object') {
    return { type: 'object' };
  }
  return sanitized;
}

function formatArgsSummary(args: unknown): string | undefined {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return undefined;
  const entries = Object.entries(args as Record<string, unknown>)
    .slice(0, 4)
    .map(([k, v]) => {
      const val = typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : '...';
      return `${k}=${val}`;
    });
  return entries.length > 0 ? entries.join(', ') : undefined;
}

function buildFetchWithTimeout(timeoutMs: number): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;
    return fetch(input, { ...init, signal });
  };
}

function extractToolTextResult(result: unknown): string {
  if (!result || typeof result !== 'object') {
    return JSON.stringify({ result });
  }
  const res = result as { content?: Array<{ type?: string; text?: string }>; structuredContent?: unknown; isError?: boolean };
  if (res.structuredContent !== undefined) {
    return JSON.stringify(res.structuredContent);
  }
  if (Array.isArray(res.content)) {
    const textParts = res.content
      .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text);
    if (textParts.length > 0) {
      const joined = textParts.join('\n');
      return joined.length > 16_000 ? joined.slice(0, 16_000) : joined;
    }
  }
  const fallback = JSON.stringify(result);
  return fallback.length > 16_000 ? fallback.slice(0, 16_000) : fallback;
}

function buildCompactContext(data: DashboardPayload | null, days: 7 | 14 | 30): string {
  if (!data) {
    return 'Dashboard context could not be loaded for this request. Rely strictly on MCP tool results.';
  }
  const summary = {
    selected_forecast_horizon_days: days,
    data_end: data.data_end,
    data_age_days: data.data_age_days,
    kpis: data.kpis,
    monthly: data.monthly,
    region: data.region,
    category: data.category,
    product: data.product,
    channel: data.channel,
    recent_daily_last_30: data.recent_daily.slice(-30),
    forecast_for_selected_days: data.forecast,
    total_revenue_forecast: data.total_revenue,
    metrics: data.metrics,
  };
  return JSON.stringify(summary);
}

const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
const aiClient = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

app.get('/api/dashboard', dashboardLimiter, async (req, res) => {
  const days = parseDaysParam(req.query.days);
  if (days === null) {
    res.status(400).json({ error: 'Invalid "days" parameter. Allowed values are 7, 14, or 30.' });
    return;
  }

  try {
    const data = await fetchDashboardData(days);
    res.json(data);
  } catch (err) {
    if (err instanceof AppHttpError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to load dashboard data.', code: 'INTERNAL_ERROR' });
  }
});

app.post('/api/chat', chatLimiter, async (req, res) => {
  const parsedBody = ChatRequestSchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({
      error: parsedBody.error.issues[0]?.message || 'Invalid chat request.',
    });
    return;
  }

  const activeGeminiKey = getEnvValue('GEMINI_API_KEY');
  const activeAi = activeGeminiKey
    ? aiClient && activeGeminiKey === geminiApiKey
      ? aiClient
      : new GoogleGenAI({
          apiKey: activeGeminiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        })
    : null;

  if (!activeAi) {
    res.status(503).json({
      error: 'Gemini AI service is not configured. Missing environment variable: GEMINI_API_KEY.',
      code: 'AI_CONFIG_MISSING',
    });
    return;
  }

  const rawMcpUrl = getEnvValue('MCP_URL');
  const appKey = getEnvValue('APP_KEY');

  const missingMcp: string[] = [];
  if (!rawMcpUrl) missingMcp.push('MCP_URL');
  if (!appKey) missingMcp.push('APP_KEY');

  if (missingMcp.length > 0) {
    res.status(503).json({
      error: `MCP analytics service is not configured on the server. Missing environment variable(s): ${missingMcp.join(', ')}. Please verify exact names (case-sensitive) in Settings > Secrets and reload the app.`,
      code: 'MCP_CONFIG_MISSING',
    });
    return;
  }

  const mcpUrl = validateExternalHttpUrl(rawMcpUrl);
  if (!mcpUrl) {
    res.status(503).json({
      error: 'MCP_URL must be a valid public http:// or https:// URL without quotes or extra spaces.',
      code: 'MCP_CONFIG_INVALID',
    });
    return;
  }

  const { message, history, days } = parsedBody.data;
  const toolsUsed: Array<{ name: string; status: 'ok' | 'error'; argsSummary?: string }> = [];

  const mcpClient = new Client(
    { name: 'sales-intelligence-server', version: '1.0.0' },
    { capabilities: {} },
  );

  const transport = new StreamableHTTPClientTransport(mcpUrl, {
    requestInit: {
      headers: {
        Authorization: `Bearer ${appKey}`,
      },
    },
    fetch: buildFetchWithTimeout(REQUEST_TIMEOUT_MS),
  });

  try {
    const dashboardPromise = fetchDashboardData(days).catch(() => null);

    try {
      await mcpClient.connect(transport);
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        res.status(504).json({
          error: 'Connecting to the MCP analytics service timed out. Please retry.',
          code: 'MCP_TIMEOUT',
        });
        return;
      }
      res.status(502).json({
        error: 'Unable to connect to the MCP analytics service. Please verify MCP_URL and APP_KEY.',
        code: 'MCP_UNREACHABLE',
      });
      return;
    }

    let listedTools: Array<{ name: string; description?: string; inputSchema?: unknown }> = [];
    try {
      const toolResponse = await mcpClient.listTools();
      listedTools = Array.isArray(toolResponse.tools) ? toolResponse.tools : [];
    } catch {
      res.status(502).json({
        error: 'Connected to MCP, but failed to retrieve available tools. Please retry.',
        code: 'MCP_LIST_TOOLS_ERROR',
      });
      return;
    }

    const allowedToolNames = new Set(listedTools.map((t) => t.name));

    const geminiTools = listedTools.map((tool) => {
      const sanitizedParams = sanitizeJsonSchemaForGemini(tool.inputSchema);
      const decl: {
        type: 'function';
        name: string;
        description: string;
        parameters?: Record<string, unknown>;
      } = {
        type: 'function',
        name: tool.name,
        description: tool.description?.slice(0, 1000) || `Execute MCP tool ${tool.name}`,
      };
      if (sanitizedParams.properties && Object.keys(sanitizedParams.properties as object).length > 0) {
        decl.parameters = sanitizedParams;
      }
      return decl;
    });

    const dashboardData = await dashboardPromise;
    const contextJson = buildCompactContext(dashboardData, days);

    const systemInstruction = [
      'You are the Sales Intelligence AI Analyst for an executive revenue dashboard.',
      'Strictly use only the numbers returned by MCP tools or present in the Dashboard JSON Context below.',
      'Never invent, extrapolate, estimate, or mock numbers. If any metric or forecast is unavailable, state that clearly.',
      'Format currency values in PKR (e.g., PKR 1,234,567).',
      'Model metric wape is a decimal fraction (e.g., 0.1802 means 18.0%); always display WAPE as a percentage and MAE in PKR.',
      'Whenever the user asks about forecasts, upcoming revenue, projections, or specific forecast horizons (7, 14, or 30 days), call the appropriate MCP tool (such as get_sales_forecast) so the forecast comes live from MCP.',
      'Do not emit raw HTML tags or stray Markdown markers. Use clean GitHub Flavored Markdown (headings, bullet lists, bold labels, and properly aligned tables).',
      'When presenting a forecast or full analysis, organize the response with these sections (omitting only sections whose data is genuinely unavailable):',
      '1. **Executive Summary** — concise 2–3 sentence takeaway.',
      '2. **Forecast KPIs** — total projected revenue, daily average, low–high cumulative range, and horizon (in PKR).',
      '3. **Daily Breakdown** — clean Markdown table with columns: Date | Forecast (PKR) | Low (PKR) | High (PKR). Preserve all original numbers accurately.',
      '4. **Key Insights** — notable drivers, trends, peaks, or regional/category/channel context from available data.',
      '5. **Model Accuracy** — Ridge vs. baseline MAE (PKR) and WAPE (%) for the relevant horizon(s).',
      '6. **Limitations & Data Freshness** — note data_end, data_age_days, uncertainty bands, or any unavailable external forecast service.',
      'If an MCP tool returns an error or indicates the forecast service is unavailable, clearly tell the user that the live forecast service is currently unreachable and avoid guessing or fabricating forecast figures.',
      '',
      'Dashboard JSON Context:',
      contextJson,
    ].join('\n');

    const conversationItems: Array<Record<string, unknown>> = [];
    for (const turn of history.slice(-10)) {
      if (turn.role === 'user') {
        conversationItems.push({
          type: 'user_input',
          content: [{ type: 'text', text: turn.content }],
        });
      } else {
        conversationItems.push({
          type: 'model_output',
          content: [{ type: 'text', text: turn.content }],
        });
      }
    }
    conversationItems.push({
      type: 'user_input',
      content: [{ type: 'text', text: message }],
    });

    let currentInput: unknown = conversationItems;
    let finalText = '';

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const interaction = await activeAi.interactions.create({
        model: 'gemini-helium',
        input: currentInput as never,
        system_instruction: systemInstruction,
        tools: geminiTools.length > 0 ? (geminiTools as never) : undefined,
        store: false,
      });

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      const functionCalls = steps.filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          Boolean(step && typeof step === 'object' && step.type === 'function_call'),
      );

      if (functionCalls.length === 0) {
        finalText = (interaction.output_text ?? '').trim();
        break;
      }

      const resultSteps: Array<{
        type: 'function_result';
        call_id: string;
        name: string;
        result: string;
      }> = [];

      for (const call of functionCalls) {
        const safeArgs =
          call.arguments && typeof call.arguments === 'object' && !Array.isArray(call.arguments)
            ? call.arguments
            : {};

        if (!allowedToolNames.has(call.name)) {
          toolsUsed.push({ name: call.name, status: 'error' });
          resultSteps.push({
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({ error: 'Requested tool is not available.' }),
          });
          continue;
        }

        try {
          const toolResult = await mcpClient.callTool({
            name: call.name,
            arguments: safeArgs,
          });
          const isError = Boolean((toolResult as { isError?: boolean })?.isError);
          toolsUsed.push({
            name: call.name,
            status: isError ? 'error' : 'ok',
            argsSummary: formatArgsSummary(safeArgs),
          });
          resultSteps.push({
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: isError
              ? JSON.stringify({
                  error:
                    'The live forecast service could not be reached by the MCP server. Do not fabricate numbers; clearly inform the user that live forecast data is temporarily unavailable.',
                })
              : extractToolTextResult(toolResult),
          });
        } catch {
          toolsUsed.push({
            name: call.name,
            status: 'error',
            argsSummary: formatArgsSummary(safeArgs),
          });
          resultSteps.push({
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({
              error:
                'Tool execution failed because the downstream MCP service is unreachable. Do not fabricate numbers; inform the user clearly.',
            }),
          });
        }
      }

      currentInput = [
        ...(Array.isArray(currentInput) ? currentInput : []),
        ...steps,
        ...resultSteps,
      ];
    }

    if (!finalText) {
      finalText =
        'I executed the analytics tools but did not receive a final summary. Please try rephrasing your question.';
    }

    res.json({
      answer: finalText,
      toolsUsed,
      availableTools: Array.from(allowedToolNames),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      res.status(502).json({
        error: 'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
        code: 'AI_AUTH_ERROR',
      });
      return;
    }
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'AI quota limit reached. Please try again shortly.',
        code: 'AI_QUOTA',
      });
      return;
    }
    res.status(502).json({
      error: 'Unable to complete the AI Analyst request. Please retry.',
      code: 'CHAT_ERROR',
    });
  } finally {
    try {
      await mcpClient.close();
    } catch {
      // Ignore cleanup errors
    }
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({ error: 'Unexpected server error.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sales Intelligence server listening on port ${PORT}`);
  });
}

export default app;

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  });
}
