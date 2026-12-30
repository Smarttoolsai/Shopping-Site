import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  classifyAssistantTask,
  getAiProvidersStatus,
  rankCandidateProviders,
  recordProviderOutcome,
  resetRouterHealthState,
  resolveProviderConfig,
  runChatTurnWithFailover,
  runDraftWithFailover,
  toGeminiInput,
} from './aiModelRouter';
import { handleAiAssistantRequest } from './aiAssistantService';
import type { DropbazarBdAdapter } from './supplier/DropbazarBdAdapter';

const stubAdapter: Pick<DropbazarBdAdapter, 'getProducts' | 'getProductById' | 'getConfigSummary'> = {
  getProducts: async () => ({ items: [] }),
  getProductById: async () => null,
  getConfigSummary: () => ({
    configured: false,
    webhookSecretConfigured: false,
    autoOrderEnabled: false,
    baseUrl: 'https://api.dropbazarbd.com',
    missingEnvVars: ['DROPBAZAR_API_TOKEN'],
  }),
};

describe('Multi-Provider Adaptive AI Router', () => {
  beforeEach(() => {
    resetRouterHealthState();
  });

  it('lists all 9 providers (including Claude, Gemini, DeepSeek, Grok, OpenRouter, OpenCode, Codex, ChatGPT, and Custom Local)', () => {
    const status = getAiProvidersStatus({});
    const ids = status.map((p) => p.id);
    assert.deepEqual(ids, [
      'gemini',
      'anthropic',
      'openai',
      'deepseek',
      'grok',
      'openrouter',
      'opencode',
      'codex',
      'custom',
    ]);
    assert.equal(status.every((p) => !p.configured), true);
  });

  it('supports local OpenAI-compatible model WITHOUT API key and blocks cloud metadata URLs', () => {
    const localCfg = resolveProviderConfig('custom', {
      CUSTOM_AI_NAME: 'My Ollama PC',
      CUSTOM_AI_BASE_URL: 'http://localhost:11434/v1',
      CUSTOM_AI_MODEL: 'qwen2.5:14b',
    });
    assert.equal(localCfg.configured, true);
    assert.equal(localCfg.isLocal, true);
    assert.equal(localCfg.label, 'My Ollama PC');
    assert.equal(localCfg.model, 'qwen2.5:14b');

    const metadataBlocked = resolveProviderConfig('custom', {
      CUSTOM_AI_BASE_URL: 'http://169.254.169.254/latest/meta-data',
    });
    assert.equal(metadataBlocked.configured, false);
    assert.match(metadataBlocked.configError || '', /metadata/i);

    const hostedHttpBlocked = resolveProviderConfig('openai', {
      OPENAI_API_KEY: 'sk-test-123456',
      OPENAI_BASE_URL: 'http://example.com/v1',
    });
    assert.equal(hostedHttpBlocked.configured, false);
  });

  it('classifies Bangla and English commands into appropriate task profiles', () => {
    assert.equal(classifyAssistantTask('Winter-এর ছেলেদের ১০টি পণ্য খুঁজে দাও'), 'assistant_reasoning');
    assert.equal(classifyAssistantTask('এই live পণ্যের দাম বদলাও'), 'assistant_tools');
    assert.equal(classifyAssistantTask('hello'), 'assistant_fast');
  });

  it('ranks providers by speed, quality, AI_PROVIDER_ORDER, and cooldown penalty', () => {
    const env: NodeJS.ProcessEnv = {
      GEMINI_API_KEY: 'k1',
      ANTHROPIC_API_KEY: 'k2',
      DEEPSEEK_API_KEY: 'k3',
    };

    // Quality strategy favors Claude for Bangla copywriting
    const qRank = rankCandidateProviders({
      taskProfile: 'draft_copy',
      strategy: 'quality',
      env,
    });
    assert.equal(qRank.candidates[0].def.id, 'anthropic');

    // Fastest strategy picks provider with lowest measured EWMA latency
    recordProviderOutcome('deepseek', { ok: true, latencyMs: 250 });
    recordProviderOutcome('anthropic', { ok: true, latencyMs: 4200 });
    recordProviderOutcome('gemini', { ok: true, latencyMs: 1800 });
    const fRank = rankCandidateProviders({
      taskProfile: 'assistant_fast',
      strategy: 'fastest',
      env,
    });
    assert.equal(fRank.candidates[0].def.id, 'deepseek');

    // Cooldown demotes failing provider below healthy ones
    recordProviderOutcome('deepseek', { ok: false, err: new Error('429 rate limit exceeded') });
    const afterFail = rankCandidateProviders({
      taskProfile: 'assistant_fast',
      strategy: 'fastest',
      env,
    });
    assert.notEqual(afterFail.candidates[0].def.id, 'deepseek');
    assert.equal(afterFail.candidates[afterFail.candidates.length - 1].def.id, 'deepseek');

    // Manual preference pins chosen provider first even in custom order
    const manualRank = rankCandidateProviders({
      taskProfile: 'assistant_tools',
      strategy: 'manual',
      preferredProvider: 'anthropic',
      env: { ...env, AI_PROVIDER_ORDER: 'gemini,deepseek,anthropic' },
    });
    assert.equal(manualRank.candidates[0].def.id, 'anthropic');
  });

  it('automatically fails over when the primary provider throws rate limit/network errors', async () => {
    const env: NodeJS.ProcessEnv = {
      GEMINI_API_KEY: 'k1',
      ANTHROPIC_API_KEY: 'k2',
      OPENROUTER_API_KEY: 'k3',
    };
    const attempted: string[] = [];

    const result = await runChatTurnWithFailover({
      systemInstruction: 'test',
      messages: [{ role: 'user', text: 'hi' }],
      tools: [],
      taskProfile: 'assistant_fast',
      strategy: 'auto',
      env,
      invokeProvider: async (cfg) => {
        attempted.push(cfg.def.id);
        if (cfg.def.id === 'gemini') {
          const e = new Error('Quota exceeded 429') as Error & { statusCode: number };
          e.statusCode = 429;
          throw e;
        }
        return { text: `Reply from ${cfg.label}`, toolCalls: [] };
      },
    });

    assert.equal(attempted[0], 'gemini');
    assert.equal(attempted.length, 2);
    assert.equal(result.meta.failoverAttempts, 1);
    assert.equal(result.meta.failedProviders[0].id, 'gemini');
    assert.match(result.response.text, /Reply from/);
  });

  it('flags visionSkipped warning when draft generation fails over to a text-only model', async () => {
    const env: NodeJS.ProcessEnv = {
      GEMINI_API_KEY: 'k1',
      DEEPSEEK_API_KEY: 'k2',
    };
    const out = await runDraftWithFailover({
      systemInstruction: 'test',
      promptText: 'product',
      images: [{ mimeType: 'image/jpeg', data: 'abc' }],
      responseSchema: {},
      env,
      invokeProvider: async (cfg) => {
        if (cfg.def.id === 'gemini') {
          throw new Error('503 Service unavailable');
        }
        return { nameEn: 'Fallback Product' };
      },
    });
    assert.equal(out.meta.providerId, 'deepseek');
    assert.equal(out.visionSkipped, true);
    assert.equal(out.meta.failoverAttempts, 1);
  });

  it('serves GET /api/admin/ai-assistant provider status strictly to admins without leaking secrets', async () => {
    const unauth = await handleAiAssistantRequest(
      { method: 'GET', action: 'providers', authHeader: null },
      {
        auth: {
          verifyTokenAndCheckAdmin: async () => ({
            ok: false,
            statusCode: 401,
            message: 'Missing token',
          }),
        },
        getApiKey: () => '',
        supplierAdapter: stubAdapter,
        draftDeps: {
          auth: {
            verifyTokenAndCheckAdmin: async () => ({
              ok: false,
              statusCode: 401,
              message: 'Missing token',
            }),
          },
          getApiKey: () => '',
        },
      }
    );
    assert.equal(unauth.statusCode, 401);

    const okRes = await handleAiAssistantRequest(
      { method: 'GET', action: 'providers', authHeader: 'Bearer valid' },
      {
        auth: {
          verifyTokenAndCheckAdmin: async () => ({
            ok: true,
            statusCode: 200,
            uid: 'admin-1',
            email: 'admin@example.com',
          }),
        },
        getApiKey: () => '',
        supplierAdapter: stubAdapter,
        draftDeps: {
          auth: {
            verifyTokenAndCheckAdmin: async () => ({
              ok: true,
              statusCode: 200,
              uid: 'admin-1',
              email: 'admin@example.com',
            }),
          },
          getApiKey: () => '',
        },
      }
    );
    assert.equal(okRes.statusCode, 200);
    const body = okRes.body as {
      ok: boolean;
      providers: Array<{ id: string }>;
      totalCount: number;
    };
    assert.equal(body.ok, true);
    assert.equal(body.totalCount, 9);
    assert.equal(JSON.stringify(body).includes('apiKey'), false);
  });

  it('replays raw Gemini steps including thought and thought_signature during tool continuation', () => {
    const rawSteps: Array<Record<string, unknown>> = [
      { type: 'thought', signature: 'sig-thought-1', summary: [{ type: 'text', text: 'Checking catalog' }] },
      {
        type: 'function_call',
        id: 'call-1',
        name: 'search_supplier_products',
        arguments: { query: 'winter men' },
        thought_signature: 'sig-call-1',
      },
    ];
    const input = toGeminiInput([
      { role: 'user', text: 'Winter-এর ছেলেদের ১০টি পণ্য খুঁজে দাও' },
      {
        role: 'assistant',
        text: '',
        toolCalls: [{ id: 'call-1', name: 'search_supplier_products', arguments: { query: 'winter men' } }],
        geminiSteps: rawSteps,
      },
      { role: 'tool', callId: 'call-1', name: 'search_supplier_products', content: '{"items":[]}' },
    ]);
    assert.equal(input.length, 4);
    assert.deepEqual(input[1], rawSteps[0]);
    assert.deepEqual(input[2], rawSteps[1]);
    assert.equal(input[2].thought_signature, 'sig-call-1');
    assert.equal(input[3].type, 'function_result');
    assert.equal(input[3].call_id, 'call-1');
  });
});
