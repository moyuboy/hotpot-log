import type { PhotoEntry } from '../domain/types';

export async function compressImageFile(file: File, maxSide = 1280, quality = 0.8): Promise<PhotoEntry> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件（JPG / PNG / HEIC 截图等）');
  if (file.size > 25 * 1024 * 1024) throw new Error('单张图片不能超过 25MB');
  if (typeof document === 'undefined') throw new Error('当前环境不支持图片处理');

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片读取失败，请换一张试试（部分 iPhone HEIC 原图建议先截屏再上传）'));
      el.src = objectUrl;
    });
    const w0 = img.naturalWidth || 1, h0 = img.naturalHeight || 1;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法初始化图像画布');
    ctx.drawImage(img, 0, 0, w, h);
    let mime = 'image/jpeg';
    let dataUrl = canvas.toDataURL(mime, quality);
    if (!dataUrl.startsWith('data:image/jpeg') && !dataUrl.startsWith('data:image/webp')) {
      mime = 'image/png'; dataUrl = canvas.toDataURL('image/png');
    }
    // 供 AI 识别的小图（最长边 960，够看清文字与菜品又节省 token）
    const aiScale = Math.min(1, 960 / Math.max(w, h));
    let thumbDataUrl = dataUrl;
    if (aiScale < 1) {
      const tc = document.createElement('canvas');
      tc.width = Math.max(1, Math.round(w * aiScale)); tc.height = Math.max(1, Math.round(h * aiScale));
      const tctx = tc.getContext('2d');
      if (tctx) { tctx.drawImage(canvas, 0, 0, tc.width, tc.height); thumbDataUrl = tc.toDataURL('image/jpeg', 0.78); }
    }
    const byteSize = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
    return { id: crypto.randomUUID(), dataUrl, thumbDataUrl, width: w, height: h, byteSize, createdAt: Date.now() };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
