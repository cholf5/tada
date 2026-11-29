import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { clearCustomWallpaper, saveCustomWallpaper } from '../db/wallpaperStore';
import type { TadaDb } from '../db/schema';
import { useCustomWallpaperUrl, useResolvedDark, useWallpaper } from '../hooks/useWallpaper';
import { useI18n } from '../hooks/useI18n';
import {
  DEFAULT_WALLPAPER_PREFS,
  WALLPAPER_CUSTOM,
  WALLPAPER_NONE,
  setWallpaperPrefs,
} from '../lib/wallpaper';
import { BUILTIN_WALLPAPERS, type WallpaperArt } from '../lib/wallpaperArt';
import { processWallpaperFile } from '../lib/wallpaperImage';
import { Icon } from './icons';

/** 内置壁纸缩略图：与背景层共用同一个 draw 函数，画在小画布上 */
function WallpaperThumb({ art, dark }: { art: WallpaperArt; dark: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth || 168;
    const height = Math.round(width * 0.62);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    art.draw(ctx, width, height, dark);
  }, [art, dark]);

  return <canvas ref={canvasRef} className="wallpaper-tile-art" aria-hidden="true" />;
}

/**
 * 外观页签的壁纸卡片：内置壁纸网格（含「无」与自定义上传）+ 可见度 /
 * 模糊两个滑杆。所有选择即时生效并只写本机（lib/wallpaper.ts）。
 */
export function WallpaperCard({ db }: { db: TadaDb }) {
  const { t } = useI18n();
  const prefs = useWallpaper();
  const dark = useResolvedDark();
  const customUrl = useCustomWallpaperUrl(db);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isDefaultState =
    prefs.id === DEFAULT_WALLPAPER_PREFS.id &&
    prefs.visibility === DEFAULT_WALLPAPER_PREFS.visibility &&
    prefs.blur === DEFAULT_WALLPAPER_PREFS.blur;

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // 允许重选同一文件
    if (!file) return;
    setError(null);
    try {
      const processed = await processWallpaperFile(file);
      await saveCustomWallpaper(db, processed);
      setWallpaperPrefs({ id: WALLPAPER_CUSTOM });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : String(uploadError));
    }
  };

  const handleRemoveCustom = async () => {
    setError(null);
    try {
      await clearCustomWallpaper(db);
      // 正在用自定义壁纸时删掉本体，选择回落到「无」
      if (prefs.id === WALLPAPER_CUSTOM) setWallpaperPrefs({ id: WALLPAPER_NONE });
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : String(removeError));
    }
  };

  const openFilePicker = () => fileInputRef.current?.click();

  const handleCustomTileClick = () => {
    // 已有自定义壁纸且正选中 → 再点一次是换图；其余情况都是打开选择器
    if (prefs.id === WALLPAPER_CUSTOM && customUrl) {
      openFilePicker();
    } else if (customUrl) {
      setWallpaperPrefs({ id: WALLPAPER_CUSTOM });
    } else {
      openFilePicker();
    }
  };

  return (
    <div className="settings-card">
      <div className="setting-row">
        <div>
          <div className="setting-label">{t('settings.wallpaper')}</div>
          <div className="setting-hint">{t('settings.wallpaperHint')}</div>
        </div>
        {!isDefaultState ? (
          <div className="setting-control">
            <button type="button" className="btn" onClick={() => setWallpaperPrefs(DEFAULT_WALLPAPER_PREFS)}>
              {t('wallpaper.reset')}
            </button>
          </div>
        ) : null}
      </div>

      <div className="setting-row is-stacked">
        <div className="wallpaper-grid" role="group" aria-label={t('settings.wallpaper')}>
          <button
            type="button"
            className={`wallpaper-tile${prefs.id === WALLPAPER_NONE ? ' is-active' : ''}`}
            aria-pressed={prefs.id === WALLPAPER_NONE}
            onClick={() => setWallpaperPrefs({ id: WALLPAPER_NONE })}
          >
            <span className="wallpaper-tile-art wallpaper-tile-none" aria-hidden="true" />
            <span className="wallpaper-tile-name">{t('wallpaper.none')}</span>
          </button>

          {BUILTIN_WALLPAPERS.map((art) => (
            <button
              key={art.id}
              type="button"
              className={`wallpaper-tile${prefs.id === art.id ? ' is-active' : ''}`}
              aria-pressed={prefs.id === art.id}
              onClick={() => setWallpaperPrefs({ id: art.id })}
            >
              <WallpaperThumb art={art} dark={dark} />
              <span className="wallpaper-tile-name">{t(art.labelKey)}</span>
            </button>
          ))}

          <button
            type="button"
            className={`wallpaper-tile${prefs.id === WALLPAPER_CUSTOM ? ' is-active' : ''}`}
            aria-pressed={prefs.id === WALLPAPER_CUSTOM}
            onClick={handleCustomTileClick}
          >
            {customUrl ? (
              <img className="wallpaper-tile-art" src={customUrl} alt="" />
            ) : (
              <span className="wallpaper-tile-art wallpaper-tile-upload" aria-hidden="true">
                <Icon name="imagePlus" size={22} />
              </span>
            )}
            <span className="wallpaper-tile-name">{t('wallpaper.custom')}</span>
          </button>
        </div>

        {customUrl ? (
          <button type="button" className="wallpaper-remove" onClick={() => void handleRemoveCustom()}>
            {t('wallpaper.customRemove')}
          </button>
        ) : null}

        {/* 隐藏的文件选择框：瓷砖与重选入口都指到这里 */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="wallpaper-file"
          aria-label={t('wallpaper.custom')}
          onChange={(event) => void handleUpload(event)}
        />

        {error ? <div className="wallpaper-error">{error}</div> : null}
      </div>

      <div className="setting-row">
        <div>
          <div className="setting-label">{t('wallpaper.visibility')}</div>
          <div className="setting-hint">{t('wallpaper.visibilityHint')}</div>
        </div>
        <div className="setting-control wallpaper-slider">
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={prefs.visibility}
            aria-label={t('wallpaper.visibility')}
            onChange={(event) => setWallpaperPrefs({ visibility: Number(event.target.value) })}
          />
          <span className="wallpaper-slider-value">{prefs.visibility}%</span>
        </div>
      </div>

      <div className="setting-row">
        <div>
          <div className="setting-label">{t('wallpaper.blur')}</div>
          <div className="setting-hint">{t('wallpaper.blurHint')}</div>
        </div>
        <div className="setting-control wallpaper-slider">
          <input
            type="range"
            min={0}
            max={20}
            step={1}
            value={prefs.blur}
            aria-label={t('wallpaper.blur')}
            onChange={(event) => setWallpaperPrefs({ blur: Number(event.target.value) })}
          />
          <span className="wallpaper-slider-value">{prefs.blur}</span>
        </div>
      </div>
    </div>
  );
}
