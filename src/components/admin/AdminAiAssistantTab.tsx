import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Cpu,
  EyeOff,
  History,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  AiProviderId,
  AiProviderPublicStatus,
  AiRoutingStrategy,
  AssistantChatMessage,
  AssistantHistoryActionType,
  AssistantHistoryEntry,
  AssistantProductSnapshot,
  AssistantProposedDraft,
  AssistantProposedEdit,
  AssistantProposedStatusChange,
  AssistantSalesSummary,
  AssistantSupplierPick,
} from '../../types/aiAssistant';
import { MAX_ASSISTANT_ITEMS_PER_COMMAND } from '../../types/aiAssistant';
import type { AdminProduct, Category, PricingMarginType } from '../../types/commerce';
import {
  appendAiAssistantHistory,
  fetchAiProvidersStatus,
  loadAiAssistantHistory,
  loadAiRoutingPreference,
  markAiAssistantHistoryUndone,
  prepareSupplierImportsViaAssistant,
  saveAiRoutingPreference,
  sendAiAssistantMessage,
  snapshotToAdminSaveInput,
  type AiRoutingPreference,
} from '../../utils/aiAssistantClient';
import { adminSaveProduct, adminSaveProductSupplierMapping } from '../../utils/firestoreDb';
import { validateProductForPublish } from '../../utils/productValidation';
import { isValidImageUrl } from '../../utils/validation';
import { ImageUploadButton } from './ImageUploadButton';

interface Props {
  products: AdminProduct[];
  categories: Category[];
  salesSummary: AssistantSalesSummary;
  pricingMarginType: PricingMarginType;
  pricingMarginValue: number;
  lang: 'en' | 'bn';
  onRefreshAll: () => Promise<void>;
  showToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const QUICK_PROMPTS = [
  'Winter-এর ছেলেদের ১০টি পণ্য খুঁজে দাও',
  'কোন draft পণ্যগুলো এখনো Live করার জন্য অসম্পূর্ণ?',
  'এই live পণ্যের দাম বা টাইটেল বদলাতে চাই',
  'সাপ্লায়ার থেকে নতুন ৫টি পণ্য খুঁজে দাও',
];

const STATUS_BADGE_MAP: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  out_of_stock: 'bg-amber-100 text-amber-800 border-amber-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  inactive: 'bg-orange-100 text-orange-800 border-orange-200',
  archived: 'bg-rose-100 text-rose-800 border-rose-200',
};

function safePreviewUrl(raw?: string): string | null {
  if (!raw) return null;
  return isValidImageUrl(raw) ? raw : null;
}

export const AdminAiAssistantTab: React.FC<Props> = ({
  products,
  categories,
  salesSummary,
  pricingMarginType,
  pricingMarginValue,
  lang,
  onRefreshAll,
  showToast,
}) => {
  const activeCategories = useMemo(
    () => categories.filter((c) => !c.isArchived && c.slug !== 'ebooks'),
    [categories]
  );
  const validCategorySlugs = useMemo(
    () => activeCategories.map((c) => c.slug),
    [activeCategories]
  );

  const getWelcomeText = useCallback(
    (currentLang: 'bn' | 'en') =>
      currentLang === 'bn'
        ? 'হ্যালো! আমি আপনার প্রোডাক্ট AI অ্যাসিস্ট্যান্ট। বাংলা বা Banglish-এ লিখুন — আমি সাপ্লায়ার পণ্য খুঁজে র‍্যাঙ্ক করব, ড্রাফট তৈরি করব, অথবা live পণ্যের দাম/টাইটেল/মিডিয়া/স্ট্যাটাস পরিবর্তনের প্রিভিউ দেখাব। আপনার ক্লিক ছাড়া কিছুই সেভ বা Live হবে না।'
        : 'Hi! Write commands in Bangla or Banglish. I can find & rank unlisted supplier products, prepare full product drafts, and preview edits or publish/unpublish/archive changes. Nothing changes without your click.',
    []
  );

  const [messages, setMessages] = useState<AssistantChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      timestamp: new Date().toISOString(),
      text: getWelcomeText(lang),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showProviders, setShowProviders] = useState(false);
  const [providers, setProviders] = useState<AiProviderPublicStatus[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [providersError, setProvidersError] = useState('');
  const [routingPref, setRoutingPref] = useState<AiRoutingPreference>(() => loadAiRoutingPreference());
  const [history, setHistory] = useState<AssistantHistoryEntry[]>(() => loadAiAssistantHistory());

  const refreshProviders = useCallback(async () => {
    setProvidersLoading(true);
    setProvidersError('');
    try {
      const data = await fetchAiProvidersStatus();
      setProviders(data.providers);
    } catch (err) {
      setProvidersError(err instanceof Error ? err.message : 'Could not load AI provider status.');
    } finally {
      setProvidersLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProviders();
  }, [refreshProviders]);

  const updateRoutingPref = (next: AiRoutingPreference) => {
    setRoutingPref(next);
    saveAiRoutingPreference(next);
  };

  const configuredProviders = useMemo(() => providers.filter((p) => p.configured), [providers]);

  // Per-message selection & editable draft overrides
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<Record<string, number[]>>({});
  const [selectedDraftKeys, setSelectedDraftKeys] = useState<Record<string, string[]>>({});
  const [draftEdits, setDraftEdits] = useState<Record<string, Partial<AssistantProductSnapshot>>>({});
  const [selectedEditIds, setSelectedEditIds] = useState<Record<string, string[]>>({});
  const [selectedStatusIds, setSelectedStatusIds] = useState<Record<string, string[]>>({});
  const [appliedKeys, setAppliedKeys] = useState<Record<string, string>>({});

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const margin = useMemo(
    () => ({ type: pricingMarginType, value: pricingMarginValue }),
    [pricingMarginType, pricingMarginValue]
  );

  const initSelectionsForMessage = (msgId: string, bundle: AssistantChatMessage['bundle']) => {
    if (!bundle) return;
    if (bundle.supplierPicks.length > 0) {
      setSelectedSupplierIds((prev) => ({
        ...prev,
        [msgId]: bundle.supplierPicks.slice(0, MAX_ASSISTANT_ITEMS_PER_COMMAND).map((p) => p.supplierProductId),
      }));
    }
    const allDrafts = [...bundle.importDrafts, ...bundle.createDrafts];
    if (allDrafts.length > 0) {
      setSelectedDraftKeys((prev) => ({
        ...prev,
        [msgId]: allDrafts.map((d) => d.tempKey),
      }));
    }
    if (bundle.edits.length > 0) {
      setSelectedEditIds((prev) => ({
        ...prev,
        [msgId]: bundle.edits.map((e) => e.productId),
      }));
    }
    if (bundle.statusChanges.length > 0) {
      setSelectedStatusIds((prev) => ({
        ...prev,
        [msgId]: bundle.statusChanges.filter((s) => s.canApply).map((s) => s.productId),
      }));
    }
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;

    const userMsg: AssistantChatMessage = {
      id: `u-${Date.now().toString(36)}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!promptOverride) setInput('');
    setSending(true);

    try {
      const conversationHistory = messages
        .filter((m) => m.id !== 'welcome' && !m.error)
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      const { reply, bundle, meta } = await sendAiAssistantMessage({
        message: text,
        history: conversationHistory,
        categories: activeCategories,
        products,
        salesSummary,
        margin,
        routingStrategy: routingPref.strategy,
        preferredProvider: routingPref.preferredProvider,
      });

      const assistantMsg: AssistantChatMessage = {
        id: `a-${Date.now().toString(36)}`,
        role: 'assistant',
        text: reply,
        timestamp: new Date().toISOString(),
        bundle,
        meta,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      initSelectionsForMessage(assistantMsg.id, bundle);
      void refreshProviders();
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'AI Assistant request failed.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now().toString(36)}`,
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

  const toggleNumberInMap = (
    setter: React.Dispatch<React.SetStateAction<Record<string, number[]>>>,
    msgId: string,
    id: number
  ) => {
    setter((prev) => {
      const current = prev[msgId] || [];
      if (current.includes(id)) {
        return { ...prev, [msgId]: current.filter((x) => x !== id) };
      }
      if (current.length >= MAX_ASSISTANT_ITEMS_PER_COMMAND) {
        showToast(
          lang === 'bn'
            ? `একবারে সর্বোচ্চ ${MAX_ASSISTANT_ITEMS_PER_COMMAND}টি পণ্য নির্বাচন করা যায়।`
            : `Maximum ${MAX_ASSISTANT_ITEMS_PER_COMMAND} products per batch.`,
          'info'
        );
        return prev;
      }
      return { ...prev, [msgId]: [...current, id] };
    });
  };

  const toggleStringInMap = (
    setter: React.Dispatch<React.SetStateAction<Record<string, string[]>>>,
    msgId: string,
    key: string
  ) => {
    setter((prev) => {
      const current = prev[msgId] || [];
      return {
        ...prev,
        [msgId]: current.includes(key) ? current.filter((x) => x !== key) : [...current, key],
      };
    });
  };

  const handleImportSelectedPicks = async (msgId: string, picks: AssistantSupplierPick[]) => {
    const pickedIds = (selectedSupplierIds[msgId] || []).slice(0, MAX_ASSISTANT_ITEMS_PER_COMMAND);
    if (pickedIds.length === 0) {
      showToast(lang === 'bn' ? 'অন্তত ১টি পণ্য নির্বাচন করুন।' : 'Select at least 1 product.', 'info');
      return;
    }
    const firstSuggestedCat = picks.find((p) => pickedIds.includes(p.supplierProductId))?.suggestedCategorySlug;
    setBusyKey(`import-picks-${msgId}`);
    try {
      const { reply, bundle } = await prepareSupplierImportsViaAssistant({
        supplierProductIds: pickedIds,
        categorySlug: firstSuggestedCat || undefined,
        categories: activeCategories,
        products,
        salesSummary,
        margin,
      });
      const assistantMsg: AssistantChatMessage = {
        id: `a-imp-${Date.now().toString(36)}`,
        role: 'assistant',
        text: reply,
        timestamp: new Date().toISOString(),
        bundle,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      initSelectionsForMessage(assistantMsg.id, bundle);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to prepare drafts.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const mergeDraftWithEdits = (draft: AssistantProposedDraft): AssistantProductSnapshot => {
    const override = draftEdits[draft.tempKey];
    if (!override) return draft.product;
    return {
      ...draft.product,
      ...override,
    };
  };

  const updateDraftField = (
    tempKey: string,
    patch: Partial<AssistantProductSnapshot>
  ) => {
    setDraftEdits((prev) => ({
      ...prev,
      [tempKey]: { ...(prev[tempKey] || {}), ...patch },
    }));
  };

  const recordHistory = (entry: {
    actionType: AssistantHistoryActionType;
    productId: string;
    productName: string;
    summary: string;
    before: AssistantProductSnapshot | null;
    after: AssistantProductSnapshot;
  }) => {
    setHistory(appendAiAssistantHistory(entry));
  };

  const handleSaveDrafts = async (
    msgId: string,
    drafts: AssistantProposedDraft[],
    publishLive: boolean
  ) => {
    const chosenKeys = selectedDraftKeys[msgId] || [];
    const targets = drafts.filter(
      (d) => chosenKeys.includes(d.tempKey) && !appliedKeys[`draft:${d.tempKey}`]
    );
    if (targets.length === 0) {
      showToast(lang === 'bn' ? 'কোনো পণ্য নির্বাচিত নেই।' : 'No pending products selected.', 'info');
      return;
    }

    setBusyKey(`${publishLive ? 'live' : 'draft'}-${msgId}`);
    let okCount = 0;
    let blockedCount = 0;
    let failedCount = 0;
    let firstError = '';

    for (const draft of targets) {
      const merged = mergeDraftWithEdits(draft);
      const validation = validateProductForPublish(merged as never, products, {
        excludeProductId: merged.id,
        requireImageForPublish: true,
        validCategorySlugs,
        requireSizesForApparel: true,
      });

      if (publishLive && !validation.canPublish) {
        blockedCount++;
        continue;
      }

      const finalSnapshot: AssistantProductSnapshot = {
        ...merged,
        status: publishLive ? (merged.stock > 0 ? 'active' : 'out_of_stock') : 'draft',
        isArchived: false,
      };

      try {
        const savedId = await adminSaveProduct(snapshotToAdminSaveInput(finalSnapshot));
        finalSnapshot.id = savedId;

        if (draft.source === 'supplier' && draft.supplierProductId) {
          try {
            await adminSaveProductSupplierMapping({
              localProductId: savedId,
              primarySupplierId: 'dropbazarbd',
              externalProductId: String(draft.supplierProductId),
              externalSku: `DB-${draft.supplierProductId}`,
              supplierCostPaisa: Math.round(finalSnapshot.supplierCost * 100),
              applicableExpensesPaisa: Math.round((finalSnapshot.applicableExpenses || 0) * 100),
              supplierActive: true,
              syncStatus: 'mapped',
            });
          } catch {
            // Non-blocking: product itself was already saved safely.
          }
        }

        setAppliedKeys((prev) => ({
          ...prev,
          [`draft:${draft.tempKey}`]: publishLive ? 'LIVE' : 'DRAFT',
        }));
        recordHistory({
          actionType: publishLive ? 'publish' : draft.source === 'supplier' ? 'import' : 'create',
          productId: savedId,
          productName: finalSnapshot.name,
          summary: publishLive
            ? `Saved & published live (${finalSnapshot.sellingPrice} BDT)`
            : `Saved as draft (${finalSnapshot.sellingPrice} BDT)`,
          before: null,
          after: finalSnapshot,
        });
        okCount++;
      } catch (err) {
        failedCount++;
        if (!firstError && err instanceof Error) firstError = err.message;
      }
    }

    if (okCount > 0) {
      await onRefreshAll();
    }
    setBusyKey(null);

    if (blockedCount > 0) {
      showToast(
        lang === 'bn'
          ? `${okCount}টি সেভ হয়েছে, ${blockedCount}টি অসম্পূর্ণ থাকায় Live ব্লক করা হয়েছে (ছবি/দাম/ক্যাটাগরি/সাইজ দিন)।`
          : `${okCount} saved, ${blockedCount} blocked from going live (missing price, image, category, or required sizes).`,
        okCount > 0 ? 'info' : 'error'
      );
    } else if (failedCount > 0) {
      const errSuffix = firstError ? ` (${firstError})` : '';
      showToast(
        lang === 'bn'
          ? `${okCount}টি সেভ হয়েছে, ${failedCount}টি ব্যর্থ${errSuffix}।`
          : `${okCount} saved, ${failedCount} failed${errSuffix}.`,
        'error'
      );
    } else {
      showToast(
        publishLive
          ? lang === 'bn'
            ? `${okCount}টি পণ্য Live হয়েছে!`
            : `${okCount} product(s) published live!`
          : lang === 'bn'
            ? `${okCount}টি পণ্য ড্রাফট হিসেবে সেভ হয়েছে।`
            : `${okCount} product(s) saved as draft.`,
        'success'
      );
    }
  };

  const handleApplyEdits = async (msgId: string, edits: AssistantProposedEdit[]) => {
    const chosenIds = selectedEditIds[msgId] || [];
    const targets = edits.filter(
      (e) => chosenIds.includes(e.productId) && !appliedKeys[`edit:${msgId}:${e.productId}`]
    );
    if (targets.length === 0) return;

    setBusyKey(`edit-${msgId}`);
    let okCount = 0;
    let blockedCount = 0;
    let failCount = 0;
    let firstError = '';

    for (const edit of targets) {
      if (!edit.canSaveLive) {
        blockedCount++;
        continue;
      }
      try {
        await adminSaveProduct(snapshotToAdminSaveInput(edit.after));
        setAppliedKeys((prev) => ({
          ...prev,
          [`edit:${msgId}:${edit.productId}`]: 'UPDATED',
        }));
        recordHistory({
          actionType: 'edit',
          productId: edit.productId,
          productName: edit.after.name,
          summary: `Edited ${edit.diffs.map((d) => d.label).slice(0, 4).join(', ')}`,
          before: edit.before,
          after: edit.after,
        });
        okCount++;
      } catch (err) {
        failCount++;
        if (!firstError && err instanceof Error) firstError = err.message;
      }
    }

    if (okCount > 0) await onRefreshAll();
    setBusyKey(null);
    const errSuffix = failCount > 0 && firstError ? ` (${firstError})` : '';
    showToast(
      lang === 'bn'
        ? `${okCount}টি পণ্য আপডেট হয়েছে${blockedCount ? `, ${blockedCount}টি ব্লকড` : ''}${failCount ? `, ${failCount}টি ব্যর্থ` : ''}${errSuffix}।`
        : `${okCount} updated${blockedCount ? `, ${blockedCount} blocked` : ''}${failCount ? `, ${failCount} failed` : ''}${errSuffix}.`,
      failCount > 0 || blockedCount > 0 ? 'info' : 'success'
    );
  };

  const handleApplyStatusChanges = async (
    msgId: string,
    changes: AssistantProposedStatusChange[]
  ) => {
    const chosenIds = selectedStatusIds[msgId] || [];
    const targets = changes.filter(
      (c) => chosenIds.includes(c.productId) && !appliedKeys[`status:${msgId}:${c.productId}`]
    );
    if (targets.length === 0) return;

    setBusyKey(`status-${msgId}`);
    let okCount = 0;
    let blockedCount = 0;
    let failCount = 0;
    let firstError = '';

    for (const ch of targets) {
      if (!ch.canApply) {
        blockedCount++;
        continue;
      }
      try {
        await adminSaveProduct(snapshotToAdminSaveInput(ch.after));
        setAppliedKeys((prev) => ({
          ...prev,
          [`status:${msgId}:${ch.productId}`]: ch.action.toUpperCase(),
        }));
        recordHistory({
          actionType: ch.action,
          productId: ch.productId,
          productName: ch.productName,
          summary: `Status ${ch.oldStatus} → ${ch.newStatus}`,
          before: ch.before,
          after: ch.after,
        });
        okCount++;
      } catch (err) {
        failCount++;
        if (!firstError && err instanceof Error) firstError = err.message;
      }
    }

    if (okCount > 0) await onRefreshAll();
    setBusyKey(null);
    const errSuffix = failCount > 0 && firstError ? ` (${firstError})` : '';
    showToast(
      lang === 'bn'
        ? `${okCount}টি আপডেট হয়েছে${blockedCount ? `, ${blockedCount}টি ব্লকড` : ''}${failCount ? `, ${failCount}টি ব্যর্থ` : ''}${errSuffix}।`
        : `${okCount} updated${blockedCount ? `, ${blockedCount} blocked` : ''}${failCount ? `, ${failCount} failed` : ''}${errSuffix}.`,
      failCount > 0 || blockedCount > 0 ? 'info' : 'success'
    );
  };

  const handleUndoHistory = async (entry: AssistantHistoryEntry) => {
    if (entry.undone) return;
    setBusyKey(`undo-${entry.id}`);
    try {
      if (entry.before) {
        await adminSaveProduct(snapshotToAdminSaveInput(entry.before));
      } else {
        // Newly created/imported product: archive instead of permanent delete.
        await adminSaveProduct(
          snapshotToAdminSaveInput({
            ...entry.after,
            status: 'archived',
            isArchived: true,
          })
        );
      }
      setHistory(markAiAssistantHistoryUndone(entry.id));
      await onRefreshAll();
      showToast(
        entry.before
          ? lang === 'bn'
            ? `"${entry.productName}" আগের অবস্থায় ফিরিয়ে নেওয়া হয়েছে।`
            : `Reverted "${entry.productName}" to previous state.`
          : lang === 'bn'
            ? `"${entry.productName}" আর্কাইভ করা হয়েছে (স্থায়ী ডিলিট হয় না)।`
            : `Archived "${entry.productName}" (permanent delete is disabled).`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Undo failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const renderDraftCard = (msgId: string, draft: AssistantProposedDraft) => {
    const applied = appliedKeys[`draft:${draft.tempKey}`];
    const checked = (selectedDraftKeys[msgId] || []).includes(draft.tempKey);
    const merged = mergeDraftWithEdits(draft);
    const liveValidation = validateProductForPublish(merged as never, products, {
      excludeProductId: merged.id,
      requireImageForPublish: true,
      validCategorySlugs,
      requireSizesForApparel: true,
    });
    const thumb = safePreviewUrl(merged.images[0]?.url);

    return (
      <div
        key={draft.tempKey}
        className={`rounded-xl border p-3.5 space-y-2.5 bg-white ${
          applied ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200'
        }`}
      >
        <div className="flex items-start gap-3">
          {!applied && (
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggleStringInMap(setSelectedDraftKeys, msgId, draft.tempKey)}
              className="mt-1 w-4 h-4 accent-[#131921] cursor-pointer shrink-0"
            />
          )}
          <div className="w-14 h-14 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
            {thumb ? (
              <img src={thumb} alt={merged.name} className="w-full h-full object-cover" />
            ) : (
              <Package className="w-5 h-5 text-slate-400" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  {draft.source === 'supplier' ? `DB-${draft.supplierProductId}` : 'New Draft'}
                </span>
                {applied && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> {applied}
                  </span>
                )}
                {!applied && !liveValidation.canPublish && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                    {lang === 'bn' ? 'Live ব্লকড' : 'Blocked for Live'}
                  </span>
                )}
              </div>
              {merged.supplierCost > 0 && (
                <span className="text-[11px] font-semibold text-slate-500">
                  Cost (Private): ৳{merged.supplierCost}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                disabled={Boolean(applied)}
                value={merged.name}
                onChange={(e) => updateDraftField(draft.tempKey, { name: e.target.value })}
                placeholder="Title (EN)"
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <input
                type="text"
                disabled={Boolean(applied)}
                value={merged.nameBn || ''}
                onChange={(e) => updateDraftField(draft.tempKey, { nameBn: e.target.value })}
                placeholder="বাংলা টাইটেল"
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
                {lang === 'bn' ? 'বিক্রয় মূল্য (৳)' : 'Price (BDT)'}
                <input
                  type="number"
                  disabled={Boolean(applied)}
                  min={0}
                  value={merged.sellingPrice}
                  onChange={(e) =>
                    updateDraftField(draft.tempKey, {
                      sellingPrice: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                  className="text-xs px-2 py-1 rounded border border-slate-200 bg-white font-semibold"
                />
              </label>
              <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
                {lang === 'bn' ? 'স্টক' : 'Stock'}
                <input
                  type="number"
                  disabled={Boolean(applied)}
                  min={0}
                  value={merged.stock}
                  onChange={(e) =>
                    updateDraftField(draft.tempKey, {
                      stock: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    })
                  }
                  className="text-xs px-2 py-1 rounded border border-slate-200 bg-white font-semibold"
                />
              </label>
              <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
                {lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}
                <select
                  disabled={Boolean(applied)}
                  value={merged.categorySlug}
                  onChange={(e) => {
                    const cat = activeCategories.find((c) => c.slug === e.target.value);
                    updateDraftField(draft.tempKey, {
                      categorySlug: e.target.value,
                      categoryName: cat?.name || '',
                    });
                  }}
                  className="text-xs px-2 py-1 rounded border border-slate-200 bg-white"
                >
                  <option value="">-- Select --</option>
                  {activeCategories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
              <span>Images: {merged.images.length}</span>
              <span>Variants: {merged.variants.length}</span>
              <span>SEO Tags: {merged.seoTags?.length || 0}</span>
              <span>Slug: /{merged.slug || 'pending'}</span>
              <span className={merged.videoUrl ? 'text-emerald-700 font-semibold' : ''}>
                Video: {merged.videoUrl ? 'Yes' : 'Missing'}
              </span>
              <span>Link: {merged.externalLinkUrl ? 'Yes' : 'Missing'}</span>
            </div>

            {!applied && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <input
                  type="url"
                  value={merged.videoUrl || ''}
                  onChange={(e) => updateDraftField(draft.tempKey, { videoUrl: e.target.value })}
                  placeholder={lang === 'bn' ? 'ভিডিও URL (ঐচ্ছিক https://...)' : 'Video URL (optional https://...)'}
                  className="flex-1 min-w-[160px] h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
                <ImageUploadButton
                  compact
                  folder="videos"
                  kind="video"
                  label={lang === 'bn' ? 'MP4 ভিডিও আপলোড' : 'Upload MP4'}
                  onUploaded={(url) => {
                    updateDraftField(draft.tempKey, { videoUrl: url });
                    showToast(
                      lang === 'bn' ? 'ভিডিও সফলভাবে আপলোড হয়েছে।' : 'Video uploaded successfully.',
                      'success'
                    );
                  }}
                  onError={(msg) => showToast(msg, 'error')}
                />
              </div>
            )}

            {draft.spellingFixes.length > 0 && (
              <p className="text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-2 py-1">
                Spelling fixes: {draft.spellingFixes.join(', ')}
              </p>
            )}
            {liveValidation.blockingErrors.length > 0 && !applied && (
              <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 space-y-0.5">
                {liveValidation.blockingErrors.map((err, idx) => (
                  <p key={idx}>• {err}</p>
                ))}
              </div>
            )}
            {draft.warnings.length > 0 && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 space-y-0.5">
                {draft.warnings.slice(0, 4).map((w, idx) => (
                  <p key={idx} className="flex items-start gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#131921] text-[#FFD814] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {lang === 'bn' ? 'AI প্রোডাক্ট অ্যাসিস্ট্যান্ট' : 'AI Product Assistant'}
            </h2>
            <p className="text-xs text-slate-600 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              {lang === 'bn'
                ? 'শুধু প্রোডাক্ট ম্যানেজমেন্ট · কোনো স্থায়ী ডিলিট নেই · প্রতিটি পরিবর্তনে আপনার কনফার্মেশন লাগে'
                : 'Product management only · No permanent delete · Every change needs your confirmation'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowProviders((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
              showProviders
                ? 'border-blue-300 bg-blue-50 text-blue-900'
                : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Cpu className="w-4 h-4 text-blue-600" />
            <span>
              {lang === 'bn' ? 'AI মডেল ও রাউটিং' : 'AI Models & Routing'}{' '}
              ({configuredProviders.length}/{providers.length || 9})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <History className="w-4 h-4" />
            {lang === 'bn' ? 'হিস্ট্রি ও আনডু' : 'History & Undo'} ({history.length})
          </button>
        </div>
      </div>

      {/* Inline Provider Connection Warning (visible even when panel is collapsed) */}
      {providersError && !showProviders && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{providersError}</span>
          </span>
          <button
            type="button"
            disabled={providersLoading}
            onClick={() => void refreshProviders()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-[11px] font-bold text-amber-900 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-3 h-3 ${providersLoading ? 'animate-spin' : ''}`} />
            <span>{lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* Multi-Provider Smart Routing & Failover Panel (Read-Only Keys) */}
      {showProviders && (
        <div className="bg-white rounded-2xl border border-blue-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <span>
                  {lang === 'bn'
                    ? 'মাল্টি-মডেল অটো রাউটিং ও ফেইলওভার (রিড-অনলি স্ট্যাটাস)'
                    : 'Multi-Model Smart Routing & Auto-Failover (Read-Only Status)'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                {lang === 'bn'
                  ? 'একাধিক কোম্পানির মডেল ও আপনার নিজের কম্পিউটারের লোকাল OpenAI-compatible মডেল (Ollama/LM Studio/vLLM) সার্ভার env ভেরিয়েবল থেকে যুক্ত করা যায়। একটি মডেল ধীর হলে বা কাজ না করলে সিস্টেম নিজে থেকেই পরের সেরা মডেলে সুইচ করবে।'
                  : 'Connect multiple providers and your own local OpenAI-compatible model (Ollama/LM Studio/vLLM) via server environment variables. Requests automatically fail over if a provider is down, slow, or rate-limited.'}
              </p>
            </div>
            <button
              type="button"
              disabled={providersLoading}
              onClick={() => void refreshProviders()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${providersLoading ? 'animate-spin' : ''}`} />
              <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>

          {/* Routing Strategy Controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-700">
              {lang === 'bn' ? 'রাউটিং মোড:' : 'Routing Mode:'}
            </span>
            {(
              [
                { id: 'auto', label: lang === 'bn' ? 'স্মার্ট অটো (কাজ অনুযায়ী)' : 'Smart Auto' },
                { id: 'fastest', label: lang === 'bn' ? 'সবচেয়ে দ্রুত' : 'Fastest' },
                { id: 'quality', label: lang === 'bn' ? 'সেরা কোয়ালিটি' : 'Best Quality' },
                { id: 'manual', label: lang === 'bn' ? 'নির্দিষ্ট মডেল' : 'Preferred Model' },
              ] as Array<{ id: AiRoutingStrategy; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  updateRoutingPref({
                    strategy: opt.id,
                    preferredProvider:
                      opt.id === 'manual'
                        ? routingPref.preferredProvider || configuredProviders[0]?.id
                        : undefined,
                  })
                }
                className={`h-8 px-3 rounded-lg border font-bold cursor-pointer transition-colors ${
                  routingPref.strategy === opt.id
                    ? 'bg-[#131921] text-white border-[#131921]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {routingPref.strategy === 'manual' && (
              <select
                value={routingPref.preferredProvider || ''}
                onChange={(e) =>
                  updateRoutingPref({
                    strategy: 'manual',
                    preferredProvider: (e.target.value || undefined) as AiProviderId | undefined,
                  })
                }
                className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="">
                  {lang === 'bn' ? 'স্বয়ংক্রিয়ভাবে বাছাই করুন' : 'Auto fallback'}
                </option>
                {configuredProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.model})
                  </option>
                ))}
              </select>
            )}

            <span className="ml-auto text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {configuredProviders.length >= 2
                ? lang === 'bn'
                  ? `অটো ফেইলওভার চালু (${configuredProviders.length}টি প্রস্তুত)`
                  : `Auto-failover active (${configuredProviders.length} ready)`
                : configuredProviders.length === 1
                  ? lang === 'bn'
                    ? '১টি মডেল চালু (আরও ১টি যোগ করলে অটো ফেইলওভার চালু হবে)'
                    : '1 active (add 2nd key for auto-failover)'
                  : lang === 'bn'
                    ? 'কোনো API কী সেট করা হয়নি'
                    : 'No provider configured yet'}
            </span>
          </div>

          {providersError && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              {providersError}
            </div>
          )}

          {/* Read-only Provider Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {providers.map((p) => {
              const badgeClass =
                p.healthState === 'healthy'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : p.healthState === 'cooldown'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : p.healthState === 'degraded'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200';
              const badgeText =
                p.healthState === 'healthy'
                  ? lang === 'bn'
                    ? 'প্রস্তুত'
                    : 'Ready'
                  : p.healthState === 'cooldown'
                    ? lang === 'bn'
                      ? 'কুলডাউন'
                      : 'Cooldown'
                    : p.healthState === 'degraded'
                      ? lang === 'bn'
                        ? 'ধীর/ত্রুটি'
                        : 'Degraded'
                      : lang === 'bn'
                        ? 'সেটআপ বাকি'
                        : 'Not set';
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3 space-y-2 ${
                    p.configured ? 'border-slate-200 bg-white' : 'border-dashed border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-900 truncate">
                        {p.label}{' '}
                        <span className="font-normal text-[11px] text-slate-500">· {p.company}</span>
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 truncate mt-0.5">
                        {p.model}
                        {p.isLocal ? ' · Local' : ''}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${badgeClass}`}>
                      {badgeText}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1 text-[10px]">
                    {p.supportsTools && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                        Tools
                      </span>
                    )}
                    {p.supportsVision && (
                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold">
                        Vision
                      </span>
                    )}
                    {p.avgLatencyMs !== null && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono font-semibold tabular-nums">
                        {p.avgLatencyMs}ms
                      </span>
                    )}
                    {(p.successCount > 0 || p.failureCount > 0) && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums">
                        ✓{p.successCount} / ✕{p.failureCount}
                      </span>
                    )}
                  </div>

                  {!p.configured && p.missingEnvVars.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100">
                      <span className="text-[10px] text-slate-500">env:</span>
                      {p.missingEnvVars.map((envVar) => (
                        <code
                          key={envVar}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-700"
                        >
                          {envVar}
                        </code>
                      ))}
                    </div>
                  )}

                  {p.lastErrorSummary && (
                    <p className="text-[10px] text-rose-700 bg-rose-50 rounded px-2 py-1">
                      {p.lastErrorSummary}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500">
            {lang === 'bn'
              ? 'নিরাপত্তার জন্য API কী কখনো ব্রাউজারে নেওয়া বা দেখানো হয় না। Vercel / সার্ভারের Environment Variables-এ কী বসিয়ে Redeploy করলেই অটোমেটিক সক্রিয় হবে।'
              : 'For security, API keys are never entered or exposed in the browser. Add provider keys in your server/Vercel Environment Variables and redeploy to activate them automatically.'}
          </p>
        </div>
      )}

      {/* History Drawer */}
      {showHistory && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {lang === 'bn' ? 'সাম্প্রতিক AI এডিট হিস্ট্রি' : 'Recent AI Edit History'}
            </h3>
            <span className="text-[11px] text-slate-500">
              {lang === 'bn' ? 'এই ব্রাউজারে সংরক্ষিত (সর্বোচ্চ ৫০টি)' : 'Saved in this browser (max 50)'}
            </span>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              {lang === 'bn' ? 'এখনো কোনো AI পরিবর্তন কনফার্ম করা হয়নি।' : 'No AI actions confirmed yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {history.map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {entry.actionType}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {entry.productName}
                      </span>
                      {entry.undone && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          Undone
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {entry.summary} · {new Date(entry.timestamp).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(entry.undone) || busyKey === `undo-${entry.id}`}
                    onClick={() => handleUndoHistory(entry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
                  >
                    {busyKey === `undo-${entry.id}` ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3 h-3" />
                    )}
                    {lang === 'bn' ? 'আনডু' : 'Undo'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chat Stream */}
      <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-4 min-h-[420px] max-h-[65vh] overflow-y-auto">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const bundle = msg.bundle;
          const allDrafts = bundle ? [...bundle.importDrafts, ...bundle.createDrafts] : [];

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-2`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed shadow-xs ${
                  isUser
                    ? 'bg-[#131921] text-white'
                    : msg.error
                      ? 'bg-rose-50 text-rose-800 border border-rose-200'
                      : 'bg-white text-slate-800 border border-slate-200'
                }`}
              >
                {msg.id === 'welcome' ? getWelcomeText(lang) : msg.text}
              </div>

              {!isUser && msg.meta && (
                <div className="flex flex-wrap items-center gap-1.5 px-1 text-[10px] text-slate-500">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">
                    <Cpu className="w-3 h-3 text-blue-600" />
                    {msg.meta.providerLabel} · <span className="font-mono">{msg.meta.model}</span>
                  </span>
                  <span className="font-mono tabular-nums">{msg.meta.latencyMs}ms</span>
                  {msg.meta.failoverAttempts > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                      {lang === 'bn'
                        ? `অটো-সুইচ (${msg.meta.failedProviders.map((f) => f.id).join(', ')} থেকে)`
                        : `Auto-switched from ${msg.meta.failedProviders.map((f) => f.id).join(', ')}`}
                    </span>
                  )}
                </div>
              )}

              {/* Action Cards */}
              {bundle && (
                <div className="w-full space-y-3">
                  {bundle.notices.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 space-y-1">
                      {bundle.notices.map((n, i) => (
                        <p key={i}>• {n}</p>
                      ))}
                    </div>
                  )}

                  {/* 1. Ranked Supplier Picks */}
                  {bundle.supplierPicks.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                          <TrendingUp className="w-4 h-4 text-emerald-600" />
                          {lang === 'bn'
                            ? `সাপ্লায়ার রেকমেন্ডেশন (${bundle.supplierPicks.length}টি)`
                            : `Ranked Supplier Picks (${bundle.supplierPicks.length})`}
                        </div>
                        <button
                          type="button"
                          disabled={busyKey === `import-picks-${msg.id}`}
                          onClick={() => handleImportSelectedPicks(msg.id, bundle.supplierPicks)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131921] text-[#FFD814] hover:bg-slate-800 disabled:opacity-50 text-xs font-bold cursor-pointer"
                        >
                          {busyKey === `import-picks-${msg.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          {lang === 'bn'
                            ? `নির্বাচিতগুলো ড্রাফট করুন (${(selectedSupplierIds[msg.id] || []).length})`
                            : `Import Selected as Drafts (${(selectedSupplierIds[msg.id] || []).length})`}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {bundle.supplierPicks.map((pick) => {
                          const checked = (selectedSupplierIds[msg.id] || []).includes(pick.supplierProductId);
                          const thumb = safePreviewUrl(pick.images[0]?.url);
                          return (
                            <label
                              key={pick.supplierProductId}
                              className={`flex gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                                checked ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  toggleNumberInMap(setSelectedSupplierIds, msg.id, pick.supplierProductId)
                                }
                                className="mt-1 w-4 h-4 accent-[#131921] shrink-0"
                              />
                              <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                {thumb ? (
                                  <img src={thumb} alt={pick.title} className="w-full h-full object-cover" />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-xs font-bold text-slate-900 line-clamp-2">{pick.title}</p>
                                  <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                                    {pick.rankScore}/100
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600">
                                  <span>Cost: ৳{pick.supplierCost}</span>
                                  <span>Sale: {pick.suggestedSellingPrice ? `৳${pick.suggestedSellingPrice}` : '—'}</span>
                                  <span>
                                    Margin:{' '}
                                    {pick.estimatedMarginBdt !== null ? `৳${pick.estimatedMarginBdt}` : '—'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-1 text-[10px] font-semibold">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                    Season {pick.breakdown.seasonFit}/35
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                    Margin {pick.breakdown.margin}/30
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                    Stock {pick.breakdown.stock}/20
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                    Sales {pick.breakdown.ownSales}/15
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 leading-snug">{pick.reason}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. Import & Create Draft Review List */}
                  {allDrafts.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900">
                          {lang === 'bn'
                            ? `রিভিউ তালিকা (${allDrafts.length}টি ড্রাফট)`
                            : `Draft Review List (${allDrafts.length})`}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `draft-${msg.id}` || busyKey === `live-${msg.id}`}
                            onClick={() => handleSaveDrafts(msg.id, allDrafts, false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-bold text-slate-800 cursor-pointer"
                          >
                            {busyKey === `draft-${msg.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {lang === 'bn' ? 'ড্রাফট হিসেবে সেভ করুন' : 'Save as Draft'}
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `draft-${msg.id}` || busyKey === `live-${msg.id}`}
                            onClick={() => handleSaveDrafts(msg.id, allDrafts, true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                          >
                            {busyKey === `live-${msg.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            সব Live করুন
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2.5">
                        {allDrafts.map((d) => renderDraftCard(msg.id, d))}
                      </div>
                    </div>
                  )}

                  {/* 3. Old vs New Edit Proposals */}
                  {bundle.edits.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900">
                          {lang === 'bn'
                            ? `পরিবর্তনের প্রিভিউ — Old vs New (${bundle.edits.length}টি)`
                            : `Edit Preview — Old vs New (${bundle.edits.length})`}
                        </p>
                        <button
                          type="button"
                          disabled={busyKey === `edit-${msg.id}`}
                          onClick={() => handleApplyEdits(msg.id, bundle.edits)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                        >
                          {busyKey === `edit-${msg.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          {lang === 'bn' ? 'কনফার্ম ও সেভ করুন' : 'Confirm & Save Edits'}
                        </button>
                      </div>
                      {bundle.edits.map((edit) => {
                        const applied = appliedKeys[`edit:${msg.id}:${edit.productId}`];
                        const checked = (selectedEditIds[msg.id] || []).includes(edit.productId);
                        return (
                          <div
                            key={edit.productId}
                            className={`rounded-xl border p-3 space-y-2 ${
                              applied ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {!applied && (
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      toggleStringInMap(setSelectedEditIds, msg.id, edit.productId)
                                    }
                                    className="w-4 h-4 accent-[#131921]"
                                  />
                                )}
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {edit.productName}
                                </p>
                                <span
                                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                    STATUS_BADGE_MAP[edit.currentStatus] || STATUS_BADGE_MAP.draft
                                  }`}
                                >
                                  {edit.currentStatus}
                                </span>
                              </div>
                              {applied && (
                                <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> {applied}
                                </span>
                              )}
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-[11px] border-collapse">
                                <thead>
                                  <tr className="text-left text-slate-500 border-b border-slate-100">
                                    <th className="py-1 pr-2 font-semibold">Field</th>
                                    <th className="py-1 pr-2 font-semibold">Old</th>
                                    <th className="py-1 font-semibold">New</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {edit.diffs.map((d) => (
                                    <tr key={d.field}>
                                      <td className="py-1.5 pr-2 font-bold text-slate-700 whitespace-nowrap">
                                        {d.label}
                                      </td>
                                      <td className="py-1.5 pr-2 text-rose-700 line-through max-w-[200px] truncate">
                                        {d.oldValue}
                                      </td>
                                      <td className="py-1.5 text-emerald-800 font-semibold max-w-[220px] truncate">
                                        {d.newValue}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            {edit.blockingErrorsForLive.length > 0 && !applied && (
                              <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                                {edit.blockingErrorsForLive.join(' · ')}
                              </div>
                            )}
                            {edit.warnings.length > 0 && (
                              <p className="text-[11px] text-amber-700">
                                {edit.warnings.slice(0, 3).join(' · ')}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 4. Status Changes (Publish / Unpublish / Archive) */}
                  {bundle.statusChanges.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900">
                          {lang === 'bn'
                            ? `স্ট্যাটাস পরিবর্তনের প্রিভিউ (${bundle.statusChanges.length}টি)`
                            : `Status Change Preview (${bundle.statusChanges.length})`}
                        </p>
                        <button
                          type="button"
                          disabled={busyKey === `status-${msg.id}`}
                          onClick={() => handleApplyStatusChanges(msg.id, bundle.statusChanges)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131921] text-[#FFD814] hover:bg-slate-800 disabled:opacity-50 text-xs font-bold cursor-pointer"
                        >
                          {busyKey === `status-${msg.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          {lang === 'bn' ? 'কনফার্ম করুন' : 'Confirm Status Changes'}
                        </button>
                      </div>
                      {bundle.statusChanges.map((sc) => {
                        const applied = appliedKeys[`status:${msg.id}:${sc.productId}`];
                        const checked = (selectedStatusIds[msg.id] || []).includes(sc.productId);
                        return (
                          <div
                            key={sc.productId}
                            className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
                              applied ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {!applied && (
                                <input
                                  type="checkbox"
                                  disabled={!sc.canApply}
                                  checked={checked && sc.canApply}
                                  onChange={() =>
                                    toggleStringInMap(setSelectedStatusIds, msg.id, sc.productId)
                                  }
                                  className="w-4 h-4 accent-[#131921]"
                                />
                              )}
                              {sc.action === 'archive' ? (
                                <Archive className="w-4 h-4 text-rose-600 shrink-0" />
                              ) : sc.action === 'unpublish' ? (
                                <EyeOff className="w-4 h-4 text-orange-600 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {sc.productName}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-bold">
                                  <span
                                    className={`px-1.5 py-0.5 rounded border uppercase ${
                                      STATUS_BADGE_MAP[sc.oldStatus] || STATUS_BADGE_MAP.draft
                                    }`}
                                  >
                                    {sc.oldStatus}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-slate-400" />
                                  <span
                                    className={`px-1.5 py-0.5 rounded border uppercase ${
                                      STATUS_BADGE_MAP[sc.newStatus] || STATUS_BADGE_MAP.draft
                                    }`}
                                  >
                                    {sc.newStatus}
                                  </span>
                                </div>
                                {sc.blockingErrors.length > 0 && (
                                  <p className="text-[11px] text-rose-700 mt-1">
                                    {sc.blockingErrors.join(' · ')}
                                  </p>
                                )}
                              </div>
                            </div>
                            {applied && (
                              <span className="text-[11px] font-bold text-emerald-700">{applied}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 5. Matched Store Products (read-only list) */}
                  {bundle.matchedStoreProducts.length > 0 &&
                    bundle.edits.length === 0 &&
                    bundle.statusChanges.length === 0 && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {bundle.matchedStoreProducts.map((mp) => (
                          <div
                            key={mp.id}
                            className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-100 bg-slate-50/70"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-900 truncate">{mp.name}</p>
                              <p className="text-[11px] text-slate-500">
                                ৳{mp.sellingPrice} · Stock {mp.stock} · {mp.categoryName || 'Uncategorized'}
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                                STATUS_BADGE_MAP[mp.status] || STATUS_BADGE_MAP.draft
                              }`}
                            >
                              {mp.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              )}
            </div>
          );
        })}

        {sending && (
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 px-2">
            <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
            {lang === 'bn' ? 'বিশ্লেষণ করছি...' : 'Thinking...'}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => handleSend(q)}
            className="text-xs font-semibold px-3 py-1.5 rounded-full border border-slate-200 bg-white hover:border-amber-400 hover:bg-amber-50 text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder={
            lang === 'bn'
              ? 'বাংলা বা Banglish-এ লিখুন...'
              : 'Type in Bangla or Banglish...'
          }
          className="flex-1 min-w-0 px-3.5 py-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-[#131921] hover:bg-slate-800 disabled:opacity-50 text-[#FFD814] font-bold text-sm cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          {lang === 'bn' ? 'পাঠান' : 'Send'}
        </button>
      </form>
    </div>
  );
};
