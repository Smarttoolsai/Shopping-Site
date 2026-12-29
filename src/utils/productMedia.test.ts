import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractVimeoVideoId,
  extractYouTubeVideoId,
  isValidSafeHttpsUrl,
  parseProductVideoUrl,
  sanitizeSafeHttpsUrl,
} from './productMedia';

describe('productMedia', () => {
  it('accepts strict https URLs and rejects unsafe schemes', () => {
    assert.equal(isValidSafeHttpsUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
    assert.equal(isValidSafeHttpsUrl('https://cdn.example.com/demo.mp4'), true);
    assert.equal(isValidSafeHttpsUrl('http://example.com/video.mp4'), false);
    assert.equal(isValidSafeHttpsUrl('javascript:alert(1)'), false);
    assert.equal(isValidSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isValidSafeHttpsUrl(''), false);
    assert.equal(sanitizeSafeHttpsUrl('  https://example.com/guide  '), 'https://example.com/guide');
    assert.equal(sanitizeSafeHttpsUrl('http://example.com'), undefined);
  });

  it('extracts YouTube IDs across watch, short, shorts, and embed URLs', () => {
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
    assert.equal(extractYouTubeVideoId('https://youtube.com/shorts/abc12345678'), 'abc12345678');
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/embed/abc12345678'), 'abc12345678');
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=short'), null);
  });

  it('parses YouTube videos into privacy-enhanced youtube-nocookie embeds', () => {
    const parsed = parseProductVideoUrl('https://youtu.be/dQw4w9WgXcQ');
    assert.ok(parsed);
    assert.equal(parsed.kind, 'youtube');
    assert.equal(parsed.platformLabel, 'YouTube');
    assert.equal(
      parsed.embedUrl,
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1'
    );
  });

  it('parses Vimeo and direct MP4/WebM URLs', () => {
    assert.equal(extractVimeoVideoId('https://vimeo.com/123456789'), '123456789');
    const vimeo = parseProductVideoUrl('https://vimeo.com/123456789');
    assert.ok(vimeo);
    assert.equal(vimeo.kind, 'vimeo');
    assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/123456789?dnt=1');

    const mp4 = parseProductVideoUrl('https://cdn.example.com/media/product-demo.mp4?v=2');
    assert.ok(mp4);
    assert.equal(mp4.kind, 'direct');
  });

  it('classifies social video links safely as external fallback', () => {
    const fb = parseProductVideoUrl('https://fb.watch/abc123xyz/');
    assert.ok(fb);
    assert.equal(fb.kind, 'external');
    assert.equal(fb.platformLabel, 'Facebook Video');

    const tk = parseProductVideoUrl('https://www.tiktok.com/@shop/video/71234567890');
    assert.ok(tk);
    assert.equal(tk.kind, 'external');
    assert.equal(tk.platformLabel, 'TikTok');

    assert.equal(parseProductVideoUrl('javascript:alert(1)'), null);
  });
});
