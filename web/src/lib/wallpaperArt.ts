/**
 * 内置壁纸：全部由 canvas 2D 程序化绘制，不携带任何图片资源。
 *
 * 每个壁纸是一个纯绘制函数 `draw(ctx, width, height, dark)`：
 * - 坐标一律相对 width/height 换算，同一张壁纸在背景层（全窗口）和设置页
 *   缩略图（小画布）上共用同一份代码；
 * - 随机数来自固定种子的 mulberry32，同尺寸重绘结果逐像素一致——窗口
 *   resize / 明暗切换重绘不会「换一张图」；日间与夜间各给一套配色；
 * - 只用最基础的 2D 能力（渐变、路径、globalCompositeOperation），不依赖
 *   ctx.filter（Safari 支持不一致）。
 *
 * 背景层怎么挂、偏好怎么存，见 lib/wallpaper.ts 与 ui/WallpaperLayer.tsx。
 */

import type { MessageKey } from './i18n';

export interface WallpaperArt {
  id: string;
  labelKey: MessageKey;
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean): void;
}

/** 判断 id 是否是注册表里的内置壁纸（'none' / 'custom' / 未知 id 都不是）。 */
export function isBuiltinWallpaper(id: string): boolean {
  return BUILTIN_WALLPAPERS.some((art) => art.id === id);
}

/* ------------------------------------------------------------------ *
 * 共享工具
 * ------------------------------------------------------------------ */

/** mulberry32：固定种子的伪随机数发生器，保证重绘稳定 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 竖向渐变打底 */
function fillVertical(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stops: Array<[number, string]>,
): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  for (const [position, color] of stops) gradient.addColorStop(position, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

/** 大半径柔光斑（太阳 / 月亮 / 光晕）。用径向渐变而不是 filter:blur，跨浏览器一致 */
function softGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rgb: string,
  alpha: number,
): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

interface Ridge {
  /** 山脊轮廓线（不闭合），描顶部高光用 */
  line: Path2D;
  /** 轮廓线延伸到画布底的闭合形，填充剪影用 */
  closed: Path2D;
}

/**
 * 横贯画布的一条山脊 / 沙丘轮廓。smooth=true 时相邻高度用二次贝塞尔
 * 过渡（沙丘、云层那种圆润），false 时直线相连（山脉的硬棱角）。
 */
function buildRidge(
  width: number,
  height: number,
  baseY: number,
  amplitude: number,
  peaks: number,
  rand: () => number,
  smooth: boolean,
): Ridge {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= peaks; i += 1) {
    xs.push((width * i) / peaks);
    ys.push(baseY + (rand() * 2 - 1) * amplitude);
  }

  const line = new Path2D();
  line.moveTo(-2, ys[0]!);
  if (smooth) {
    for (let i = 1; i <= peaks; i += 1) {
      const midX = (xs[i - 1]! + xs[i]!) / 2;
      const midY = (ys[i - 1]! + ys[i]!) / 2;
      line.quadraticCurveTo(xs[i - 1]!, ys[i - 1]!, midX, midY);
    }
    line.lineTo(width + 2, ys[peaks]!);
  } else {
    for (let i = 1; i <= peaks; i += 1) line.lineTo(xs[i]!, ys[i]!);
  }

  const closed = new Path2D(line);
  closed.lineTo(width + 2, height + 2);
  closed.lineTo(-2, height + 2);
  closed.closePath();
  return { line, closed };
}

interface RidgeLayer {
  /** 山脊基准线（相对高度 0-1） */
  baseY: number;
  /** 起伏幅度（相对画布高度） */
  amplitude: number;
  /** 剪影填充的竖向渐变 */
  stops: Array<[number, string]>;
  /** 顶部迎光面高光（可省） */
  crest?: { rgb: string; alpha: number };
}

/** 画一层山脊剪影 + 可选的顶部高光 */
function drawRidgeLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layer: RidgeLayer,
  peaks: number,
  rand: () => number,
  smooth: boolean,
): void {
  const ridge = buildRidge(
    width,
    height,
    layer.baseY * height,
    layer.amplitude * height,
    peaks,
    rand,
    smooth,
  );
  const gradient = ctx.createLinearGradient(0, layer.baseY * height, 0, height);
  for (const [position, color] of layer.stops) gradient.addColorStop(position, color);
  ctx.fillStyle = gradient;
  ctx.fill(ridge.closed);
  if (layer.crest) {
    ctx.save();
    ctx.strokeStyle = `rgba(${layer.crest.rgb}, ${layer.crest.alpha})`;
    ctx.lineWidth = Math.max(1.2, height * 0.003);
    ctx.stroke(ridge.line);
    ctx.restore();
  }
}

/** 撒一层星点 / 尘埃 */
function drawStars(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  count: number,
  rand: () => number,
  maxYRatio = 1,
): void {
  for (let i = 0; i < count; i += 1) {
    const x = rand() * width;
    const y = rand() * height * maxYRatio;
    const bright = rand() < 0.08;
    ctx.fillStyle = `rgba(216, 226, 250, ${bright ? 0.55 + rand() * 0.35 : 0.12 + rand() * 0.4})`;
    ctx.beginPath();
    ctx.arc(x, y, bright ? 1.3 : 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * 颗粒噪点：把随机灰点画进 128px 贴图后平铺。贴图模块级缓存且用独立
 * 固定种子——颗粒只提供质感，与壁纸自身构图无关，重绘不会闪。
 */
let grainTile: HTMLCanvasElement | null = null;
function drawGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number,
): void {
  if (typeof document === 'undefined') return;
  if (!grainTile) {
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const tileCtx = tile.getContext('2d');
    if (!tileCtx) return;
    const rand = mulberry32(0x0d88ea);
    for (let i = 0; i < 420; i += 1) {
      const bright = rand() < 0.5;
      tileCtx.fillStyle = bright ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
      tileCtx.fillRect(rand() * 128, rand() * 128, 1, 1);
    }
    grainTile = tile;
  }
  const pattern = ctx.createPattern(grainTile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** 云海 / 晶石共用的柔边色块 */
function softBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rgb: string,
  alpha: number,
): void {
  softGlow(ctx, x, y, radius, rgb, alpha);
}

/* ------------------------------------------------------------------ *
 * 六张内置壁纸
 * ------------------------------------------------------------------ */

/** 沙丘晨光：暖色天空 + 三层圆润沙丘，迎光面提亮 */
function drawDune(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean): void {
  const rand = mulberry32(11);
  const layers: RidgeLayer[] = dark
    ? [
        {
          baseY: 0.52,
          amplitude: 0.055,
          stops: [
            [0, '#4a3b58'],
            [1, '#3a2e48'],
          ],
          crest: { rgb: '255, 204, 184', alpha: 0.2 },
        },
        {
          baseY: 0.68,
          amplitude: 0.075,
          stops: [
            [0, '#382a4b'],
            [1, '#2a1f3a'],
          ],
          crest: { rgb: '255, 196, 176', alpha: 0.13 },
        },
        {
          baseY: 0.84,
          amplitude: 0.1,
          stops: [
            [0, '#1f182d'],
            [1, '#110c19'],
          ],
          crest: { rgb: '255, 184, 166', alpha: 0.07 },
        },
      ]
    : [
        {
          baseY: 0.52,
          amplitude: 0.055,
          stops: [
            [0, '#efcd94'],
            [1, '#dfb071'],
          ],
          crest: { rgb: '255, 243, 216', alpha: 0.6 },
        },
        {
          baseY: 0.68,
          amplitude: 0.075,
          stops: [
            [0, '#d9a468'],
            [1, '#c28c50'],
          ],
          crest: { rgb: '255, 238, 206', alpha: 0.42 },
        },
        {
          baseY: 0.84,
          amplitude: 0.1,
          stops: [
            [0, '#b8874e'],
            [1, '#95653a'],
          ],
          crest: { rgb: '255, 228, 192', alpha: 0.28 },
        },
      ];

  if (dark) {
    fillVertical(ctx, width, height, [
      [0, '#1d1b33'],
      [0.45, '#2f2a4a'],
      [0.75, '#5a3d55'],
      [1, '#8a5a58'],
    ]);
    // 月亮：小而清晰的光盘 + 大范围月晕，不要一团模糊色块
    softGlow(ctx, width * 0.3, height * 0.26, Math.min(width, height) * 0.2, '222, 228, 252', 0.32);
    ctx.fillStyle = 'rgba(228, 233, 252, 0.92)';
    ctx.beginPath();
    ctx.arc(width * 0.3, height * 0.26, Math.min(width, height) * 0.035, 0, Math.PI * 2);
    ctx.fill();
    drawStars(ctx, width, height, 60, rand, 0.42);
  } else {
    fillVertical(ctx, width, height, [
      [0, '#fdf1da'],
      [0.45, '#fcdcae'],
      [0.78, '#f6bd8a'],
      [1, '#eda975'],
    ]);
    softGlow(ctx, width * 0.66, height * 0.33, Math.min(width, height) * 0.3, '255, 245, 218', 0.8);
  }
  for (const layer of layers) drawRidgeLayer(ctx, width, height, layer, 7, rand, true);
  drawGrain(ctx, width, height, dark ? 0.05 : 0.04);
}

/** 靛蓝山脊：五层锯齿山脉由远及近渐深，层间压一条薄雾 */
function drawRidge(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean): void {
  const rand = mulberry32(23);
  const layers: RidgeLayer[] = dark
    ? [
        { baseY: 0.42, amplitude: 0.08, stops: [[0, '#313c60'], [1, '#2a3453']] },
        { baseY: 0.53, amplitude: 0.1, stops: [[0, '#26304c'], [1, '#1f2740']] },
        { baseY: 0.65, amplitude: 0.11, stops: [[0, '#1d253b'], [1, '#171e31']] },
        { baseY: 0.78, amplitude: 0.12, stops: [[0, '#141a2b'], [1, '#0e1220']] },
        { baseY: 0.9, amplitude: 0.1, stops: [[0, '#0b0e18'], [1, '#060810']] },
      ]
    : [
        {
          baseY: 0.42,
          amplitude: 0.08,
          stops: [
            [0, '#c6d2e4'],
            [1, '#b7c5da'],
          ],
        },
        {
          baseY: 0.53,
          amplitude: 0.1,
          stops: [
            [0, '#a6b6cd'],
            [1, '#96a8c2'],
          ],
        },
        {
          baseY: 0.65,
          amplitude: 0.11,
          stops: [
            [0, '#8297b6'],
            [1, '#7288a8'],
          ],
        },
        {
          baseY: 0.78,
          amplitude: 0.12,
          stops: [
            [0, '#586c90'],
            [1, '#4a5c7e'],
          ],
        },
        {
          baseY: 0.9,
          amplitude: 0.1,
          stops: [
            [0, '#35476e'],
            [1, '#273756'],
          ],
        },
      ];

  if (dark) {
    fillVertical(ctx, width, height, [
      [0, '#131928'],
      [0.55, '#1b2338'],
      [1, '#253052'],
    ]);
    drawStars(ctx, width, height, 70, rand, 0.5);
  } else {
    fillVertical(ctx, width, height, [
      [0, '#e9eef7'],
      [0.55, '#dde6f2'],
      [1, '#cbd8e9'],
    ]);
  }
  for (let i = 0; i < layers.length; i += 1) {
    drawRidgeLayer(ctx, width, height, layers[i]!, 5 + i, rand, false);
    // 层与层之间压一条薄雾，把远景推开
    if (!dark && i < layers.length - 1) {
      const mistY = layers[i]!.baseY * height;
      const mist = ctx.createLinearGradient(0, mistY - height * 0.05, 0, mistY + height * 0.03);
      mist.addColorStop(0, 'rgba(233, 238, 247, 0)');
      mist.addColorStop(1, 'rgba(233, 238, 247, 0.4)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, mistY - height * 0.05, width, height * 0.08);
    }
  }
  drawGrain(ctx, width, height, dark ? 0.04 : 0.025);
}

/** 沧海流云：大半径柔斑叠出云浪，上疏下密 */
function drawCloud(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean): void {
  const rand = mulberry32(37);
  const minDim = Math.min(width, height);
  if (dark) {
    fillVertical(ctx, width, height, [
      [0, '#1d2739'],
      [0.5, '#2a3856'],
      [1, '#3c4f76'],
    ]);
    softGlow(ctx, width * 0.8, height * 0.16, minDim * 0.22, '214, 224, 248', 0.3);
  } else {
    fillVertical(ctx, width, height, [
      [0, '#6f9dd2'],
      [0.45, '#93b9e2'],
      [1, '#d3e3f4'],
    ]);
    softGlow(ctx, width * 0.24, height * 0.2, minDim * 0.26, '255, 248, 224', 0.7);
  }

  // 三条云带：越靠下越密、越大；每朵云先压暗影再提亮面，显出体积
  const bands = dark
    ? [
        { y: 0.34, spread: 0.12, count: 9, shadow: '18, 25, 44', light: '150, 172, 210', lightAlpha: 0.22 },
        { y: 0.56, spread: 0.16, count: 12, shadow: '15, 21, 38', light: '158, 180, 216', lightAlpha: 0.26 },
        { y: 0.78, spread: 0.18, count: 14, shadow: '12, 17, 32', light: '170, 190, 224', lightAlpha: 0.3 },
      ]
    : [
        { y: 0.34, spread: 0.12, count: 7, shadow: '88, 124, 172', light: '255, 255, 255', lightAlpha: 0.42 },
        { y: 0.56, spread: 0.16, count: 10, shadow: '76, 110, 160', light: '255, 255, 255', lightAlpha: 0.5 },
        { y: 0.78, spread: 0.18, count: 12, shadow: '64, 96, 148', light: '255, 255, 255', lightAlpha: 0.55 },
      ];
  for (const band of bands) {
    for (let i = 0; i < band.count; i += 1) {
      const x = rand() * width * 1.1 - width * 0.05;
      const y = height * band.y + (rand() - 0.5) * height * band.spread * 2;
      const radius = minDim * (0.14 + rand() * 0.22);
      softBlob(ctx, x, y + radius * 0.26, radius * 0.95, band.shadow, 0.34);
      softBlob(ctx, x - radius * 0.15, y - radius * 0.14, radius, band.light, band.lightAlpha);
    }
  }
  drawGrain(ctx, width, height, dark ? 0.05 : 0.03);
}

/** 极光夜幕：夜空 + 三条极光带（夜间叠加发光，日间变体是晨雾彩带） */
function drawAuroraBand(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  yBase: number,
  amplitude: number,
  freq: number,
  phase: number,
  length: number,
  rgb: string,
  alpha: number,
  rand: () => number,
): void {
  // 每段是一个纵向压扁的椭圆径向渐变：横竖都是软边，重叠后连成
  // 连续光幕。硬边矩形条会梳齿一样生硬，不用。
  const step = Math.max(8, width / 70);
  for (let x = -step; x <= width + step; x += step) {
    const jitterX = x + (rand() - 0.5) * step * 0.8;
    const y =
      yBase +
      Math.sin(jitterX * freq + phase) * amplitude +
      Math.sin(jitterX * freq * 2.7 + phase * 1.6) * amplitude * 0.35;
    const len = length * (0.7 + rand() * 0.7);
    // 逐段随机强弱，避免整条带均匀得像一根发光矩形
    const intensity = alpha * (0.55 + rand() * 0.8);
    ctx.save();
    ctx.translate(jitterX, y + len / 2);
    ctx.scale(0.3, 1);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, len * 0.62);
    gradient.addColorStop(0, `rgba(${rgb}, ${intensity.toFixed(3)})`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(-len * 0.62, -len * 0.62, len * 1.24, len * 1.24);
    ctx.restore();
  }
}

function drawAurora(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean): void {
  const rand = mulberry32(53);
  const ribbons = [
    { y: 0.18, amp: 0.055, freq: 0.004, phase: 1.2, rgb: '96, 240, 178', dark: 0.13, light: 0.1 },
    { y: 0.3, amp: 0.07, freq: 0.003, phase: 2.6, rgb: '88, 214, 235', dark: 0.1, light: 0.08 },
    { y: 0.12, amp: 0.04, freq: 0.005, phase: 4.1, rgb: '152, 240, 205', dark: 0.08, light: 0.06 },
  ];
  if (dark) {
    fillVertical(ctx, width, height, [
      [0, '#0a0f1e'],
      [0.6, '#101728'],
      [1, '#0b1120'],
    ]);
    drawStars(ctx, width, height, 130, rand, 0.75);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ribbon of ribbons) {
      drawAuroraBand(
        ctx,
        width,
        height,
        ribbon.y * height,
        ribbon.amp * height,
        ribbon.freq,
        ribbon.phase,
        height * 0.28,
        ribbon.rgb,
        ribbon.dark,
        rand,
      );
    }
    ctx.restore();
    drawRidgeLayer(
      ctx,
      width,
      height,
      { baseY: 0.88, amplitude: 0.05, stops: [[0, '#060a12'], [1, '#030508']] },
      6,
      rand,
      true,
    );
  } else {
    // 日间变体：淡彩飘带落在晨雾色上，同一套几何、另一套配色
    fillVertical(ctx, width, height, [
      [0, '#ddeee6'],
      [0.6, '#edf2e8'],
      [1, '#f8f2e3'],
    ]);
    for (const ribbon of ribbons) {
      drawAuroraBand(
        ctx,
        width,
        height,
        ribbon.y * height,
        ribbon.amp * height,
        ribbon.freq,
        ribbon.phase,
        height * 0.26,
        ribbon.rgb,
        ribbon.light,
        rand,
      );
    }
    drawRidgeLayer(
      ctx,
      width,
      height,
      {
        baseY: 0.88,
        amplitude: 0.05,
        stops: [
          [0, '#cfe0cf'],
          [1, '#bccfbc'],
        ],
      },
      6,
      rand,
      true,
    );
  }
}

/** 蔷薇晶石：随机凸多边形晶面层层交叠，玫瑰色系 */
function drawQuartz(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean): void {
  const rand = mulberry32(71);
  const minDim = Math.min(width, height);
  const palette = dark
    ? ['#5a3550', '#6d4260', '#7d4d6e', '#482a40', '#8a5a82']
    : ['#f8d9e0', '#f3c3d1', '#eda9bd', '#f9e8ec', '#e795ad'];
  if (dark) {
    fillVertical(ctx, width, height, [
      [0, '#2b1b27'],
      [1, '#402639'],
    ]);
    softGlow(ctx, width * 0.3, height * 0.24, minDim * 0.3, '216, 170, 200', 0.14);
  } else {
    fillVertical(ctx, width, height, [
      [0, '#f7e4e9'],
      [1, '#efc3d0'],
    ]);
    softGlow(ctx, width * 0.3, height * 0.24, minDim * 0.3, '255, 246, 248', 0.8);
  }

  const shards = 24;
  for (let i = 0; i < shards; i += 1) {
    const cx = rand() * width;
    const cy = rand() * height;
    const size = minDim * (0.1 + rand() * 0.22);
    const sides = 4 + Math.floor(rand() * 3);
    const tilt = rand() * Math.PI * 2;
    const shard = new Path2D();
    for (let v = 0; v < sides; v += 1) {
      const angle = tilt + (v / sides) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const radius = size * (0.6 + rand() * 0.5);
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (v === 0) shard.moveTo(x, y);
      else shard.lineTo(x, y);
    }
    shard.closePath();
    const from = palette[Math.floor(rand() * palette.length)]!;
    let to = palette[Math.floor(rand() * palette.length)]!;
    if (to === from) to = from === palette[0] ? palette[palette.length - 1]! : palette[0]!;
    const gradient = ctx.createLinearGradient(cx - size, cy - size, cx + size, cy + size);
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, to);
    ctx.save();
    ctx.globalAlpha = dark ? 0.32 : 0.42;
    ctx.fillStyle = gradient;
    ctx.fill(shard);
    ctx.globalAlpha = dark ? 0.2 : 0.35;
    ctx.strokeStyle = dark ? 'rgba(226, 190, 214, 0.5)' : 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke(shard);
    ctx.restore();
  }
  drawGrain(ctx, width, height, dark ? 0.06 : 0.035);
}

/** 静谧星轨：围绕天顶一个圆心的同心弧线 + 底部山影 */
function drawOrbit(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean): void {
  const rand = mulberry32(97);
  const minDim = Math.min(width, height);
  const cx = width * 0.76;
  const cy = height * 0.2;
  if (dark) {
    fillVertical(ctx, width, height, [
      [0, '#0b0e1a'],
      [0.55, '#131829'],
      [1, '#1a2136'],
    ]);
    softGlow(ctx, cx, cy, minDim * 0.14, '208, 218, 248', 0.26);
  } else {
    fillVertical(ctx, width, height, [
      [0, '#b9cbe6'],
      [0.55, '#cfdcec'],
      [1, '#e7edf6'],
    ]);
    softGlow(ctx, cx, cy, minDim * 0.12, '255, 255, 255', 0.7);
  }

  // 星轨：同一圆心、随机半径与弧长；日间用比天空深的灰蓝才看得见
  const trails = dark ? 85 : 60;
  for (let i = 0; i < trails; i += 1) {
    const radius = minDim * (0.12 + rand() * 1.05);
    const start = rand() * Math.PI * 2;
    const sweep = 0.25 + rand() * 0.9;
    const alpha = dark ? 0.08 + rand() * 0.24 : 0.1 + rand() * 0.24;
    ctx.strokeStyle = dark
      ? `rgba(205, 215, 238, ${alpha})`
      : `rgba(112, 132, 172, ${alpha})`;
    ctx.lineWidth = 0.7 + rand() * 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start, start + sweep);
    ctx.stroke();
  }
  if (dark) drawStars(ctx, width, height, 60, rand, 0.9);
  drawRidgeLayer(
    ctx,
    width,
    height,
    dark
      ? { baseY: 0.89, amplitude: 0.045, stops: [[0, '#080b14'], [1, '#04060c']] }
      : {
          baseY: 0.89,
          amplitude: 0.045,
          stops: [
            [0, '#b3c1da'],
            [1, '#9fb0cd'],
          ],
        },
    6,
    rand,
    true,
  );
  drawGrain(ctx, width, height, dark ? 0.04 : 0.02);
}

/** 内置壁纸注册表：设置页网格与背景层都从这里取 */
export const BUILTIN_WALLPAPERS: readonly WallpaperArt[] = [
  { id: 'dune', labelKey: 'wallpaper.art.dune', draw: drawDune },
  { id: 'ridge', labelKey: 'wallpaper.art.ridge', draw: drawRidge },
  { id: 'cloud', labelKey: 'wallpaper.art.cloud', draw: drawCloud },
  { id: 'aurora', labelKey: 'wallpaper.art.aurora', draw: drawAurora },
  { id: 'quartz', labelKey: 'wallpaper.art.quartz', draw: drawQuartz },
  { id: 'orbit', labelKey: 'wallpaper.art.orbit', draw: drawOrbit },
];

export function getWallpaperArt(id: string): WallpaperArt | undefined {
  return BUILTIN_WALLPAPERS.find((art) => art.id === id);
}
