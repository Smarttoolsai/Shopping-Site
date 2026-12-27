import React, { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { getActiveImageUploadProvider, uploadProductImageFile } from '../../utils/imageUpload';
import { useLanguage } from '../../context/LanguageContext';

interface ImageUploadButtonProps {
  onUploaded: (url: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
}

export const ImageUploadButton: React.FC<ImageUploadButtonProps> = ({
  onUploaded,
  onError,
  disabled = false,
  label,
  compact = false,
}) => {
  const { lang } = useLanguage();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const provider = getActiveImageUploadProvider();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadProductImageFile(file, lang);
      onUploaded(url);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ছবি আপলোড করা যায়নি।'
            : 'Could not upload image.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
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
              ? `${provider === 'cloudinary' ? 'Cloudinary' : 'ImgBB'}-এ সরাসরি ছবি আপলোড করুন`
              : `Upload directly to ${provider === 'cloudinary' ? 'Cloudinary' : 'ImgBB'}`
            : lang === 'bn'
              ? 'সরাসরি আপলোডের জন্য Netlify environment variable সেট করুন'
              : 'Configure Cloudinary or ImgBB env vars in Netlify for direct uploads'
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
            ? lang === 'bn'
              ? 'আপলোড হচ্ছে...'
              : 'Uploading...'
            : label || (lang === 'bn' ? 'ফাইল আপলোড' : 'Upload Image')}
        </span>
      </button>
    </>
  );
};
