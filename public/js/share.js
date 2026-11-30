// Foto e condivisione su WhatsApp.
// - Le foto vengono ridimensionate e ricodificate nel telefono: i metadati EXIF
//   (posizione GPS compresa) non lasciano mai il dispositivo.
// - WhatsApp: con foto si apre il foglio di condivisione di sistema (si sceglie
//   WhatsApp e il contatto); senza foto si apre direttamente la chat con il numero.
import { api } from './api.js';
import { IS_NATIVE } from './config.js';

export function waLink(phone, text) {
  const p = String(phone || '').replace(/[^\d]/g, '');
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

// Apre la scelta foto (fotocamera o galleria) e restituisce un JPEG ridotto come data URL.
export function pickPhoto({ max = 1280, quality = 0.8 } = {}) {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    document.body.append(input);
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) { resolve(null); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Immagine non leggibile')); };
      img.src = url;
    }, { once: true });
    input.click();
  });
}

// Conversione locale (fetch su data: sarebbe bloccato dalla CSP).
function dataUrlToBlob(d) {
  const [head, b64] = d.split(',');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) });
}

// Condivide testo + foto: foglio di condivisione nativo (app Android) o Web Share (browser).
export async function shareWithPhoto(text, dataUrl) {
  if (IS_NATIVE && window.MFANative?.shareImage) {
    await window.MFANative.shareImage(dataUrl, text);
    return true;
  }
  if (dataUrl && navigator.canShare) {
    const file = new File([dataUrlToBlob(dataUrl)], 'missione.jpg', { type: 'image/jpeg' });
    if (navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return true;
    }
  }
  window.open(waLink('', text), '_blank', 'noopener');
  return false;
}

// Le foto sul server richiedono l'autenticazione: si scaricano e si mostrano come blob.
const cache = new Map();
export async function photoDataUrl(name) {
  if (cache.has(name)) return cache.get(name);
  const blob = await api.photoBlob(name);
  const d = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
  cache.set(name, d);
  return d;
}

export function hydratePhotos(root) {
  root.querySelectorAll('img[data-photo]:not([src])').forEach((img) => {
    photoDataUrl(img.dataset.photo).then((d) => { img.src = d; }).catch(() => { img.alt = 'Foto scaduta'; img.classList.add('gone'); });
  });
}
