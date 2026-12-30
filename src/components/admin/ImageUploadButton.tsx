import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import {
  fetchR2UploadAvailability,
  getActiveImageUploadProvider,
  uploadMediaFile,
  type ImageUploadProvider,
  type MediaFolder,
  type MediaUploadKind,
} from '../../utils/imageUpload';
import { useLanguage } from '../../context/LanguageContext';

interface ImageUploadButtonProps {
  onUploaded: (url: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  folder?: MediaFolder;
  kind?: MediaUploadKind;
  accept?: string;
}

const DEFAULT_ACCEPT_BY_KIND: Record<MediaUploadKind, string> = {
  image: 'image/jpeg,image/png,image/webp,image/gif,image/avif',
  video: 'video/mp4,video/x-m4v,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov',
  pdf: 'application/pdf,.pdf',
  any: 'image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/x-m4v,video/webm,video/quicktime,application/pdf,.mp4,.m4v,.webm,.mov,.pdf',
};

function providerLabel(provider: ImageUploadProvider): string {
  if (provider === 'r2') return 'Cloudflare R2';
  if (provider === 'cloudinary') return 'Cloudinary';
  if (provider === 'imgbb') return 'ImgBB';
  return '';
}

export const ImageUploadButton: React.FC<ImageUploadButtonProps> = ({
  onUploaded,
  onError,
  disabled = false,
  label,
  compact = false,
  folder,
  kind = 'image',
  accept,
}) => {
  const { lang } = useLanguage();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [provider, setProvider] = useState<ImageUploadProvider>(() => getActiveImageUploadProvider());

  useEffect(() => {
    let active = true;
    void fetchR2UploadAvailability().then((ready) => {
      if (!active) return;
      if (ready) setProvider('r2');
      else setProvider(getActiveImageUploadProvider());
    });
    return () => {
      active = false;
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setProgress(0);
    try {
      const url = await uploadMediaFile(file, {
        folder,
        kind,
        lang,
        onProgress: (pct) => setProgress(pct),
      });
      onUploaded(url);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ফাইল আপলোড করা যায়নি।'
            : 'Could not upload file.'
      );
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const pLabel = providerLabel(provider);
  const defaultLabel =
    kind === 'video'
      ? lang === 'bn'
        ? 'ভিডিও আপলোড'
        : 'Upload Video'
      : kind === 'pdf'
        ? lang === 'bn'
          ? 'PDF আপলোড'
          : 'Upload PDF'
        : kind === 'any'
          ? lang === 'bn'
            ? 'ফাইল আপলোড'
            : 'Upload File'
          : lang === 'bn'
            ? 'ফাইল আপলোড'
            : 'Upload Image';

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept || DEFAULT_ACCEPT_BY_KIND[kind]}
        onChange={(e) => void handleFileChange(e)}
        className="sr-only"
      />
      <button
        type="button"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        title={
          provider
            ? lang === 'bn'
              ? `${pLabel}-এ সরাসরি ফাইল আপলোড করুন`
              : `Upload directly to ${pLabel}`
            : lang === 'bn'
              ? 'সরাসরি আপলোডের জন্য Vercel-এ Cloudflare R2 বা ImgBB ভেরিয়েবল সেট করুন'
              : 'Configure Cloudflare R2 or ImgBB env vars on Vercel for direct uploads'
        }
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 btn-press ${
          compact ? 'h-9 px-3 text-xs' : 'h-10 px-3.5 text-xs'
        } ${
          provider
            ? 'bg-[#EFF6FF] hover:bg-[#DBEAFE] border-[#BFDBFE] text-[#1D4ED8]'
            : 'bg-[#F8FAFC] hover:bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
        }`}
      >
        {uploading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Upload className="w-3.5 h-3.5" />
        )}
        <span>
          {uploading
            ? progress !== null && progress > 0 && progress < 100
              ? `${progress}%...`
              : lang === 'bn'
                ? 'আপলোড হচ্ছে...'
                : 'Uploading...'
            : label || defaultLabel}
        </span>
      </button>
    </>
  );
};
