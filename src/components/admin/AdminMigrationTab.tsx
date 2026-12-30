import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, Download, FileJson, Upload } from 'lucide-react';
import { auth } from '../../firebase';
import { runNonDestructiveMigration, type MigrationReportRow } from '../../utils/firestoreDb';
import { validateMigrationBundle, type MigrationBundleValidation } from '../../utils/validation';

const EXPECTED_BUNDLE_SHA256 =
  '45a79dd48e6f70d447407eb68f63e6ea5bcde1179473514004a80d4f5d4dfc0d';

interface AdminMigrationTabProps {
  onRefresh: () => Promise<void>;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  lang?: 'bn' | 'en';
}

type ParsedBundle = {
  exportedAt?: string;
  source?: string;
  collections: Record<string, Array<{ id: string } & Record<string, unknown>>>;
};

export const AdminMigrationTab: React.FC<AdminMigrationTabProps> = ({
  onRefresh,
  showToast,
  lang = 'bn',
}) => {
  const [fileName, setFileName] = useState('');
  const [bundle, setBundle] = useState<ParsedBundle | null>(null);
  const [validation, setValidation] = useState<MigrationBundleValidation | null>(null);
  const [running, setRunning] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [loadingFromServer, setLoadingFromServer] = useState(false);
  const [downloadVerifiedHash, setDownloadVerifiedHash] = useState<string | null>(null);
  const [report, setReport] = useState<MigrationReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchVerifiedBundleBytes = async (): Promise<{ bytes: ArrayBuffer; sha256: string }> => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error(
        lang === 'bn'
          ? 'প্রথমে আপনার ভেরিফায়েড অ্যাডমিন অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
          : 'Please sign in with your verified admin account first.'
      );
    }
    const idToken = await user.getIdToken(false);
    const res = await fetch('/api/admin/migration-bundle', {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error || `Request failed (${res.status}).`);
      }
      throw new Error(
        lang === 'bn'
          ? 'নিরাপত্তার কারণে ওয়ান-টাইম মাইগ্রেশন বান্ডেলটি লাইভ ওয়েবসাইটে রাখা হয়নি (404)। প্রয়োজন হলে "Or Select Local JSON" বাটন দিয়ে আপনার লোকাল ফাইল আপলোড করুন অথবা AI Studio প্রিভিউ থেকে চালান।'
          : `For security, the one-time migration bundle is not hosted on the live production site (${res.status}). Upload your local JSON file below or run it from the AI Studio dev preview.`
      );
    }
    const bytes = await res.arrayBuffer();
    const digestBuf = await crypto.subtle.digest('SHA-256', bytes);
    const computedSha256 = Array.from(new Uint8Array(digestBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    if (computedSha256 !== EXPECTED_BUNDLE_SHA256) {
      throw new Error('Bundle SHA-256 mismatch. Operation aborted for safety.');
    }
    return { bytes, sha256: computedSha256 };
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setReport(null);
    setDownloadVerifiedHash(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as ParsedBundle;
        const result = validateMigrationBundle(parsed);
        setBundle(parsed);
        setValidation(result);
        if (!result.valid) {
          showToast('Migration bundle failed validation. Fix errors before importing.', 'error');
        } else {
          showToast('Migration bundle validated. Ready for non-destructive import.', 'success');
        }
      } catch {
        setBundle(null);
        setValidation(null);
        setError('Could not parse JSON file. Select a valid firestore-migration-bundle.json export.');
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected file.');
    };
    reader.readAsText(file);
  };

  const handleRunMigration = async () => {
    if (!bundle || !validation?.valid) return;
    setRunning(true);
    setError(null);
    try {
      const result = await runNonDestructiveMigration(bundle);
      setReport(result);
      showToast('Non-destructive Firestore import complete. Existing documents were skipped.', 'success');
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Migration failed.';
      setError(msg);
      showToast('Migration stopped with an error. Check rules deployment and admin allowlist.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleLoadBundleInPreview = async () => {
    setLoadingFromServer(true);
    setError(null);
    setReport(null);
    setDownloadVerifiedHash(null);
    try {
      const { bytes, sha256 } = await fetchVerifiedBundleBytes();
      const text = new TextDecoder('utf-8').decode(bytes);
      const parsed = JSON.parse(text) as ParsedBundle;
      const result = validateMigrationBundle(parsed);
      setBundle(parsed);
      setValidation(result);
      setFileName('firestore-migration-bundle.json (preview server)');
      setDownloadVerifiedHash(sha256);
      if (!result.valid) {
        showToast('Loaded bundle failed validation. Fix errors before importing.', 'error');
      } else {
        showToast('Bundle loaded & SHA-256 verified. Ready for Non-Destructive Import.', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load migration bundle.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoadingFromServer(false);
    }
  };

  const handleDownloadBundle = async () => {
    setDownloading(true);
    setError(null);
    setDownloadVerifiedHash(null);
    try {
      const { bytes, sha256 } = await fetchVerifiedBundleBytes();
      const blob = new Blob([bytes], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'firestore-migration-bundle.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setDownloadVerifiedHash(sha256);
      showToast('Migration bundle downloaded and SHA-256 verified.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to download migration bundle.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              {lang === 'bn'
                ? 'এককালীন নিরাপদ Firestore মাইগ্রেশন'
                : 'One-Time Non-Destructive Firestore Migration'}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5 leading-relaxed">
              {lang === 'bn' ? (
                <>
                  আপনার অ্যাডমিন সেশন দিয়ে ভেরিফায়েড{' '}
                  <code className="font-mono text-xs bg-[#F1F5F9] px-1.5 py-0.5 rounded">
                    data/migration/firestore-migration-bundle.json
                  </code>{' '}
                  বান্ডেল লোড বা ডাউনলোড করুন। প্রতিটি ডকুমেন্ট ID আগে যাচাই করা হয় — বিদ্যমান রেকর্ড{' '}
                  <strong>কখনোই ওভাররাইট হবে না</strong>।
                </>
              ) : (
                <>
                  Load or download the verified{' '}
                  <code className="font-mono text-xs bg-[#F1F5F9] px-1.5 py-0.5 rounded">
                    data/migration/firestore-migration-bundle.json
                  </code>{' '}
                  bundle securely using your allowlisted admin session. Every document ID is checked first: existing records are <strong>never overwritten</strong>.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-xl p-4 text-xs text-[#78350F] space-y-1.5">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'নিরাপত্তা নিশ্চয়তা' : 'Safety Guarantees'}</span>
          </p>
          <ul className="list-disc pl-5 space-y-1">
            {lang === 'bn' ? (
              <>
                <li>স্টোরফ্রন্ট পেজ লোডে কোনো অটো-সিডিং চলে না।</li>
                <li>আর্কাইভড ই-বুক রেকর্ডসহ প্রতিটি ডকুমেন্ট ID হুবহু সংরক্ষিত থাকে।</li>
                <li>সাপ্লায়ার খরচ আলাদা করে অ্যাডমিন-অনলি <code className="font-mono">productCosts</code> এবং প্রাইভেট নোট <code className="font-mono">settings/private</code>-এ রাখা হয়।</li>
                <li>বান্ডেলটি Firebase ID টোকেন, লাইভ <code className="font-mono">/admins/&#123;uid&#125;</code> যাচাই ও SHA-256 চেকের মাধ্যমে সুরক্ষিত থাকে।</li>
              </>
            ) : (
              <>
                <li>Zero auto-seeding runs on storefront page load.</li>
                <li>Preserves exact document IDs, including archived legacy ebook records.</li>
                <li>Splits supplier costs into admin-only <code className="font-mono">productCosts</code> and private notes into <code className="font-mono">settings/private</code>.</li>
                <li>Bundle stays private behind Firebase ID token + live <code className="font-mono">/admins/&#123;uid&#125;</code> verification and SHA-256 checking.</li>
              </>
            )}
          </ul>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={loadingFromServer || downloading || running}
            onClick={() => void handleLoadBundleInPreview()}
            className="h-11 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60"
          >
            <FileJson className="w-4 h-4" />
            <span>
              {loadingFromServer
                ? lang === 'bn'
                  ? 'লোড ও যাচাই হচ্ছে...'
                  : 'Loading & Verifying...'
                : lang === 'bn'
                  ? 'ভেরিফায়েড বান্ডেল লোড (প্রিভিউ)'
                  : 'Load Verified Bundle (Preview)'}
            </span>
          </button>

          <button
            type="button"
            disabled={downloading || loadingFromServer}
            onClick={() => void handleDownloadBundle()}
            className="h-11 px-5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>
              {downloading
                ? lang === 'bn'
                  ? 'যাচাই ও ডাউনলোড হচ্ছে...'
                  : 'Verifying & Downloading...'
                : lang === 'bn'
                  ? 'ভেরিফায়েড বান্ডেল ডাউনলোড (.json)'
                  : 'Download Verified Bundle (.json)'}
            </span>
          </button>

          <label className="h-11 px-5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#EFF6FF] text-xs sm:text-sm font-bold text-[#0F172A] inline-flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>
              {fileName
                ? lang === 'bn'
                  ? `লোড হয়েছে: ${fileName}`
                  : `Loaded: ${fileName}`
                : lang === 'bn'
                  ? 'অথবা লোকাল JSON বাছাই করুন'
                  : 'Or Select Local JSON'}
            </span>
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleFileChange}
            />
          </label>

          {bundle && validation?.valid && (
            <button
              type="button"
              disabled={running}
              onClick={() => void handleRunMigration()}
              className="h-11 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              <span>
                {running
                  ? lang === 'bn'
                    ? 'ইমপোর্ট হচ্ছে...'
                    : 'Importing...'
                  : lang === 'bn'
                    ? 'নিরাপদ ইমপোর্ট চালান'
                    : 'Run Non-Destructive Import'}
              </span>
            </button>
          )}
        </div>

        {downloadVerifiedHash && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>SHA-256 Integrity Verified</span>
            </p>
            <p className="font-mono break-all text-[11px]">{downloadVerifiedHash}</p>
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs font-semibold">
            {error}
          </div>
        )}
      </div>

      {validation && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
              {validation.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600" />
              )}
              <span>
                {lang === 'bn' ? 'বান্ডেল যাচাই:' : 'Bundle Validation:'}{' '}
                {validation.valid
                  ? lang === 'bn'
                    ? 'সফল'
                    : 'Passed'
                  : lang === 'bn'
                    ? `${validation.errors.length}টি সমস্যা পাওয়া গেছে`
                    : `${validation.errors.length} issue(s) found`}
              </span>
            </h3>
            {bundle?.exportedAt && (
              <span className="text-[11px] text-[#64748B] font-mono">
                {lang === 'bn' ? 'এক্সপোর্ট:' : 'Exported:'}{' '}
                {bundle.exportedAt.slice(0, 19).replace('T', ' ')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            {Object.entries(validation.counts).map(([col, count]) => (
              <div key={col} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <p className="font-mono text-[#64748B] truncate">{col}</p>
                <p className="font-display text-lg font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                  {count}
                </p>
              </div>
            ))}
          </div>

          {validation.archivedEbookIds.length > 0 && (
            <p className="text-xs text-[#475569]">
              <strong>Archived ebook records preserved:</strong>{' '}
              <span className="font-mono">{validation.archivedEbookIds.join(', ')}</span>
            </p>
          )}

          {validation.errors.length > 0 && (
            <ul className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800 list-disc pl-5 space-y-1">
              {validation.errors.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {report && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            {lang === 'bn' ? 'লাইভ Firestore যাচাই রিপোর্ট' : 'Live Firestore Verification Report'}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm min-w-[520px]">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <tr>
                  <th className="py-2.5 px-3 text-left font-semibold">
                    {lang === 'bn' ? 'কালেকশন' : 'Collection'}
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold">
                    {lang === 'bn' ? 'সোর্স বান্ডেল' : 'Source Bundle'}
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold">
                    {lang === 'bn' ? 'নতুন তৈরি' : 'Created'}
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold">
                    {lang === 'bn' ? 'বাদ (বিদ্যমান)' : 'Skipped Existing'}
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold">
                    {lang === 'bn' ? 'লাইভ মোট' : 'Live Total'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {report.map((row) => (
                  <tr key={row.collection}>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0F172A]">{row.collection}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{row.sourceCount}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 font-semibold">{row.created}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#64748B]">{row.skippedExisting}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#0B1F3A]">{row.liveTotalAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
