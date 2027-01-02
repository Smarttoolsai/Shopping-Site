import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  AssistantChatMessage,
  AssistantProductSnapshot,
  AssistantProposedEdit,
} from '../../types/aiAssistant';
import type { AdminProduct, Category, PricingMarginType } from '../../types/commerce';
import {
  loadAiRoutingPreference,
  sendProductEditorAiMessage,
} from '../../utils/aiAssistantClient';

interface ProductEditorAiChatProps {
  focusedProduct: AssistantProductSnapshot;
  blockingErrors: string[];
  needsSizeVariant: boolean;
  categories: Category[];
  existingProducts: AdminProduct[];
  margin: { type: PricingMarginType; value: number };
  lang: 'en' | 'bn';
  busy: boolean;
  canUndo: boolean;
  onUndo: () => void;
  onApplySnapshot: (snapshot: AssistantProductSnapshot, options?: { saveLive?: boolean }) => void;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ProductEditorAiChat: React.FC<ProductEditorAiChatProps> = ({
  focusedProduct,
  blockingErrors,
  needsSizeVariant,
  categories,
  existingProducts,
  margin,
  lang,
  busy,
  canUndo,
  onUndo,
  onApplySnapshot,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const [messages, setMessages] = useState<AssistantChatMessage[]>(() => [
    {
      id: 'welcome-product',
      role: 'assistant',
      timestamp: new Date().toISOString(),
      text: isBn
        ? `হ্যালো! আমি "${focusedProduct.name || 'নতুন পণ্য'}"-এর AI সহায়ক। বাংলা বা ইংরেজিতে যা বলবেন আমি এই পণ্যের ফর্মের ভেতরেই তৈরি করে দেব — যেমন নাম, বাংলা বিবরণ, SEO, ট্যাগ, দাম, ফিচার, বা আপনার বলে দেওয়া সাইজ/কালার। আপনার ক্লিক ছাড়া কিছুই সেভ বা পরিবর্তন হবে না।`
        : `Hi! I’m your AI helper for "${focusedProduct.name || 'this product'}". Tell me what you want to update in Bangla, Banglish, or English — title, Bangla description, SEO, tags, pricing, features, or exact sizes/colors. Nothing changes until you click Apply.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [appliedMsgIds, setAppliedMsgIds] = useState<Record<string, boolean>>({});
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const quickPrompts = useMemo(() => {
    const prompts: string[] = [];
    if (needsSizeVariant) {
      prompts.push(
        isBn
          ? 'Live করতে কি কি বাকি আছে?'
          : 'What is missing to publish this live?'
      );
    }
    prompts.push(
      isBn
        ? 'এই পণ্যের নাম, বিবরণ ও SEO সব সুন্দর করে দাও'
        : 'Polish title, description, and SEO for this product'
    );
    if (!focusedProduct.nameBn || !focusedProduct.descriptionBn) {
      prompts.push(
        isBn
          ? 'সুন্দর বাংলা নাম ও বিবরণ লিখে দাও'
          : 'Write a clear Bangla title and description'
      );
    }
    if (focusedProduct.features.length === 0) {
      prompts.push(
        isBn
          ? 'আকর্ষণীয় ফিচার ও হাইলাইটস যোগ করো'
          : 'Add clear bullet highlights from the product details'
      );
    }
    if (focusedProduct.supplierCost > 0) {
      prompts.push(
        isBn
          ? 'মার্জিন অনুযায়ী সঠিক বিক্রয় মূল্য হিসাব করো'
          : 'Calculate the recommended selling price from cost'
      );
    }
    return prompts.slice(0, 4);
  }, [
    isBn,
    needsSizeVariant,
    focusedProduct.nameBn,
    focusedProduct.descriptionBn,
    focusedProduct.features.length,
    focusedProduct.supplierCost,
  ]);

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;

    const userMsg: AssistantChatMessage = {
      id: `pu-${Date.now().toString(36)}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!promptOverride) setInput('');
    setSending(true);

    try {
      const history = messages
        .filter((m) => m.id !== 'welcome-product' && !m.error)
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));
      const routingPref = loadAiRoutingPreference();

      const res = await sendProductEditorAiMessage({
        message: text,
        history,
        categories,
        focusedProduct,
        focusedProductIssues: blockingErrors,
        existingProducts,
        margin,
        routingStrategy: routingPref.strategy,
        preferredProvider: routingPref.preferredProvider,
      });

      const assistantMsg: AssistantChatMessage = {
        id: `pa-${Date.now().toString(36)}`,
        role: 'assistant',
        text: res.reply,
        timestamp: new Date().toISOString(),
        bundle: res.bundle,
        meta: res.meta,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : isBn
          ? 'AI সহায়কের সাথে যোগাযোগ করা যায়নি।'
          : 'Could not reach the AI assistant.';
      setMessages((prev) => [
        ...prev,
        {
          id: `pe-${Date.now().toString(36)}`,
          role: 'assistant',
          text: errText,
          timestamp: new Date().toISOString(),
          error: true,
        },
      ]);
      showToast(errText, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleApplyEdit = (
    msgId: string,
    edit: AssistantProposedEdit,
    saveLive = false
  ) => {
    onApplySnapshot(edit.after, { saveLive });
    setAppliedMsgIds((prev) => ({ ...prev, [`${msgId}:${edit.productId}`]: true }));
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-white overflow-hidden flex flex-col min-h-[420px] max-h-[64vh]">
      {/* Chat Header */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#0B5FD7] to-[#0E3F8F] text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#FFD24C]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">
              {isBn ? 'এই পণ্যের AI চ্যাট' : 'Product AI Chat'}
            </p>
            <p className="text-[10px] text-blue-100 truncate">
              {focusedProduct.name || (isBn ? 'নতুন পণ্য' : 'New product')}
              {focusedProduct.sku ? ` · ${focusedProduct.sku}` : ''}
            </p>
          </div>
        </div>
        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="h-7 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isBn ? 'আগের অবস্থায় ফিরুন' : 'Undo'}</span>
          </button>
        )}
      </div>

      {/* Quick Prompts Bar */}
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending || busy}
            onClick={() => void handleSend(prompt)}
            className="h-7 px-2.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-[11px] font-semibold text-[#0B5FD7] whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/50">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const edits = msg.bundle?.edits || [];
          const notices = msg.bundle?.notices || [];

          return (
            <div
              key={msg.id}
              className={`flex gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <div
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    msg.error
                      ? 'bg-red-100 text-red-600'
                      : 'bg-blue-100 text-[#0B5FD7]'
                  }`}
                >
                  {msg.error ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <Bot className="w-3.5 h-3.5" />
                  )}
                </div>
              )}

              <div
                className={`max-w-[88%] space-y-2 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? 'bg-[#0B5FD7] text-white'
                      : msg.error
                      ? 'bg-red-50 border border-red-200 text-red-800'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>

                {notices.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 space-y-0.5">
                    {notices.map((n, i) => (
                      <p key={i}>· {n}</p>
                    ))}
                  </div>
                )}

                {edits.map((edit) => {
                  const applied = Boolean(appliedMsgIds[`${msg.id}:${edit.productId}`]);
                  return (
                    <div
                      key={`${msg.id}-${edit.productId}`}
                      className="rounded-xl border border-blue-200 bg-white p-3 space-y-2.5 text-xs shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {isBn ? 'প্রস্তাবিত পরিবর্তন' : 'Proposed Update'} ({edit.diffs.length})
                        </span>
                        {applied && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isBn ? 'প্রয়োগ হয়েছে' : 'Applied'}
                          </span>
                        )}
                      </div>

                      {edit.diffs.length > 0 && (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {edit.diffs.map((d, idx) => (
                            <div
                              key={`${d.field}-${idx}`}
                              className="rounded-lg bg-slate-50 border border-slate-200 p-2 text-[11px]"
                            >
                              <p className="font-bold text-slate-700">{d.label}</p>
                              {d.oldValue && (
                                <p className="text-slate-400 line-through truncate">
                                  {d.oldValue}
                                </p>
                              )}
                              <p className="text-emerald-800 font-medium break-words">
                                {d.newValue || (isBn ? '(খালি)' : '(empty)')}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {edit.warnings.length > 0 && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">
                          {edit.warnings.map((w, i) => (
                            <p key={i}>· {w}</p>
                          ))}
                        </div>
                      )}

                      {edit.blockingErrorsForLive.length > 0 && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] text-red-800">
                          <p className="font-bold">
                            {isBn ? 'Live করতে আরও বাকি:' : 'Still needed before Live:'}
                          </p>
                          {edit.blockingErrorsForLive.map((e, i) => (
                            <p key={i}>· {e}</p>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-0.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApplyEdit(msg.id, edit, false)}
                          className="h-8 px-3 rounded-lg border border-[#0B5FD7] bg-blue-50 hover:bg-blue-100 text-[#0B5FD7] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isBn ? 'ফর্মে বসিয়ে দিন' : 'Apply to Form'}
                        </button>
                        {edit.canSaveLive && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleApplyEdit(msg.id, edit, true)}
                            className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {isBn ? 'প্রয়োগ ও Live করুন' : 'Apply & Save Live'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {isUser && (
                <div className="w-6 h-6 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          );
        })}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-500 pl-8">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B5FD7]" />
            <span>{isBn ? 'AI চিন্তা করছে...' : 'AI is preparing your update...'}</span>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="p-2.5 border-t border-slate-200 bg-white flex items-end gap-2 shrink-0"
      >
        <textarea
          rows={1}
          value={input}
          disabled={sending || busy}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder={
            isBn
              ? 'লিখুন... যেমন: “২-৩ বছর, ৪-৫ বছর সাইজ দাও এবং বাংলা বিবরণ লেখো”'
              : 'e.g. "Add sizes M, L, XL and polish Bangla title & SEO"'
          }
          className="flex-1 min-h-[38px] max-h-24 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0B5FD7] focus:outline-none text-xs resize-none"
        />
        <button
          type="submit"
          disabled={sending || busy || !input.trim()}
          aria-label={isBn ? 'পাঠান' : 'Send'}
          className="h-[38px] px-3.5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
        >
          {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </form>
    </div>
  );
};
