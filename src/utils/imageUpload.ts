import { auth } from '../firebase';
import { isValidImageUrl } from './validation';

const MAX_IMAGE_FALLBACK_BYTES = 5 * 1024 * 1024;
const MAX_R2_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_R2_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_R2_PDF_BYTES = 25 * 1024 * 1024;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/x-m4v',
  'video/webm',
  'video/quicktime',
]);

const ALLOWED_PDF_MIME_TYPES = new Set(['application/pdf']);

export type MediaFolder =
  | 'products'
  | 'categories'
  | 'banners'
  | 'blog'
  | 'videos'
  | 'documents'
  | 'media'
  | 'reviews'
  | 'returns';

export type MediaUploadKind = 'image' | 'video' | 'pdf' | 'any';
export type ImageUploadProvider = 'r2' | 'cloudinary' | 'imgbb' | null;

const R2_FALSE_CACHE_TTL_MS = 30_000;
let r2ConfiguredCache: boolean | null = null;
let r2CacheUpdatedAt = 0;
let r2StatusPromise: Promise<boolean> | null = null;

export function getActiveImageUploadProvider(): ImageUploadProvider {
  if (r2ConfiguredCache === true) return 'r2';
  const cloudName = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  if (cloudName && uploadPreset) return 'cloudinary';
  const imgbbKey = String(import.meta.env.VITE_IMGBB_API_KEY || '').trim();
  if (imgbbKey) return 'imgbb';
  return null;
}

export async function fetchR2UploadAvailability(forceRefresh = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const cacheValid =
    r2ConfiguredCache === true ||
    (r2ConfiguredCache === false && Date.now() - r2CacheUpdatedAt < R2_FALSE_CACHE_TTL_MS);
  if (!forceRefresh && cacheValid && r2ConfiguredCache !== null) return r2ConfiguredCache;
  if (!forceRefresh && r2StatusPromise) return r2StatusPromise;

  r2StatusPromise = (async () => {
    try {
      const res = await fetch('/api/media/upload?action=status', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        r2ConfiguredCache = false;
        r2CacheUpdatedAt = Date.now();
        return false;
      }
      const data = (await res.json()) as { configured?: boolean };
      r2ConfiguredCache = data.configured === true;
      r2CacheUpdatedAt = Date.now();
      return r2ConfiguredCache;
    } catch {
      r2ConfiguredCache = false;
      r2CacheUpdatedAt = Date.now();
      return false;
    } finally {
      r2StatusPromise = null;
    }
  })();

  return r2StatusPromise;
}

function isValidSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function putFileWithProgress(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType);
    if (onProgress) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Cloudflare R2 upload failed (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => {
      reject(new Error('Cloudflare R2 upload network error. Check bucket CORS settings.'));
    };
    xhr.send(file);
  });
}

function getNormalizedMime(file: File): string {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'video/x-m4v') return 'video/mp4';
  if (mime && mime !== 'application/octet-stream') return mime;
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.gif')) return 'image/gif';
  if (name.endsWith('.avif')) return 'image/avif';
  if (name.endsWith('.mp4') || name.endsWith('.m4v')) return 'video/mp4';
  if (name.endsWith('.webm')) return 'video/webm';
  if (name.endsWith('.mov')) return 'video/quicktime';
  if (name.endsWith('.pdf')) return 'application/pdf';
  return '';
}

function validateFileForKind(
  file: File,
  kind: MediaUploadKind,
  isBn: boolean,
  isR2: boolean
): { mime: string; category: 'image' | 'video' | 'pdf' } {
  const mime = getNormalizedMime(file);
  const isImage = ALLOWED_IMAGE_MIME_TYPES.has(mime);
  const isVideo = ALLOWED_VIDEO_MIME_TYPES.has(mime);
  const isPdf = ALLOWED_PDF_MIME_TYPES.has(mime);

  if (kind === 'image' && !isImage) {
    throw new Error(
      isBn
        ? 'শুধু JPG, PNG, WebP, GIF বা AVIF ছবি আপলোড করা যাবে।'
        : 'Only JPG, PNG, WebP, GIF, or AVIF images are allowed.'
    );
  }
  if (kind === 'video' && !isVideo) {
    throw new Error(
      isBn
        ? 'শুধু MP4, WebM বা MOV ভিডিও আপলোড করা যাবে।'
        : 'Only MP4, WebM, or MOV videos are allowed.'
    );
  }
  if (kind === 'pdf' && !isPdf) {
    throw new Error(
      isBn ? 'শুধু PDF ফাইল আপলোড করা যাবে।' : 'Only PDF files are allowed.'
    );
  }
  if (kind === 'any' && !isImage && !isVideo && !isPdf) {
    throw new Error(
      isBn
        ? 'শুধু ছবি (JPG/PNG/WebP/GIF/AVIF), ভিডিও (MP4/WebM/MOV) বা PDF ফাইল আপলোড করা যাবে।'
        : 'Allowed files: images (JPG/PNG/WebP/GIF/AVIF), videos (MP4/WebM/MOV), or PDF documents.'
    );
  }

  const category: 'image' | 'video' | 'pdf' = isVideo ? 'video' : isPdf ? 'pdf' : 'image';
  const maxBytes =
    category === 'video'
      ? MAX_R2_VIDEO_BYTES
      : category === 'pdf'
        ? MAX_R2_PDF_BYTES
        : isR2
          ? MAX_R2_IMAGE_BYTES
          : MAX_IMAGE_FALLBACK_BYTES;

  if (file.size <= 0) {
    throw new Error(isBn ? 'খালি ফাইল আপলোড করা যাবে না।' : 'Cannot upload an empty file.');
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(
      isBn
        ? `ফাইলের সাইজ সর্বোচ্চ ${maxMb} MB হতে হবে।`
        : `File size must be ${maxMb} MB or smaller.`
    );
  }

  return { mime, category };
}

async function uploadFileToR2(params: {
  file: File;
  mime: string;
  folder: MediaFolder;
  lang: 'en' | 'bn';
  onProgress?: (percent: number) => void;
}): Promise<string> {
  const isBn = params.lang === 'bn';
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error(
      isBn
        ? 'Cloudflare R2-তে ফাইল আপলোড করতে আগে সাইন-ইন করুন।'
        : 'Please sign in to upload files to Cloudflare R2.'
    );
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      filename: params.file.name,
      contentType: params.mime,
      sizeBytes: params.file.size,
      folder: params.folder,
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    uploadUrl?: string;
    publicUrl?: string;
    contentType?: string;
    error?: { message?: string };
  };
  if (!res.ok || !payload.uploadUrl || !payload.publicUrl) {
    throw new Error(
      payload.error?.message ||
        (isBn ? 'R2 আপলোড অনুমতি পাওয়া যায়নি।' : 'Could not authorize Cloudflare R2 upload.')
    );
  }

  await putFileWithProgress(
    payload.uploadUrl,
    params.file,
    payload.contentType || params.mime,
    params.onProgress
  );

  if (!isValidSafeHttpsUrl(payload.publicUrl)) {
    throw new Error(
      isBn ? 'আপলোড থেকে সঠিক HTTPS লিংক পাওয়া যায়নি।' : 'Upload did not return a valid HTTPS URL.'
    );
  }
  return payload.publicUrl;
}

export async function uploadMediaFile(
  file: File,
  options: {
    folder?: MediaFolder;
    kind?: MediaUploadKind;
    lang?: 'en' | 'bn';
    onProgress?: (percent: number) => void;
  } = {}
): Promise<string> {
  const lang = options.lang ?? 'en';
  const isBn = lang === 'bn';
  const kind = options.kind ?? 'image';
  const folder = options.folder ?? (kind === 'video' ? 'videos' : kind === 'pdf' ? 'documents' : 'media');

  const r2Ready = await fetchR2UploadAvailability();
  const { mime, category } = validateFileForKind(file, kind, isBn, r2Ready);

  // 1) Prefer Cloudflare R2 (handles images, videos, and PDFs directly with zero server proxy limit)
  if (r2Ready && auth.currentUser) {
    return uploadFileToR2({ file, mime, folder, lang, onProgress: options.onProgress });
  }

  // Videos and PDFs require Cloudflare R2
  if (category === 'video' || category === 'pdf') {
    if (r2Ready && !auth.currentUser) {
      throw new Error(
        isBn
          ? 'ভিডিও বা PDF আপলোড করতে আগে অ্যাডমিন অ্যাকাউন্টে সাইন-ইন করুন।'
          : 'Please sign in as an admin to upload videos or PDFs.'
      );
    }
    throw new Error(
      isBn
        ? 'ভিডিও বা PDF সরাসরি আপলোড করতে Vercel-এ Cloudflare R2 ভেরিয়েবল (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_BASE_URL) সেট করুন।'
        : 'To upload videos or PDFs directly, configure Cloudflare R2 variables on Vercel (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_BASE_URL).'
    );
  }

  // 2) Fallback for images: Cloudinary unsigned preset -> ImgBB API key
  const cloudName = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  if (cloudName && uploadPreset) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);
    formData.append('folder', 'bazarmartbd');
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      { method: 'POST', body: formData }
    );
    if (!res.ok) {
      throw new Error(
        isBn
          ? 'Cloudinary-তে ছবি আপলোড ব্যর্থ হয়েছে। সেটিংস যাচাই করুন।'
          : 'Cloudinary image upload failed. Please check your unsigned upload preset.'
      );
    }
    const json = (await res.json()) as { secure_url?: string };
    const url = String(json.secure_url || '').trim();
    if (!url || !isValidImageUrl(url)) {
      throw new Error(
        isBn ? 'আপলোড থেকে সঠিক HTTPS লিংক পাওয়া যায়নি।' : 'Upload did not return a valid HTTPS image URL.'
      );
    }
    options.onProgress?.(100);
    return url;
  }

  const imgbbKey = String(import.meta.env.VITE_IMGBB_API_KEY || '').trim();
  if (imgbbKey) {
    const formData = new FormData();
    formData.append('image', file);
    const res = await fetch(
      `https://api.imgbb.com/1/upload?key=${encodeURIComponent(imgbbKey)}`,
      { method: 'POST', body: formData }
    );
    if (!res.ok) {
      throw new Error(
        isBn
          ? 'ImgBB-তে ছবি আপলোড ব্যর্থ হয়েছে। API key যাচাই করুন।'
          : 'ImgBB image upload failed. Please verify your VITE_IMGBB_API_KEY.'
      );
    }
    const json = (await res.json()) as { data?: { url?: string; display_url?: string } };
    const rawUrl = String(json.data?.url || json.data?.display_url || '').trim().replace(/^http:\/\//i, 'https://');
    if (!rawUrl || !isValidImageUrl(rawUrl)) {
      throw new Error(
        isBn ? 'আপলোড থেকে সঠিক HTTPS লিংক পাওয়া যায়নি।' : 'Upload did not return a valid HTTPS image URL.'
      );
    }
    options.onProgress?.(100);
    return rawUrl;
  }

  throw new Error(
    isBn
      ? 'ডাইরেক্ট আপলোড চালু করতে Vercel-এ Cloudflare R2 ভেরিয়েবল (অথবা VITE_IMGBB_API_KEY / Cloudinary) যোগ করুন।'
      : 'To enable direct uploads, configure Cloudflare R2 variables (or VITE_IMGBB_API_KEY / Cloudinary) on Vercel.'
  );
}

export async function uploadProductImageFile(
  file: File,
  lang: 'en' | 'bn' = 'en',
  folder: MediaFolder = 'products'
): Promise<string> {
  return uploadMediaFile(file, { folder, kind: 'image', lang });
}
