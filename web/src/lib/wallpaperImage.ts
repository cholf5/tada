/**
 * 用户上传壁纸的浏览器端处理：任意常见图片 → 等比缩到长边 ≤2560 →
 * WebP（浏览器不支持编码时回退 JPEG）。
 *
 * 与 iconResize.ts 同一套思路：解码、缩放、编码全部发生在保存前的
 * 浏览器里，落进 IndexedDB 的是处理过的小图，不是原始文件。裁切不做
 * 在这里——窗口比例千差万别，交给背景层的 cover 显示按视口裁。
 */

import { t } from './i18n';

/** 输入文件大小上限，与参考实现（20 MB）对齐 */
const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** 存储分辨率上限：长边 2560 覆盖主流高分屏，再大只是浪费空间 */
const MAX_EDGE = 2560;
const ENCODE_QUALITY = 0.85;

export interface ProcessedWallpaper {
  blob: Blob;
  mime: string;
}

/** 等比缩放参数：长边贴住 maxEdge，比它小的图保持原样（不放大会糊）。纯函数便于测试。 */
export function fitWithin(
  srcWidth: number,
  srcHeight: number,
  maxEdge: number,
): { width: number; height: number } {
  const longest = Math.max(srcWidth, srcHeight);
  if (longest <= maxEdge || longest <= 0) {
    return { width: Math.max(1, srcWidth), height: Math.max(1, srcHeight) };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

export async function processWallpaperFile(file: File): Promise<ProcessedWallpaper> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(t('errors.wallpaperTooLarge'));
  }

  let bitmap: ImageBitmap;
  try {
    // from-image：按 EXIF 方向解码，手机竖拍的照片不会横躺
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(t('errors.readImage'));
  }

  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_EDGE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(t('errors.unsupportedImage'));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await encodeCanvas(canvas, bitmap, width, height);
    return { blob, mime: blob.type || 'image/jpeg' };
  } finally {
    bitmap.close();
  }
}

/**
 * 优先 WebP（同等画质体积最小）。canvas.toBlob 对不支持的类型会静默
 * 退回 PNG——体积可能失控，所以校验实际产物类型，不是 WebP 就改用
 * JPEG 重编（透明 PNG 会先铺白底，避免 JPEG 把透明区编码成黑色）。
 */
async function encodeCanvas(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  width: number,
  height: number,
): Promise<Blob> {
  const webp = await toBlob(canvas, 'image/webp');
  if (webp && webp.type === 'image/webp') return webp;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(t('errors.unsupportedImage'));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  const jpeg = await toBlob(canvas, 'image/jpeg');
  if (jpeg) return jpeg;
  throw new Error(t('errors.unsupportedImage'));
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, ENCODE_QUALITY);
  });
}
