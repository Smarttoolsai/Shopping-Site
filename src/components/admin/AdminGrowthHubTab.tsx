import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Download,
  HelpCircle,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import {
  adminAnswerQuestion,
  adminDeleteQuestion,
  adminFetchAllQuestions,
  adminFetchAllReturnRequests,
  adminFetchStockNotifications,
  adminMarkStockNotified,
  adminUpdateReturnRequest,
} from '../../utils/growthFeaturesDb';
import { escapeCsvCell, triggerBlobDownload } from '../../utils/validation';
import { toCustomerSafeError } from '../../utils/authErrors';
import type {
  CustomerReturnRequest,
  CustomerReturnStatus,
  ProductQuestion,
  StockNotificationRecord,
} from '../../types/commerce';

interface AdminGrowthHubTabProps {
  lang: 'en' | 'bn';
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminGrowthHubTab: React.FC<AdminGrowthHubTabProps> = ({ lang, showToast }) => {
  const isBn = lang === 'bn';
  const [section, setSection] = useState<'qa' | 'returns' | 'restock'>('qa');
  const [loading, setLoading] = useState(true);
  const [rulesPending, setRulesPending] = useState(false);

  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [returnsList, setReturnsList] = useState<CustomerReturnRequest[]>([]);
  const [restockList, setRestockList] = useState<StockNotificationRecord[]>([]);

  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [returnNoteDrafts, setReturnNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [qRes, rRes, sRes] = await Promise.all([
        adminFetchAllQuestions(),
        adminFetchAllReturnRequests(),
        adminFetchStockNotifications(),
      ]);
      setQuestions(qRes.questions);
      setReturnsList(rRes.requests);
      setRestockList(sRes.items);
      setRulesPending(qRes.rulesPending || rRes.rulesPending || sRes.rulesPending);
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'ডেটা লোড করা যায়নি।', 'Failed to load growth hub data.'),
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [lang, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAnswer = async (item: ProductQuestion, status: ProductQuestion['status']) => {
    setBusyId(item.id);
    try {
      const answer = (answerDrafts[item.id] ?? item.answer ?? '').trim();
      await adminAnswerQuestion({ id: item.id, answer, status });
      showToast(isBn ? 'প্রশ্নের উত্তর আপডেট হয়েছে।' : 'Question updated.', 'success');
      await loadAll();
    } catch (err) {
      showToast(toCustomerSafeError(err, lang, 'আপডেট ব্যর্থ হয়েছে।', 'Update failed.'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    setBusyId(id);
    try {
      await adminDeleteQuestion(id);
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      showToast(isBn ? 'প্রশ্ন মুছে ফেলা হয়েছে।' : 'Question removed.', 'info');
    } catch (err) {
      showToast(toCustomerSafeError(err, lang, 'মুছা যায়নি।', 'Delete failed.'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReturnStatus = async (req: CustomerReturnRequest, status: CustomerReturnStatus) => {
    setBusyId(req.id);
    try {
      const adminNote = (returnNoteDrafts[req.id] ?? req.adminNote ?? '').trim();
      await adminUpdateReturnRequest({ id: req.id, status, adminNote });
      showToast(isBn ? 'রিটার্ন স্ট্যাটাস আপডেট হয়েছে।' : 'Return status updated.', 'success');
      await loadAll();
    } catch (err) {
      showToast(toCustomerSafeError(err, lang, 'আপডেট ব্যর্থ হয়েছে।', 'Update failed.'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleNotified = async (item: StockNotificationRecord) => {
    setBusyId(item.id);
    try {
      await adminMarkStockNotified(item.id, !item.notified);
      setRestockList((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, notified: !x.notified } : x))
      );
      showToast(isBn ? 'আপডেট হয়েছে।' : 'Status updated.', 'success');
    } catch (err) {
      showToast(toCustomerSafeError(err, lang, 'আপডেট ব্যর্থ।', 'Failed.'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const exportRestockCsv = () => {
    const header = ['Product', 'Contact', 'Notified', 'Requested At'];
    const rows = restockList.map((r) => [
      escapeCsvCell(r.productName),
      escapeCsvCell(r.contact),
      escapeCsvCell(r.notified ? 'Yes' : 'No'),
      escapeCsvCell(r.createdAt),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `restock-subscribers-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSection('qa')}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              section === 'qa' ? 'bg-[#131921] text-white' : 'bg-[#F1F5F9] text-[#334155]'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {isBn ? `প্রশ্ন ও উত্তর (${questions.length})` : `Product Q&A (${questions.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSection('returns')}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              section === 'returns' ? 'bg-[#131921] text-white' : 'bg-[#F1F5F9] text-[#334155]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isBn ? `রিটার্ন/এক্সচেঞ্জ (${returnsList.length})` : `Returns (${returnsList.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSection('restock')}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              section === 'restock' ? 'bg-[#131921] text-white' : 'bg-[#F1F5F9] text-[#334155]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            {isBn ? `স্টক অ্যালার্ট (${restockList.length})` : `Restock Alerts (${restockList.length})`}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {isBn ? 'রিফ্রেশ' : 'Refresh'}
        </button>
      </div>

      {rulesPending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {isBn
            ? 'নতুন Q&A, Return ও Restock Alert কালেকশন চালু করতে সর্বশেষ firestore.rules Firebase Console-এ পাবলিশ করুন।'
            : 'Publish the latest firestore.rules in Firebase Console to enable Q&A, Returns, and Restock Alerts.'}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 flex items-center justify-center gap-2 text-sm text-[#64748B]">
          <Loader2 className="w-4 h-4 animate-spin" />
          {isBn ? 'লোড হচ্ছে...' : 'Loading...'}
        </div>
      ) : section === 'qa' ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
          {questions.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#64748B]">
              {isBn ? 'এখনো কোনো প্রশ্ন আসেনি।' : 'No customer questions yet.'}
            </p>
          ) : (
            questions.map((q) => (
              <div key={q.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#0B5FD7]">{q.productName}</p>
                    <p className="text-sm font-semibold text-[#0F172A] mt-0.5">{q.question}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {q.askerName} · {new Date(q.createdAt).toLocaleDateString()} · Status:{' '}
                      <strong className="uppercase">{q.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => void handleDeleteQuestion(q.id)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    aria-label="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={answerDrafts[q.id] ?? q.answer ?? ''}
                    onChange={(e) => setAnswerDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder={isBn ? 'অফিসিয়াল উত্তর লিখুন...' : 'Write official answer...'}
                    className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => void handleAnswer(q, 'published')}
                    className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    {isBn ? 'উত্তর ও পাবলিশ' : 'Answer & Publish'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => void handleAnswer(q, 'hidden')}
                    className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs font-bold text-[#475569] hover:bg-slate-50 cursor-pointer"
                  >
                    {isBn ? 'হাইড' : 'Hide'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : section === 'returns' ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
          {returnsList.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#64748B]">
              {isBn ? 'কোনো রিটার্ন / এক্সচেঞ্জ অনুরোধ নেই।' : 'No return or exchange requests.'}
            </p>
          ) : (
            returnsList.map((r) => (
              <div key={r.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-extrabold text-[#0F172A]">{r.orderNumber}</span>
                    <span className="ml-2 text-xs font-bold uppercase text-[#0B5FD7]">{r.requestType}</span>
                    <span className="ml-2 text-xs font-semibold text-amber-700">[{r.status}]</span>
                  </div>
                  <span className="text-[11px] text-[#64748B]">
                    {new Date(r.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#334155]">{r.reason}</p>
                <p className="text-xs text-[#475569]">{r.details}</p>
                {r.images && r.images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {r.images
                      .filter((url) => typeof url === 'string' && url.startsWith('https://'))
                      .map((url) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                          <img src={url} alt="Return proof" className="w-14 h-14 object-cover rounded-lg border" />
                        </a>
                      ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 items-center pt-1">
                  <input
                    type="text"
                    value={returnNoteDrafts[r.id] ?? r.adminNote ?? ''}
                    onChange={(e) => setReturnNoteDrafts((p) => ({ ...p, [r.id]: e.target.value }))}
                    placeholder={isBn ? 'অ্যাডমিন নোট...' : 'Admin note...'}
                    className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs"
                  />
                  {(['approved', 'pickup_scheduled', 'completed', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleReturnStatus(r, st)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        st === 'rejected'
                          ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                          : st === 'completed'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-[#CBD5E1] text-[#334155] hover:bg-slate-50'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#334155]">
              {isBn ? 'স্টকে এলে জানানোর সাবস্ক্রাইবার তালিকা' : 'Back-in-Stock Alert Subscribers'}
            </p>
            {restockList.length > 0 && (
              <button
                type="button"
                onClick={exportRestockCsv}
                className="h-8 px-3 rounded-lg border border-[#CBD5E1] text-xs font-bold inline-flex items-center gap-1 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            )}
          </div>
          {restockList.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#64748B]">
              {isBn ? 'এখনো কোনো স্টক অ্যালার্ট অনুরোধ নেই।' : 'No restock alert requests yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {restockList.map((item) => (
                <div key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-[#0F172A]">{item.productName}</p>
                    <p className="text-[#475569]">{item.contact}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleToggleNotified(item)}
                    className={`h-8 px-3 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
                      item.notified
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {item.notified
                      ? isBn ? 'জানানো হয়েছে' : 'Notified'
                      : isBn ? 'পেন্ডিং' : 'Mark Notified'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
