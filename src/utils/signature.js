// Helpers for creating a signature image (PNG with a transparent background).
// Everything here runs in the browser; `pngSize` is also used by the PDF builder (and works in Node).

export const SIG_MAX_W = 600;
export const SIG_MAX_H = 200;
export const MAX_DATAURL_CHARS = 150000; // must stay below the 200000 limit in firestore.rules

export const SIG_METHODS = ['draw', 'type', 'upload'];

/** True for a PNG data URL small enough to store (mirrors validPng() in firestore.rules). */
export const isSignatureDataUrl = (value) =>
  typeof value === 'string' && value.length <= MAX_DATAURL_CHARS && /^data:image\/png;base64,.+/.test(value);

// Signature "templates": script fonts the member can pick from (loaded from Google Fonts in index.html).
export const SIGNATURE_FONTS = [
  { id: 'great-vibes', label: 'Elegant', family: '"Great Vibes", cursive', load: '"Great Vibes"' },
  { id: 'dancing', label: 'Classic', family: '"Dancing Script", cursive', load: '"Dancing Script"' },
  { id: 'allura', label: 'Formal', family: '"Allura", cursive', load: '"Allura"' },
  { id: 'sacramento', label: 'Slim', family: '"Sacramento", cursive', load: '"Sacramento"' },
  { id: 'caveat', label: 'Quick', family: '"Caveat", cursive', load: '"Caveat"' },
  { id: 'homemade', label: 'Handwritten', family: '"Homemade Apple", cursive', load: '"Homemade Apple"' },
];

export const INK_COLORS = [
  { id: 'black', label: 'Black', value: '#111111' },
  { id: 'blue', label: 'Blue', value: '#1b3f9a' },
];

/** Width and height of a PNG data URL, read from its header (no image decoding needed). */
export function pngSize(dataUrl) {
  try {
    const b64 = String(dataUrl).split(',')[1] || '';
    const bin = atob(b64.slice(0, 44)); // first 33 bytes: 8 signature + 8 chunk header + 8 width/height
    const n = (i) => ((bin.charCodeAt(i) << 24) | (bin.charCodeAt(i + 1) << 16) | (bin.charCodeAt(i + 2) << 8) | bin.charCodeAt(i + 3)) >>> 0;
    const w = n(16);
    const h = n(20);
    return w > 0 && h > 0 ? { w, h } : { w: 3, h: 1 };
  } catch {
    return { w: 3, h: 1 };
  }
}

const newCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

/** Crops transparent margins. Returns null when nothing was drawn. */
export function trimCanvas(src, pad = 6) {
  const { width, height } = src;
  const data = src.getContext('2d').getImageData(0, 0, width, height).data;
  let minX = width; let minY = height; let maxX = -1; let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const w = Math.min(width, maxX + pad + 1) - x0;
  const h = Math.min(height, maxY + pad + 1) - y0;
  const out = newCanvas(w, h);
  out.getContext('2d').drawImage(src, x0, y0, w, h, 0, 0, w, h);
  return out;
}

/** Trim + scale a canvas down so the PNG is small enough to store. Returns a data URL, or '' if the canvas is empty. */
export function canvasToSignature(src) {
  const trimmed = trimCanvas(src);
  if (!trimmed) return '';
  let scale = Math.min(1, SIG_MAX_W / trimmed.width, SIG_MAX_H / trimmed.height);
  for (let i = 0; i < 8; i += 1) {
    const out = newCanvas(trimmed.width * scale, trimmed.height * scale);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(trimmed, 0, 0, out.width, out.height);
    const url = out.toDataURL('image/png');
    if (url.length <= MAX_DATAURL_CHARS) return url;
    scale *= 0.8;
  }
  return '';
}

/** Draws typed text in one of the template fonts. */
export async function renderTypedSignature(text, font, color) {
  const size = 120;
  try { await document.fonts.load(`${size}px ${font.load}`, text); } catch { /* falls back to cursive */ }
  const probe = newCanvas(10, 10).getContext('2d');
  probe.font = `${size}px ${font.family}`;
  const w = Math.ceil(probe.measureText(text).width) + size;
  const c = newCanvas(w, size * 2);
  const ctx = c.getContext('2d');
  ctx.font = `${size}px ${font.family}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, size);
  return canvasToSignature(c);
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')); };
    img.src = url;
  });
}

/** An uploaded photo/scan -> a signature PNG. `removeWhite` turns the paper colour transparent. */
export async function imageFileToSignature(file, { removeWhite = true } = {}) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Please choose an image file (PNG or JPG).');
  if (file.size > 8 * 1024 * 1024) throw new Error('That image is too large. Please use one under 8 MB.');
  const img = await loadImage(file);
  const scale = Math.min(1, 1200 / img.width, 600 / img.height);
  const c = newCanvas(img.width * scale, img.height * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if (removeWhite) {
    const frame = ctx.getImageData(0, 0, c.width, c.height);
    const d = frame.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      let keep = 1;
      if (lum >= 225) keep = 0;
      else if (lum > 165) keep = (225 - lum) / 60;
      d[i + 3] = Math.round(d[i + 3] * keep);
    }
    ctx.putImageData(frame, 0, 0);
  }
  return canvasToSignature(c);
}

/** Saves a data URL as a file (works on phones too). */
export async function downloadDataUrl(dataUrl, fileName) {
  const blob = await (await fetch(dataUrl)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const signatureFileName = (name) =>
  `Signature_${String(name || 'member').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'member'}.png`;
