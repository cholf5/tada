import { useEffect, useRef, type CSSProperties } from 'react';
import type { TadaDb } from '../db/schema';
import { useCustomWallpaperUrl, useResolvedDark, useWallpaper } from '../hooks/useWallpaper';
import {
  WALLPAPER_CUSTOM,
  applyWallpaperDocument,
  isRenderableWallpaper,
} from '../lib/wallpaper';
import { getWallpaperArt } from '../lib/wallpaperArt';

/**
 * 壁纸背景层：fixed 在整个应用内容之下（z-index 0，见 styles.css 壁纸分区）。
 *
 * - 内置壁纸：一个铺满视口的 <canvas>，用 wallpaperArt 的同一个 draw 函数
 *   绘制；窗口 resize 与明暗切换时按新尺寸重绘（固定种子，构图不变）。
 * - 自定义壁纸：IndexedDB 里的 blob 转 objectURL，cover 平铺。
 * - 「无」：不渲染任何层，data-wallpaper 属性随之移除，界面各层回到实色，
 *   与没有壁纸功能时完全一致。
 *
 * 可见度与模糊直接落在层样式上；模糊时放大 6% 补偿模糊造成的透明露边。
 */
export function WallpaperLayer({ db }: { db: TadaDb }) {
  const prefs = useWallpaper();
  const dark = useResolvedDark();
  const customUrl = useCustomWallpaperUrl(db);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const art = getWallpaperArt(prefs.id);

  // 壁纸开关写进 <html>：CSS 据此把侧栏 / 顶栏等实色面换成半透明磨砂
  useEffect(() => {
    applyWallpaperDocument(undefined, prefs);
    return () => {
      document.documentElement.removeAttribute('data-wallpaper');
    };
  }, [prefs]);

  useEffect(() => {
    if (!art) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      // 2 倍封顶：再高只是浪费显存，视觉分辨不出来
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      art.draw(ctx, width, height, dark);
    };

    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [art, dark]);

  if (!isRenderableWallpaper(prefs.id)) return null;
  if (prefs.id === WALLPAPER_CUSTOM && !customUrl) return null;

  const style: CSSProperties = {
    opacity: prefs.visibility / 100,
    ...(prefs.blur > 0
      ? { filter: `blur(${prefs.blur}px)`, transform: 'scale(1.06)' }
      : null),
  };

  return (
    <div className="wallpaper-layer" style={style} aria-hidden="true">
      {art ? (
        <canvas ref={canvasRef} className="wallpaper-canvas" />
      ) : (
        <div className="wallpaper-image" style={{ backgroundImage: `url(${customUrl})` }} />
      )}
    </div>
  );
}
