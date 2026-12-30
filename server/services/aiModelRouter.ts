import { GoogleGenAI } from '@google/genai';
import type {
  AiProviderId,
  AiProviderProtocol,
  AiProviderPublicStatus,
  AiRoutingDecisionMeta,
  AiRoutingStrategy,
  AiTaskProfile,
} from '../../src/types/aiAssistant';

/**
 * Multi-Provider Adaptive AI Router (Server-Side Only).
 *
 * Supports:
 *  - Claude (Anthropic Messages API)
 *  - Gemini (Google @google/genai Interactions API)
 *  - ChatGPT / OpenAI (OpenAI Chat Completions)
 *  - DeepSeek (OpenAI-compatible)
 *  - Grok / xAI (OpenAI-compatible)
 *  - OpenRouter (OpenAI-compatible multi-model gateway)
 *  - OpenCode (OpenCode Zen / OpenAI-compatible)
 *  - Codex (OpenAI Codex / OpenAI-compatible)
 *  - Custom / Self-Hosted Local PC Model (Ollama, LM Studio, vLLM, LocalAI, etc.)
 *
 * Security invariants:
 *  - Reads all API keys and base URLs STRICTLY from server-side `process.env`.
 *  - Never accepts API keys or arbitrary endpoint URLs from browser clients.
 *  - Never logs secrets, bearer tokens, or raw prompt payloads.
 *  - Validates server-configured base URLs (blocks cloud metadata hosts and embedded credentials).
 */

export const VALID_PROVIDER_IDS: readonly AiProviderId[] = [
  'gemini',
  'anthropic',
  'openai',
  'deepseek',
  'grok',
  'openrouter',
  'opencode',
  'codex',
  'custom',
] as const;

export const VALID_ROUTING_STRATEGIES: readonly AiRoutingStrategy[] = [
  'auto',
  'fastest',
  'quality',
  'manual',
] as const;

export interface ProviderDefinition {
  id: AiProviderId;
  label: string;
  company: string;
  protocol: AiProviderProtocol;
  defaultModel: string;
  defaultBaseUrl?: string;
  apiKeyEnv: string;
  fallbackApiKeyEnv?: string;
  baseUrlEnv?: string;
  modelEnv: string;
  allowLocalBaseUrl?: boolean;
  apiKeyOptional?: boolean;
  supportsTools: boolean;
  supportsVision: boolean;
  /** Higher = stronger fit for each task profile (0..100). */
  affinity: Record<AiTaskProfile, number>;
  /** Higher = typically faster response time baseline before real telemetry (0..100). */
  baseSpeedScore: number;
  strengths: string[];
}

export const PROVIDER_DEFINITIONS: readonly ProviderDefinition[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    company: 'Google',
    protocol: 'gemini',
    defaultModel: 'gemini-helium',
    apiKeyEnv: 'GEMINI_API_KEY',
    modelEnv: 'GEMINI_MODEL',
    supportsTools: true,
    supportsVision: true,
    affinity: {
      assistant_fast: 92,
      assistant_reasoning: 90,
      assistant_tools: 94,
      draft_vision: 96,
      draft_copy: 93,
    },
    baseSpeedScore: 90,
    strengths: ['Bangla copywriting', 'Image analysis', 'Fast tool calling'],
  },
  {
    id: 'anthropic',
    label: 'Claude',
    company: 'Anthropic',
    protocol: 'anthropic',
    defaultModel: 'claude-sonnet-4-5',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    baseUrlEnv: 'ANTHROPIC_BASE_URL',
    modelEnv: 'ANTHROPIC_MODEL',
    supportsTools: true,
    supportsVision: true,
    affinity: {
      assistant_fast: 86,
      assistant_reasoning: 96,
      assistant_tools: 95,
      draft_vision: 94,
      draft_copy: 97,
    },
    baseSpeedScore: 80,
    strengths: ['Natural Bangla & English', 'Strict instruction following', 'Deep reasoning'],
  },
  {
    id: 'openai',
    label: 'ChatGPT',
    company: 'OpenAI',
    protocol: 'openai-compatible',
    defaultModel: 'gpt-4.1-mini',
    defaultBaseUrl: 'https://api.openai.com/v1',
    apiKeyEnv: 'OPENAI_API_KEY',
    baseUrlEnv: 'OPENAI_BASE_URL',
    modelEnv: 'OPENAI_MODEL',
    supportsTools: true,
    supportsVision: true,
    affinity: {
      assistant_fast: 91,
      assistant_reasoning: 90,
      assistant_tools: 94,
      draft_vision: 92,
      draft_copy: 91,
    },
    baseSpeedScore: 88,
    strengths: ['Balanced speed & quality', 'Reliable tool calling', 'Image vision'],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    company: 'DeepSeek',
    protocol: 'openai-compatible',
    defaultModel: 'deepseek-chat',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    baseUrlEnv: 'DEEPSEEK_BASE_URL',
    modelEnv: 'DEEPSEEK_MODEL',
    supportsTools: true,
    supportsVision: false,
    affinity: {
      assistant_fast: 87,
      assistant_reasoning: 92,
      assistant_tools: 88,
      draft_vision: 70,
      draft_copy: 86,
    },
    baseSpeedScore: 82,
    strengths: ['Cost-effective reasoning', 'Structured JSON', 'Bangla & English'],
  },
  {
    id: 'grok',
    label: 'Grok',
    company: 'xAI',
    protocol: 'openai-compatible',
    defaultModel: 'grok-3-mini',
    defaultBaseUrl: 'https://api.x.ai/v1',
    apiKeyEnv: 'XAI_API_KEY',
    baseUrlEnv: 'XAI_BASE_URL',
    modelEnv: 'XAI_MODEL',
    supportsTools: true,
    supportsVision: false,
    affinity: {
      assistant_fast: 90,
      assistant_reasoning: 89,
      assistant_tools: 85,
      draft_vision: 66,
      draft_copy: 84,
    },
    baseSpeedScore: 89,
    strengths: ['Fast responses', 'Reasoning fallback', 'Concise answers'],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    company: 'OpenRouter',
    protocol: 'openai-compatible',
    defaultModel: 'openai/gpt-4.1-mini',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    baseUrlEnv: 'OPENROUTER_BASE_URL',
    modelEnv: 'OPENROUTER_MODEL',
    supportsTools: true,
    supportsVision: true,
    affinity: {
      assistant_fast: 86,
      assistant_reasoning: 89,
      assistant_tools: 89,
      draft_vision: 86,
      draft_copy: 88,
    },
    baseSpeedScore: 82,
    strengths: ['One key for 100+ models', 'Built-in provider routing', 'Ideal failover hub'],
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    company: 'OpenCode',
    protocol: 'openai-compatible',
    defaultModel: 'gpt-4.1-mini',
    defaultBaseUrl: 'https://opencode.ai/zen/v1',
    apiKeyEnv: 'OPENCODE_API_KEY',
    baseUrlEnv: 'OPENCODE_BASE_URL',
    modelEnv: 'OPENCODE_MODEL',
    allowLocalBaseUrl: true,
    supportsTools: true,
    supportsVision: false,
    affinity: {
      assistant_fast: 82,
      assistant_reasoning: 84,
      assistant_tools: 83,
      draft_vision: 62,
      draft_copy: 80,
    },
    baseSpeedScore: 80,
    strengths: ['OpenCode Zen gateway', 'OpenAI-compatible API', 'Easy model swap'],
  },
  {
    id: 'codex',
    label: 'Codex',
    company: 'OpenAI Codex',
    protocol: 'openai-compatible',
    defaultModel: 'gpt-4.1',
    defaultBaseUrl: 'https://api.openai.com/v1',
    apiKeyEnv: 'CODEX_API_KEY',
    fallbackApiKeyEnv: 'OPENAI_API_KEY',
    baseUrlEnv: 'CODEX_BASE_URL',
    modelEnv: 'CODEX_MODEL',
    allowLocalBaseUrl: true,
    supportsTools: true,
    supportsVision: true,
    affinity: {
      assistant_fast: 79,
      assistant_reasoning: 93,
      assistant_tools: 91,
      draft_vision: 84,
      draft_copy: 87,
    },
    baseSpeedScore: 76,
    strengths: ['Structured precision', 'Complex catalog ops', 'Strict schema output'],
  },
  {
    id: 'custom',
    label: 'Custom / Local PC',
    company: 'Self-Hosted',
    protocol: 'openai-compatible',
    defaultModel: 'llama3.2',
    apiKeyEnv: 'CUSTOM_AI_API_KEY',
    baseUrlEnv: 'CUSTOM_AI_BASE_URL',
    modelEnv: 'CUSTOM_AI_MODEL',
    allowLocalBaseUrl: true,
    apiKeyOptional: true,
    supportsTools: true,
    supportsVision: false,
    affinity: {
      assistant_fast: 78,
      assistant_reasoning: 74,
      assistant_tools: 72,
      draft_vision: 60,
      draft_copy: 73,
    },
    baseSpeedScore: 78,
    strengths: ['Ollama / LM Studio / vLLM', 'Zero API cost', 'Private self-hosted'],
  },
];

const PROVIDER_BY_ID = new Map<AiProviderId, ProviderDefinition>(
  PROVIDER_DEFINITIONS.map((def) => [def.id, def])
);

const METADATA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.goog',
]);

export function sanitizeProviderId(raw: unknown): AiProviderId | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase() as AiProviderId;
  return PROVIDER_BY_ID.has(normalized) ? normalized : undefined;
}

export function sanitizeRoutingStrategy(raw: unknown): AiRoutingStrategy {
  if (typeof raw !== 'string') return 'auto';
  const normalized = raw.trim().toLowerCase() as AiRoutingStrategy;
  return (VALID_ROUTING_STRATEGIES as readonly string[]).includes(normalized)
    ? normalized
    : 'auto';
}

function isBoolEnvTrue(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  const v = raw.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes') return true;
  if (v === 'false' || v === '0' || v === 'no') return false;
  return fallback;
}

function validateSafeBaseUrl(
  raw: string | undefined,
  allowLocal: boolean
): { url: string | null; host: string | null; isLocal: boolean; error?: string } {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return { url: null, host: null, isLocal: false };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { url: null, host: null, isLocal: false, error: 'Invalid base URL format.' };
  }

  if (parsed.username || parsed.password) {
    return { url: null, host: null, isLocal: false, error: 'Credentials in URL are forbidden.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (METADATA_HOSTS.has(host) || host.startsWith('169.254.')) {
    return { url: null, host: null, isLocal: false, error: 'Blocked metadata address.' };
  }

  const isLoopback =
    host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  const isPrivateLan =
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host.endsWith('.local');
  const isLocal = isLoopback || isPrivateLan;

  if (parsed.protocol === 'http:') {
    if (!allowLocal || !isLocal) {
      return {
        url: null,
        host: null,
        isLocal,
        error: 'HTTP is only permitted for local/LAN custom model endpoints.',
      };
    }
  } else if (parsed.protocol !== 'https:') {
    return { url: null, host: null, isLocal: false, error: 'Only HTTPS/HTTP protocols allowed.' };
  }

  if (isLocal && !allowLocal) {
    return { url: null, host: null, isLocal: true, error: 'Local host not permitted for this provider.' };
  }

  return {
    url: `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`,
    host: parsed.host,
    isLocal,
  };
}

export interface ResolvedProviderConfig {
  def: ProviderDefinition;
  label: string;
  apiKey: string;
  baseUrl: string;
  baseUrlHost: string | null;
  model: string;
  isLocal: boolean;
  supportsTools: boolean;
  supportsVision: boolean;
  configured: boolean;
  missingEnvVars: string[];
  configError?: string;
}

export function resolveProviderConfig(
  id: AiProviderId,
  env: NodeJS.ProcessEnv = process.env
): ResolvedProviderConfig {
  const def = PROVIDER_BY_ID.get(id)!;
  const label =
    id === 'custom' && env.CUSTOM_AI_NAME?.trim()
      ? env.CUSTOM_AI_NAME.trim().slice(0, 40)
      : def.label;

  const primaryKey = String(env[def.apiKeyEnv] || '').trim();
  const fallbackKey =
    def.fallbackApiKeyEnv && env[def.modelEnv]?.trim()
      ? String(env[def.fallbackApiKeyEnv] || '').trim()
      : '';
  const apiKey = primaryKey || fallbackKey;

  const model = String(env[def.modelEnv] || '').trim() || def.defaultModel;
  const rawBaseUrl =
    (def.baseUrlEnv ? String(env[def.baseUrlEnv] || '').trim() : '') || def.defaultBaseUrl || '';

  const supportsTools =
    id === 'custom' ? isBoolEnvTrue(env.CUSTOM_AI_TOOLS, def.supportsTools) : def.supportsTools;
  const supportsVision =
    id === 'custom' ? isBoolEnvTrue(env.CUSTOM_AI_VISION, def.supportsVision) : def.supportsVision;

  const missingEnvVars: string[] = [];

  if (def.protocol === 'gemini') {
    if (!apiKey) missingEnvVars.push(def.apiKeyEnv);
    return {
      def,
      label,
      apiKey,
      baseUrl: '',
      baseUrlHost: 'generativelanguage.googleapis.com',
      model,
      isLocal: false,
      supportsTools,
      supportsVision,
      configured: Boolean(apiKey),
      missingEnvVars,
    };
  }

  const baseCheck = validateSafeBaseUrl(rawBaseUrl, Boolean(def.allowLocalBaseUrl));
  if (!rawBaseUrl && def.baseUrlEnv) {
    missingEnvVars.push(def.baseUrlEnv);
  }
  // Require explicit CODEX_MODEL or CODEX_API_KEY so Codex doesn't silently duplicate OpenAI
  if (id === 'codex' && !primaryKey && !env.CODEX_MODEL?.trim()) {
    missingEnvVars.push(def.apiKeyEnv);
  } else if (!apiKey && !def.apiKeyOptional) {
    missingEnvVars.push(def.apiKeyEnv);
  }

  const configured =
    Boolean(baseCheck.url) &&
    !baseCheck.error &&
    (Boolean(apiKey) || Boolean(def.apiKeyOptional)) &&
    !(id === 'codex' && !primaryKey && !env.CODEX_MODEL?.trim());

  return {
    def,
    label,
    apiKey,
    baseUrl: baseCheck.url || '',
    baseUrlHost: baseCheck.host,
    model,
    isLocal: baseCheck.isLocal,
    supportsTools,
    supportsVision,
    configured,
    missingEnvVars,
    configError: baseCheck.error,
  };
}

export function resolveAllProviderConfigs(
  env: NodeJS.ProcessEnv = process.env
): ResolvedProviderConfig[] {
  return PROVIDER_DEFINITIONS.map((def) => resolveProviderConfig(def.id, env));
}

export function hasAnyConfiguredAiProvider(env: NodeJS.ProcessEnv = process.env): boolean {
  return resolveAllProviderConfigs(env).some((c) => c.configured);
}

// ---------------------------------------------------------------------------
// Rolling Health & Latency Tracker (in-memory per server instance)
// ---------------------------------------------------------------------------

interface ProviderHealthMetrics {
  avgLatencyMs: number | null;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  cooldownUntilMs: number;
  lastErrorSummary: string | null;
}

const healthMap = new Map<AiProviderId, ProviderHealthMetrics>();

function getOrCreateMetrics(id: AiProviderId): ProviderHealthMetrics {
  let entry = healthMap.get(id);
  if (!entry) {
    entry = {
      avgLatencyMs: null,
      successCount: 0,
      failureCount: 0,
      consecutiveFailures: 0,
      cooldownUntilMs: 0,
      lastErrorSummary: null,
    };
    healthMap.set(id, entry);
  }
  return entry;
}

export function resetRouterHealthState(): void {
  healthMap.clear();
}

export function sanitizeProviderError(err: unknown): {
  summary: string;
  cooldownMs: number;
  statusCode?: number;
} {
  const statusCode =
    err && typeof err === 'object' && 'statusCode' in err && typeof (err as { statusCode?: unknown }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : undefined;
  const rawMsg = err instanceof Error ? err.message : String(err || 'Provider error');
  // Scrub anything resembling API keys/tokens before surfacing to UI
  const scrubbed = rawMsg
    .replace(/\b(sk|AIza|xai|gsk|op)[A-Za-z0-9_\-]{12,}\b/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .slice(0, 140);

  if (statusCode === 401 || statusCode === 403 || /unauthoriz|invalid api key|forbidden/i.test(rawMsg)) {
    return { summary: 'API key rejected (401/403)', cooldownMs: 5 * 60_000, statusCode };
  }
  if (statusCode === 429 || /rate.?limit|quota|too many requests/i.test(rawMsg)) {
    return { summary: 'Rate limited / quota reached (429)', cooldownMs: 60_000, statusCode };
  }
  if (statusCode === 404 || /model.*not found/i.test(rawMsg)) {
    return { summary: 'Model endpoint not found (404)', cooldownMs: 3 * 60_000, statusCode };
  }
  if (/abort|timeout|timed out/i.test(rawMsg)) {
    return { summary: 'Request timed out', cooldownMs: 30_000, statusCode };
  }
  if (statusCode && statusCode >= 500) {
    return { summary: `Provider server error (${statusCode})`, cooldownMs: 30_000, statusCode };
  }
  return { summary: scrubbed || 'Provider unavailable', cooldownMs: 25_000, statusCode };
}

export function recordProviderOutcome(
  id: AiProviderId,
  outcome: { ok: true; latencyMs: number } | { ok: false; err: unknown },
  nowMs: number = Date.now()
): void {
  const m = getOrCreateMetrics(id);
  if (outcome.ok) {
    const safeLat = Math.max(1, Math.round(outcome.latencyMs));
    m.avgLatencyMs = m.avgLatencyMs === null ? safeLat : Math.round(m.avgLatencyMs * 0.65 + safeLat * 0.35);
    m.successCount += 1;
    m.consecutiveFailures = 0;
    m.cooldownUntilMs = 0;
    m.lastErrorSummary = null;
  } else {
    const errVal = 'err' in outcome ? outcome.err : undefined;
    const info = sanitizeProviderError(errVal);
    m.failureCount += 1;
    m.consecutiveFailures += 1;
    const multiplier = Math.min(4, m.consecutiveFailures);
    m.cooldownUntilMs = nowMs + info.cooldownMs * multiplier;
    m.lastErrorSummary = info.summary;
  }
}

export function getAiProvidersStatus(
  env: NodeJS.ProcessEnv = process.env,
  nowMs: number = Date.now()
): AiProviderPublicStatus[] {
  return resolveAllProviderConfigs(env).map((cfg) => {
    const m = getOrCreateMetrics(cfg.def.id);
    const inCooldown = m.cooldownUntilMs > nowMs;
    const healthState: AiProviderPublicStatus['healthState'] = !cfg.configured
      ? 'unconfigured'
      : inCooldown
        ? 'cooldown'
        : m.consecutiveFailures > 0
          ? 'degraded'
          : 'healthy';
    return {
      id: cfg.def.id,
      label: cfg.label,
      company: cfg.def.company,
      protocol: cfg.def.protocol,
      configured: cfg.configured,
      model: cfg.model,
      supportsTools: cfg.supportsTools,
      supportsVision: cfg.supportsVision,
      isLocal: cfg.isLocal,
      healthState,
      avgLatencyMs: m.avgLatencyMs,
      successCount: m.successCount,
      failureCount: m.failureCount,
      cooldownUntil: inCooldown ? new Date(m.cooldownUntilMs).toISOString() : null,
      lastErrorSummary: cfg.configError || m.lastErrorSummary,
      missingEnvVars: cfg.missingEnvVars,
      strengths: cfg.def.strengths,
      baseUrlHost: cfg.baseUrlHost,
    };
  });
}

// ---------------------------------------------------------------------------
// Task Classification & Adaptive Provider Ranking
// ---------------------------------------------------------------------------

export function classifyAssistantTask(message: string): AiTaskProfile {
  const lower = String(message || '').toLowerCase();
  if (
    /\b(compare|rank|analyz|strategy|profit|margin|why|explain|reason|winter|summer|recommend|suggest|best)\b|তুলনা|র‍্যাঙ্ক|কেন|ব্যাখ্যা|ভালো কোনটা|লাভ|সাজেস্ট|খুঁজে দাও/.test(
      lower
    )
  ) {
    return 'assistant_reasoning';
  }
  if (
    /\b(import|add|create|edit|update|change|price|title|slug|seo|publish|live|unpublish|archive|draft)\b|যোগ করো|ইমপোর্ট|বদলাও|পরিবর্তন|দাম|টাইটেল|লাইভ|আর্কাইভ|ড্রাফট/.test(
      lower
    )
  ) {
    return 'assistant_tools';
  }
  if (message.trim().length <= 60) {
    return 'assistant_fast';
  }
  return 'assistant_tools';
}

function parseProviderOrder(env: NodeJS.ProcessEnv): AiProviderId[] {
  const raw = String(env.AI_PROVIDER_ORDER || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => sanitizeProviderId(s))
    .filter((id): id is AiProviderId => Boolean(id));
}

export function rankCandidateProviders(params: {
  taskProfile: AiTaskProfile;
  strategy: AiRoutingStrategy;
  preferredProvider?: AiProviderId;
  requireTools?: boolean;
  preferVision?: boolean;
  env?: NodeJS.ProcessEnv;
  nowMs?: number;
}): { candidates: ResolvedProviderConfig[]; reason: string } {
  const env = params.env ?? process.env;
  const nowMs = params.nowMs ?? Date.now();
  const customOrder = parseProviderOrder(env);

  const configured = resolveAllProviderConfigs(env).filter((cfg) => {
    if (!cfg.configured) return false;
    if (params.requireTools && !cfg.supportsTools) return false;
    return true;
  });

  if (configured.length === 0) {
    return { candidates: [], reason: 'No configured AI provider available.' };
  }

  const scored = configured.map((cfg) => {
    const m = getOrCreateMetrics(cfg.def.id);
    const inCooldown = m.cooldownUntilMs > nowMs;
    const affinity = cfg.def.affinity[params.taskProfile] ?? 75;
    const visionBonus = params.preferVision ? (cfg.supportsVision ? 12 : -15) : 0;

    // Observed speed score (0..100): 600ms -> ~98, 4000ms -> ~40, 10000ms -> ~15
    const speedScore =
      m.avgLatencyMs !== null
        ? Math.max(10, Math.min(100, Math.round(110 - m.avgLatencyMs / 95)))
        : cfg.def.baseSpeedScore;

    const total = m.successCount + m.failureCount;
    const reliabilityScore = total > 0 ? Math.round((m.successCount / total) * 100) : 90;

    let score: number;
    if (params.strategy === 'fastest') {
      score = speedScore * 0.65 + reliabilityScore * 0.25 + affinity * 0.1;
    } else if (params.strategy === 'quality') {
      score = affinity * 0.72 + reliabilityScore * 0.2 + speedScore * 0.08;
    } else {
      // 'auto' & 'manual' base adaptive blend
      score = affinity * 0.48 + speedScore * 0.3 + reliabilityScore * 0.22;
    }

    score += visionBonus;

    // Optional AI_PROVIDER_ORDER tie-breaker / boost
    const orderIdx = customOrder.indexOf(cfg.def.id);
    if (orderIdx >= 0) {
      score += Math.max(0, 18 - orderIdx * 3);
    }

    // Strongly demote providers currently in cooldown, while still keeping them as last-resort failover
    if (inCooldown) {
      score -= 1000;
    }

    // Manual override pins chosen provider first (still keeps others behind for failover)
    if (params.preferredProvider && cfg.def.id === params.preferredProvider) {
      score += inCooldown && params.strategy !== 'manual' ? 0 : 2000;
    }

    return { cfg, score, inCooldown, speedScore };
  });

  scored.sort((a, b) => b.score - a.score);

  const top = scored[0].cfg;
  let reason: string;
  if (params.preferredProvider && top.def.id === params.preferredProvider) {
    reason = `Selected preferred provider (${top.label})`;
  } else if (params.strategy === 'fastest') {
    reason = `Fastest healthy model for ${params.taskProfile.replace(/_/g, ' ')}`;
  } else if (params.strategy === 'quality') {
    reason = `Highest-quality model for ${params.taskProfile.replace(/_/g, ' ')}`;
  } else {
    reason = `Adaptive auto-route (${params.taskProfile.replace(/_/g, ' ')})`;
  }

  return {
    candidates: scored.map((s) => s.cfg),
    reason,
  };
}

// ---------------------------------------------------------------------------
// Provider-Agnostic Canonical Chat Types & Adapters
// ---------------------------------------------------------------------------

export interface CanonicalToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type CanonicalMessage =
  | { role: 'user'; text: string }
  | {
      role: 'assistant';
      text: string;
      toolCalls?: CanonicalToolCall[];
      /** Raw Gemini interaction steps preserved verbatim so thought steps and thought_signature survive stateless tool replay. */
      geminiSteps?: Array<Record<string, unknown>>;
    }
  | { role: 'tool'; callId: string; name: string; content: string };

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatTurnResponse {
  text: string;
  toolCalls: CanonicalToolCall[];
  /** Raw Gemini interaction steps returned for this turn (when answered by Gemini). */
  geminiSteps?: Array<Record<string, unknown>>;
}

class HttpProviderError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'HttpProviderError';
    this.statusCode = statusCode;
  }
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }
    if (!res.ok) {
      const errObj = parsed.error as { message?: unknown } | undefined;
      const msg =
        (errObj && typeof errObj.message === 'string' && errObj.message) ||
        `HTTP ${res.status}`;
      throw new HttpProviderError(res.status, msg.slice(0, 200));
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (match && match[1]) return match[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function safeParseToolArgs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

// --- 1. Gemini Adapter (existing @google/genai Interactions API) ---

export function toGeminiInput(messages: CanonicalMessage[]): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const msg of messages) {
    if (msg.role === 'user') {
      out.push({ type: 'user_input', content: [{ type: 'text', text: msg.text }] });
    } else if (msg.role === 'assistant') {
      if (msg.geminiSteps && msg.geminiSteps.length > 0) {
        // Replay exact Gemini steps (thought, thought_signature, function_call, model_output) verbatim.
        out.push(...msg.geminiSteps);
      } else if (msg.toolCalls && msg.toolCalls.length > 0) {
        for (const call of msg.toolCalls) {
          out.push({
            type: 'function_call',
            id: call.id,
            name: call.name,
            arguments: call.arguments,
          });
        }
      } else if (msg.text) {
        out.push({ type: 'model_output', content: [{ type: 'text', text: msg.text }] });
      }
    } else if (msg.role === 'tool') {
      out.push({
        type: 'function_result',
        call_id: msg.callId,
        name: msg.name,
        result: msg.content,
      });
    }
  }
  return out;
}

async function callGeminiChat(
  cfg: ResolvedProviderConfig,
  params: {
    systemInstruction: string;
    messages: CanonicalMessage[];
    tools: ToolDeclaration[];
  }
): Promise<ChatTurnResponse> {
  const ai = new GoogleGenAI({
    apiKey: cfg.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const geminiTools = params.tools.map((t) => ({
    type: 'function',
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
  const interaction = await ai.interactions.create({
    model: cfg.model,
    system_instruction: params.systemInstruction,
    input: toGeminiInput(params.messages) as never,
    tools: geminiTools as never,
    store: false,
  });

  const steps = Array.isArray((interaction as { steps?: unknown }).steps)
    ? (interaction as { steps: Array<Record<string, unknown>> }).steps.filter(
        (s): s is Record<string, unknown> => Boolean(s && typeof s === 'object' && !Array.isArray(s))
      )
    : [];
  const toolCalls: CanonicalToolCall[] = [];
  for (const step of steps) {
    if (step.type === 'function_call') {
      toolCalls.push({
        id: String(step.id || `call_${toolCalls.length}`),
        name: String(step.name || ''),
        arguments: safeParseToolArgs(step.arguments),
      });
    }
  }
  return {
    text: String((interaction as { output_text?: string }).output_text || ''),
    toolCalls,
    ...(steps.length > 0 ? { geminiSteps: steps } : {}),
  };
}

async function callGeminiDraft(
  cfg: ResolvedProviderConfig,
  params: {
    systemInstruction: string;
    promptText: string;
    images: Array<{ mimeType: string; data: string }>;
    responseSchema: Record<string, unknown>;
  }
): Promise<Record<string, unknown>> {
  const ai = new GoogleGenAI({
    apiKey: cfg.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const input: Array<Record<string, unknown>> = [{ type: 'text', text: params.promptText }];
  for (const img of params.images) {
    input.push({ type: 'image', mime_type: img.mimeType, data: img.data });
  }
  const interaction = await ai.interactions.create({
    model: cfg.model,
    system_instruction: params.systemInstruction,
    input: input as never,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: params.responseSchema,
    },
  });
  const text = String((interaction as { output_text?: string }).output_text || '');
  if (!text.trim()) throw new Error('Empty response from Gemini.');
  const parsed = JSON.parse(stripJsonCodeFences(text));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid JSON structure from Gemini.');
  }
  return parsed as Record<string, unknown>;
}

// --- 2. Anthropic (Claude) Messages API Adapter ---

function toAnthropicMessages(messages: CanonicalMessage[]): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const msg of messages) {
    if (msg.role === 'user') {
      out.push({ role: 'user', content: msg.text });
    } else if (msg.role === 'assistant') {
      const blocks: Array<Record<string, unknown>> = [];
      if (msg.text) blocks.push({ type: 'text', text: msg.text });
      for (const tc of msg.toolCalls || []) {
        blocks.push({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.arguments });
      }
      out.push({ role: 'assistant', content: blocks.length > 0 ? blocks : msg.text || '...' });
    } else if (msg.role === 'tool') {
      const toolBlock = {
        type: 'tool_result',
        tool_use_id: msg.callId,
        content: msg.content,
      };
      const prev = out[out.length - 1];
      if (prev && prev.role === 'user' && Array.isArray(prev.content)) {
        (prev.content as Array<Record<string, unknown>>).push(toolBlock);
      } else {
        out.push({ role: 'user', content: [toolBlock] });
      }
    }
  }
  return out;
}

async function callAnthropicChat(
  cfg: ResolvedProviderConfig,
  params: {
    systemInstruction: string;
    messages: CanonicalMessage[];
    tools: ToolDeclaration[];
  },
  timeoutMs: number
): Promise<ChatTurnResponse> {
  const endpoint = `${cfg.baseUrl}/messages`;
  const payload = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 2048,
        system: params.systemInstruction,
        messages: toAnthropicMessages(params.messages),
        tools: params.tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.parameters,
        })),
      }),
    },
    timeoutMs
  );

  const blocks = Array.isArray(payload.content)
    ? (payload.content as Array<Record<string, unknown>>)
    : [];
  const texts: string[] = [];
  const toolCalls: CanonicalToolCall[] = [];
  for (const b of blocks) {
    if (b.type === 'text' && typeof b.text === 'string') {
      texts.push(b.text);
    } else if (b.type === 'tool_use') {
      toolCalls.push({
        id: String(b.id || `tool_${toolCalls.length}`),
        name: String(b.name || ''),
        arguments: safeParseToolArgs(b.input),
      });
    }
  }
  return { text: texts.join('\n').trim(), toolCalls };
}

async function callAnthropicDraft(
  cfg: ResolvedProviderConfig,
  params: {
    systemInstruction: string;
    promptText: string;
    images: Array<{ mimeType: string; data: string }>;
  },
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const endpoint = `${cfg.baseUrl}/messages`;
  const userContent: Array<Record<string, unknown>> = [];
  if (cfg.supportsVision) {
    for (const img of params.images) {
      userContent.push({
        type: 'image',
        source: { type: 'base64', media_type: img.mimeType, data: img.data },
      });
    }
  }
  userContent.push({ type: 'text', text: params.promptText });

  const payload = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 2048,
        system: params.systemInstruction,
        messages: [{ role: 'user', content: userContent }],
      }),
    },
    timeoutMs
  );

  const blocks = Array.isArray(payload.content)
    ? (payload.content as Array<Record<string, unknown>>)
    : [];
  const text = blocks
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => String(b.text))
    .join('\n');
  if (!text.trim()) throw new Error('Empty response from Claude.');
  const parsed = JSON.parse(stripJsonCodeFences(text));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid JSON structure from Claude.');
  }
  return parsed as Record<string, unknown>;
}

// --- 3. OpenAI-Compatible Chat Completions Adapter (OpenAI, DeepSeek, Grok, OpenRouter, OpenCode, Codex, Local PC) ---

function toOpenAiMessages(
  systemInstruction: string,
  messages: CanonicalMessage[]
): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [{ role: 'system', content: systemInstruction }];
  for (const msg of messages) {
    if (msg.role === 'user') {
      out.push({ role: 'user', content: msg.text });
    } else if (msg.role === 'assistant') {
      const item: Record<string, unknown> = {
        role: 'assistant',
        content: msg.text || (msg.toolCalls?.length ? null : ''),
      };
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        item.tool_calls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments),
          },
        }));
      }
      out.push(item);
    } else if (msg.role === 'tool') {
      out.push({
        role: 'tool',
        tool_call_id: msg.callId,
        name: msg.name,
        content: msg.content,
      });
    }
  }
  return out;
}

function buildOpenAiHeaders(cfg: ResolvedProviderConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey}`;
  }
  if (cfg.def.id === 'openrouter') {
    headers['HTTP-Referer'] = 'https://bazarmartbd.com';
    headers['X-Title'] = 'BazarMart BD Admin';
  }
  return headers;
}

async function callOpenAiCompatibleChat(
  cfg: ResolvedProviderConfig,
  params: {
    systemInstruction: string;
    messages: CanonicalMessage[];
    tools: ToolDeclaration[];
  },
  timeoutMs: number
): Promise<ChatTurnResponse> {
  const endpoint = `${cfg.baseUrl}/chat/completions`;
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: toOpenAiMessages(params.systemInstruction, params.messages),
    temperature: 0.2,
  };
  if (params.tools.length > 0 && cfg.supportsTools) {
    body.tools = params.tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));
    body.tool_choice = 'auto';
  }

  const payload = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: buildOpenAiHeaders(cfg),
      body: JSON.stringify(body),
    },
    timeoutMs
  );

  const choices = Array.isArray(payload.choices)
    ? (payload.choices as Array<Record<string, unknown>>)
    : [];
  const message = (choices[0]?.message || {}) as Record<string, unknown>;
  const rawContent = message.content;
  const text =
    typeof rawContent === 'string'
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent
            .map((p) => (p && typeof p === 'object' && 'text' in p ? String((p as { text: unknown }).text) : ''))
            .join('\n')
        : '';

  const rawToolCalls = Array.isArray(message.tool_calls)
    ? (message.tool_calls as Array<Record<string, unknown>>)
    : [];
  const toolCalls: CanonicalToolCall[] = rawToolCalls.map((tc, idx) => {
    const fn = (tc.function || {}) as Record<string, unknown>;
    return {
      id: String(tc.id || `call_${idx}`),
      name: String(fn.name || ''),
      arguments: safeParseToolArgs(fn.arguments),
    };
  });

  return { text: text.trim(), toolCalls };
}

async function callOpenAiCompatibleDraft(
  cfg: ResolvedProviderConfig,
  params: {
    systemInstruction: string;
    promptText: string;
    images: Array<{ mimeType: string; data: string }>;
  },
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const endpoint = `${cfg.baseUrl}/chat/completions`;
  const userContent =
    cfg.supportsVision && params.images.length > 0
      ? [
          { type: 'text', text: params.promptText },
          ...params.images.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.data}` },
          })),
        ]
      : params.promptText;

  const payload = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: buildOpenAiHeaders(cfg),
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: params.systemInstruction },
          { role: 'user', content: userContent },
        ],
      }),
    },
    timeoutMs
  );

  const choices = Array.isArray(payload.choices)
    ? (payload.choices as Array<Record<string, unknown>>)
    : [];
  const message = (choices[0]?.message || {}) as Record<string, unknown>;
  const text = typeof message.content === 'string' ? message.content : '';
  if (!text.trim()) throw new Error(`Empty response from ${cfg.label}.`);
  const parsed = JSON.parse(stripJsonCodeFences(text));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid JSON structure from ${cfg.label}.`);
  }
  return parsed as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Public Failover Execution Entry Points
// ---------------------------------------------------------------------------

export async function runChatTurnWithFailover(params: {
  systemInstruction: string;
  messages: CanonicalMessage[];
  tools: ToolDeclaration[];
  taskProfile: AiTaskProfile;
  strategy?: AiRoutingStrategy;
  preferredProvider?: AiProviderId;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  /** Optional custom invoker for unit testing */
  invokeProvider?: (cfg: ResolvedProviderConfig) => Promise<ChatTurnResponse>;
}): Promise<{ response: ChatTurnResponse; meta: AiRoutingDecisionMeta }> {
  const strategy = params.strategy ?? 'auto';
  const timeoutMs = params.timeoutMs ?? 25_000;
  const { candidates, reason } = rankCandidateProviders({
    taskProfile: params.taskProfile,
    strategy,
    preferredProvider: params.preferredProvider,
    requireTools: params.tools.length > 0,
    env: params.env,
  });

  if (candidates.length === 0) {
    throw new Error(
      'No AI provider is configured on the server. Set GEMINI_API_KEY, ANTHROPIC_API_KEY, OPENAI_API_KEY, DEEPSEEK_API_KEY, XAI_API_KEY, OPENROUTER_API_KEY, OPENCODE_API_KEY, CODEX_API_KEY, or CUSTOM_AI_BASE_URL.'
    );
  }

  const failedProviders: Array<{ id: AiProviderId; reason: string }> = [];
  let lastError: unknown;

  for (const cfg of candidates) {
    const start = Date.now();
    try {
      const response = params.invokeProvider
        ? await params.invokeProvider(cfg)
        : cfg.def.protocol === 'gemini'
          ? await callGeminiChat(cfg, params)
          : cfg.def.protocol === 'anthropic'
            ? await callAnthropicChat(cfg, params, timeoutMs)
            : await callOpenAiCompatibleChat(cfg, params, timeoutMs);

      const latencyMs = Math.max(1, Date.now() - start);
      recordProviderOutcome(cfg.def.id, { ok: true, latencyMs });
      return {
        response,
        meta: {
          providerId: cfg.def.id,
          providerLabel: cfg.label,
          model: cfg.model,
          strategy,
          taskProfile: params.taskProfile,
          latencyMs,
          failoverAttempts: failedProviders.length,
          failedProviders,
          reason:
            failedProviders.length > 0
              ? `Auto-switched to ${cfg.label} after ${failedProviders.map((f) => f.id).join(', ')} failed`
              : reason,
        },
      };
    } catch (err) {
      lastError = err;
      const info = sanitizeProviderError(err);
      recordProviderOutcome(cfg.def.id, { ok: false, err });
      failedProviders.push({ id: cfg.def.id, reason: info.summary });
    }
  }

  const summary = failedProviders.map((f) => `${f.id}: ${f.reason}`).join(' | ');
  throw new Error(
    summary
      ? `All configured AI providers failed (${summary}).`
      : lastError instanceof Error
        ? lastError.message
        : 'All configured AI providers failed.'
  );
}

export async function runDraftWithFailover(params: {
  systemInstruction: string;
  promptText: string;
  images: Array<{ mimeType: string; data: string }>;
  responseSchema: Record<string, unknown>;
  strategy?: AiRoutingStrategy;
  preferredProvider?: AiProviderId;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  invokeProvider?: (cfg: ResolvedProviderConfig) => Promise<Record<string, unknown>>;
}): Promise<{ data: Record<string, unknown>; meta: AiRoutingDecisionMeta; visionSkipped?: boolean }> {
  const strategy = params.strategy ?? 'auto';
  const hasImages = params.images.length > 0;
  const taskProfile: AiTaskProfile = hasImages ? 'draft_vision' : 'draft_copy';
  const timeoutMs = params.timeoutMs ?? 30_000;

  const { candidates, reason } = rankCandidateProviders({
    taskProfile,
    strategy,
    preferredProvider: params.preferredProvider,
    requireTools: false,
    preferVision: hasImages,
    env: params.env,
  });

  if (candidates.length === 0) {
    throw new Error(
      'No AI provider is configured on the server. Set at least one provider API key or CUSTOM_AI_BASE_URL.'
    );
  }

  const failedProviders: Array<{ id: AiProviderId; reason: string }> = [];
  let lastError: unknown;

  for (const cfg of candidates) {
    const start = Date.now();
    try {
      const data = params.invokeProvider
        ? await params.invokeProvider(cfg)
        : cfg.def.protocol === 'gemini'
          ? await callGeminiDraft(cfg, params)
          : cfg.def.protocol === 'anthropic'
            ? await callAnthropicDraft(cfg, params, timeoutMs)
            : await callOpenAiCompatibleDraft(cfg, params, timeoutMs);

      const latencyMs = Math.max(1, Date.now() - start);
      recordProviderOutcome(cfg.def.id, { ok: true, latencyMs });
      return {
        data,
        visionSkipped: hasImages && !cfg.supportsVision,
        meta: {
          providerId: cfg.def.id,
          providerLabel: cfg.label,
          model: cfg.model,
          strategy,
          taskProfile,
          latencyMs,
          failoverAttempts: failedProviders.length,
          failedProviders,
          reason:
            failedProviders.length > 0
              ? `Auto-switched to ${cfg.label} after ${failedProviders.map((f) => f.id).join(', ')} failed`
              : reason,
        },
      };
    } catch (err) {
      lastError = err;
      const info = sanitizeProviderError(err);
      recordProviderOutcome(cfg.def.id, { ok: false, err });
      failedProviders.push({ id: cfg.def.id, reason: info.summary });
    }
  }

  const summary = failedProviders.map((f) => `${f.id}: ${f.reason}`).join(' | ');
  throw new Error(
    summary
      ? `All configured AI providers failed (${summary}).`
      : lastError instanceof Error
        ? lastError.message
        : 'All configured AI providers failed.'
  );
}
