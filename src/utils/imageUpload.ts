import { isValidImageUrl } from './validation';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export type ImageUploadProvider = 'cloudinary' | 'imgbb' | null;

export function getActiveImageUploadProvider(): ImageUploadProvider {
  const cloudName = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  if (cloudName && uploadPreset) return 'cloudinary';
  const imgbbKey = String(import.meta.env.VITE_IMGBB_API_KEY || '').trim();
  if (imgbbKey) return 'imgbb';
  return null;
}

export async function uploadProductImageFile(
  file: File,
  lang: 'en' | 'bn' = 'en'
): Promise<string> {
  const isBn = lang === 'bn';

  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error(
      isBn
        ? 'শুধু JPG, PNG, WebP বা GIF ছবি আপলোড করা যাবে।'
        : 'Only JPG, PNG, WebP, or GIF images are allowed.'
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      isBn
        ? 'ছবির সাইজ সর্বোচ্চ ৫ MB হতে হবে।'
        : 'Image file size must be 5 MB or smaller.'
    );
  }

  const provider = getActiveImageUploadProvider();
  if (!provider) {
    throw new Error(
      isBn
        ? 'ডাইরেক্ট আপলোড চালু করতে Netlify-তে VITE_CLOUDINARY_CLOUD_NAME এবং VITE_CLOUDINARY_UPLOAD_PRESET (অথবা VITE_IMGBB_API_KEY) যোগ করুন।'
        : 'To enable direct uploads, add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET (or VITE_IMGBB_API_KEY) in Netlify environment variables.'
    );
  }

  if (provider === 'cloudinary') {
    const cloudName = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
    const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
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
    return url;
  }

  // ImgBB fallback provider
  const imgbbKey = String(import.meta.env.VITE_IMGBB_API_KEY || '').trim();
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
  return rawUrl;
}
