import type { HotpotRecord } from '../domain/types';
import type { YearStats } from '../domain/stats';
import { formatYuan } from '../domain/money';

/**
 * 年度火锅年报分享图（纯 Canvas 2D 绘制，不依赖任何外部图片 / CDN）。
 * 输出固定 750 × 1400 的 PNG DataURL，可直接用于 <img> 预览或下载分享。
 */

const W = 750;
const H = 1400;

const FONT_STACK = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Helvetica Neue", Arial, sans-serif';

const C = {
  bgTop: '#FAF6F0',
  bgBottom: '#F6E6D8',
  brand: '#E23E22',
  ink: '#261A14',
  ink2: '#6E5E54',
  ink3: '#9B8B80',
  card: 'rgba(255, 253, 250, 0.96)',
  hairline: 'rgba(110, 78, 55, 0.12)',
  gold: '#F2B84B',
};

const FALLBACK_BROTH_COLORS = ['#E23E22', '#F0801A', '#F2B84B'];

function setFont(ctx: CanvasRenderingContext2D, size: number, weight: number | string = 600): void {
  ctx.font = weight + ' ' + size + 'px ' + FONT_STACK;
  ctx.textBaseline = 'alphabetic';
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo <= 0 ? '…' : text.slice(0, lo) + '…';
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, size: number, weight: number | string, maxWidth: number): string {
  setFont(ctx, size, weight);
  return ellipsize(ctx, text, maxWidth);
}

interface DrawTextOptions {
  size: number;
  weight?: number | string;
  color?: string;
  align?: CanvasTextAlign;
  maxWidth?: number;
  minSize?: number;
}

/** 绘制单行文字：先尝试逐级缩小字号，仍放不下则截断加省略号，保证不溢出。 */
function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, opts: DrawTextOptions): void {
  const { size, weight = 600, color = C.ink, align = 'left', maxWidth, minSize } = opts;
  let s = size;
  setFont(ctx, s, weight);
  if (maxWidth && ctx.measureText(text).width > maxWidth) {
    const min = Math.max(11, minSize === undefined ? Math.round(size * 0.66) : minSize);
    while (s > min && ctx.measureText(text).width > maxWidth) {
      s -= 1;
      setFont(ctx, s, weight);
    }
    if (ctx.measureText(text).width > maxWidth) text = ellipsize(ctx, text, maxWidth);
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

function drawSpacedText(ctx: CanvasRenderingContext2D, text: string, centerX: number, y: number, size: number, weight: number | string, color: string, spacing: number): void {
  setFont(ctx, size, weight);
  const chars = Array.from(text);
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let cursor = centerX - total / 2;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cursor, y);
    cursor += widths[i] + spacing;
  });
}

function drawRotatedEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rotation: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.save();
  ctx.shadowColor = 'rgba(92, 52, 24, 0.10)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.shadowOffsetX = 0;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = 'rgba(226, 62, 34, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawSectionTitle(ctx: CanvasRenderingContext2D, title: string, note: string, baselineY: number): void {
  fillRoundRect(ctx, 48, baselineY - 22, 7, 24, 3.5, C.brand);
  drawText(ctx, title, 66, baselineY, { size: 26, weight: 800, color: C.ink });
  drawText(ctx, note, 702, baselineY, { size: 14, weight: 500, color: C.ink3, align: 'right' });
}

function drawSteamAndPot(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  // 蒸汽曲线
  ctx.save();
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
  const steams: { x: number; sway: number; bottomY: number; height: number }[] = [
    { x: cx - 52, sway: 18, bottomY: cy - 24, height: 44 },
    { x: cx, sway: 24, bottomY: cy - 30, height: 52 },
    { x: cx + 52, sway: 18, bottomY: cy - 24, height: 44 },
  ];
  for (const s of steams) {
    ctx.beginPath();
    ctx.moveTo(s.x, s.bottomY);
    ctx.bezierCurveTo(s.x - s.sway, s.bottomY - s.height * 0.3, s.x + s.sway, s.bottomY - s.height * 0.62, s.x, s.bottomY - s.height);
    ctx.stroke();
  }
  ctx.restore();

  // 炉座
  fillRoundRect(ctx, cx - 34, cy + 46, 68, 9, 4.5, '#C7AE89');
  // 锅耳
  fillRoundRect(ctx, cx - 132, cy - 6, 36, 12, 6, '#E7D6BC');
  fillRoundRect(ctx, cx + 96, cy - 6, 36, 12, 6, '#E7D6BC');
  // 锅身
  const bodyGrad = ctx.createLinearGradient(cx - 100, cy, cx + 100, cy + 52);
  bodyGrad.addColorStop(0, '#FFF8EC');
  bodyGrad.addColorStop(0.5, '#EFE0C6');
  bodyGrad.addColorStop(1, '#CBB18D');
  ctx.beginPath();
  ctx.moveTo(cx - 104, cy + 2);
  ctx.quadraticCurveTo(cx - 100, cy + 46, cx - 62, cy + 50);
  ctx.lineTo(cx + 62, cy + 50);
  ctx.quadraticCurveTo(cx + 100, cy + 46, cx + 104, cy + 2);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  // 锅沿
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 108, 25, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E3D0B2';
  ctx.fill();
  // 红汤
  const soupGrad = ctx.createLinearGradient(cx - 90, cy - 18, cx + 90, cy + 24);
  soupGrad.addColorStop(0, '#FF8A4C');
  soupGrad.addColorStop(1, '#D32614');
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, 98, 20, 0, 0, Math.PI * 2);
  ctx.fillStyle = soupGrad;
  ctx.fill();
  // 汤面高光
  ctx.strokeStyle = 'rgba(255, 214, 160, 0.55)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(cx - 30, cy, 36, 8, -0.12, Math.PI * 0.15, Math.PI * 0.95);
  ctx.stroke();
  // 辣椒、葱花、蒜瓣点缀
  drawRotatedEllipse(ctx, cx - 44, cy + 4, 11, 4, 0.3, '#7A120B');
  drawRotatedEllipse(ctx, cx + 36, cy - 2, 10, 3.6, -0.25, '#8A1B10');
  drawRotatedEllipse(ctx, cx + 8, cy + 12, 8, 3, 0.1, '#FFD08A');
  drawCircle(ctx, cx - 4, cy - 8, 4, '#6CB352');
  drawCircle(ctx, cx + 58, cy + 6, 4.5, '#63A24B');
  drawCircle(ctx, cx - 68, cy - 4, 3.5, '#7DB85B');
  drawCircle(ctx, cx - 22, cy + 10, 3.5, '#FBEAD0');
  drawCircle(ctx, cx + 24, cy + 4, 3, '#FBEAD0');
}

function drawHeader(ctx: CanvasRenderingContext2D, year: number): void {
  const bannerBottom = 300;
  ctx.save();
  roundRectPath(ctx, 0, -60, W, bannerBottom + 60, 46);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, W, bannerBottom);
  g.addColorStop(0, '#EA4A2A');
  g.addColorStop(0.55, '#E23E22');
  g.addColorStop(1, '#C22C16');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, bannerBottom);
  // 装饰圆环
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 2;
  [110, 165, 220].forEach(r => {
    ctx.beginPath();
    ctx.arc(652, 58, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(66, 262, 90, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  // 星点
  const dots: [number, number, number][] = [[98, 62, 4], [126, 96, 2.5], [612, 246, 3.5], [664, 214, 2.5], [590, 268, 2], [140, 150, 2.5]];
  dots.forEach(([x, y, r]) => drawCircle(ctx, x, y, r, 'rgba(255, 255, 255, 0.28)'));

  drawText(ctx, '锅记 · 年度火锅报告', W / 2, 96, { size: 46, weight: 800, color: '#FFFFFF', align: 'center', maxWidth: 620, minSize: 34 });
  drawSpacedText(ctx, year + '  HOTPOT  ANNUAL  REPORT', W / 2, 138, 16, 600, 'rgba(255, 255, 255, 0.82)', 2);

  // 火锅插画（蒸汽 + 锅身）
  drawSteamAndPot(ctx, W / 2, 230);
  ctx.restore();
}

function drawCoreCard(ctx: CanvasRenderingContext2D, stats: YearStats): void {
  const x = 48;
  const y = 334;
  const w = 654;
  const h = 278;
  drawCard(ctx, x, y, w, h, 32);

  const cx = W / 2;
  const countText = String(stats.totalCount);
  const labelText = '吃了';
  const suffixText = '顿火锅';
  const gap = 14;
  let numSize = 96;

  const measureRow = () => {
    setFont(ctx, 30, 700);
    const w1 = ctx.measureText(labelText).width;
    setFont(ctx, numSize, 800);
    const w2 = ctx.measureText(countText).width;
    setFont(ctx, 34, 800);
    const w3 = ctx.measureText(suffixText).width;
    return { w1, w2, w3, total: w1 + gap + w2 + gap + w3 };
  };
  let m = measureRow();
  while (m.total > 566 && numSize > 44) {
    numSize -= 4;
    m = measureRow();
  }
  const startX = cx - m.total / 2;
  const baseY = 444;
  drawText(ctx, labelText, startX, baseY - 2, { size: 30, weight: 700, color: C.ink2 });
  drawText(ctx, countText, startX + m.w1 + gap, baseY + 6, { size: numSize, weight: 800, color: C.brand });
  drawText(ctx, suffixText, startX + m.w1 + gap + m.w2 + gap, baseY, { size: 34, weight: 800, color: C.ink });

  // 分隔线
  ctx.strokeStyle = C.hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 44, 492);
  ctx.lineTo(x + w - 44, 492);
  ctx.stroke();

  const cols: [string, string][] = [
    ['累计花费', formatYuan(stats.totalCents)],
    ['顿均消费', formatYuan(stats.avgPerMealCents)],
    ['人均消费', formatYuan(stats.avgPerPersonCents)],
  ];
  const centers = [x + 126, x + 327, x + 528];
  cols.forEach(([label, value], i) => {
    if (i > 0) {
      ctx.strokeStyle = 'rgba(110, 78, 55, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(centers[i] - 102, 516);
      ctx.lineTo(centers[i] - 102, 588);
      ctx.stroke();
    }
    drawText(ctx, label, centers[i], 530, { size: 17, weight: 600, color: C.ink3, align: 'center' });
    drawText(ctx, value, centers[i], 578, { size: 30, weight: 800, color: C.ink, align: 'center', maxWidth: 174, minSize: 19 });
  });
}

function drawFlavorSection(ctx: CanvasRenderingContext2D, stats: YearStats): void {
  drawSectionTitle(ctx, '年度口味偏好', '按出现顿次统计', 660);

  // ---- 左卡：最爱锅底 TOP3（含锅底圆环） ----
  const lx = 48;
  const ly = 680;
  const lw = 316;
  const lh = 278;
  drawCard(ctx, lx, ly, lw, lh, 28);
  drawText(ctx, '最爱锅底', lx + 24, ly + 38, { size: 23, weight: 800, color: C.ink });
  drawText(ctx, 'TOP 3', lx + lw - 24, ly + 37, { size: 13, weight: 700, color: C.ink3, align: 'right' });

  const broths = stats.brothTop.slice(0, 3);
  const ringCx = lx + lw / 2;
  const ringCy = ly + 104;
  const ringR = 36;
  const ringStroke = 13;

  ctx.lineWidth = ringStroke;
  ctx.strokeStyle = '#F2EAE0';
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  const ringTotal = broths.reduce((sum, b) => sum + b.count, 0);
  if (ringTotal > 0) {
    let start = -Math.PI / 2;
    const gapAngle = broths.length > 1 ? 0.04 : 0;
    broths.forEach((b, i) => {
      if (b.count <= 0) return;
      const angle = (b.count / ringTotal) * Math.PI * 2;
      ctx.beginPath();
      ctx.strokeStyle = b.color || FALLBACK_BROTH_COLORS[i % FALLBACK_BROTH_COLORS.length];
      ctx.lineWidth = ringStroke;
      ctx.lineCap = 'butt';
      ctx.arc(ringCx, ringCy, ringR, start + gapAngle / 2, start + Math.max(gapAngle / 2, angle - gapAngle / 2));
      ctx.stroke();
      start += angle;
    });
  }
  drawText(ctx, ringTotal > 0 ? String(ringTotal) : '—', ringCx, ringCy + 4, { size: 23, weight: 800, color: C.ink, align: 'center' });
  drawText(ctx, '锅底顿次', ringCx, ringCy + 19, { size: 10.5, weight: 600, color: C.ink3, align: 'center' });

  if (broths.length === 0) {
    drawText(ctx, '还没有锅底记录', lx + lw / 2, ly + 178, { size: 16, weight: 600, color: C.ink3, align: 'center' });
  } else {
    broths.forEach((b, i) => {
      const rowY = ly + 184 + i * 30;
      drawCircle(ctx, lx + 36, rowY - 6, 6, b.color || FALLBACK_BROTH_COLORS[i % FALLBACK_BROTH_COLORS.length]);
      const name = truncateText(ctx, b.label, 17, 600, 152);
      drawText(ctx, name, lx + 52, rowY, { size: 17, weight: 600, color: C.ink });
      drawText(ctx, b.count + ' 次', lx + lw - 24, rowY, { size: 15, weight: 600, color: C.ink2, align: 'right' });
    });
  }

  // ---- 右卡：必点涮菜 TOP6（胶囊框） ----
  const rx = 386;
  const ry = 680;
  const rw = 316;
  const rh = 278;
  drawCard(ctx, rx, ry, rw, rh, 28);
  drawText(ctx, '必点涮菜', rx + 24, ry + 38, { size: 23, weight: 800, color: C.ink });
  drawText(ctx, 'TOP 6', rx + rw - 24, ry + 37, { size: 13, weight: 700, color: C.ink3, align: 'right' });

  const ings = stats.ingredientTop.slice(0, 6);
  if (ings.length === 0) {
    drawText(ctx, '还没有涮菜记录', rx + rw / 2, ry + 158, { size: 16, weight: 600, color: C.ink3, align: 'center' });
  } else {
    const innerLeft = rx + 24;
    const innerRight = rx + rw - 24;
    const maxPillW = innerRight - innerLeft;
    const pillH = 38;
    const gapX = 10;
    const gapY = 9;
    let cursorX = innerLeft;
    let cursorY = ry + 64;
    for (const item of ings) {
      const countText = '×' + item.count;
      setFont(ctx, 16, 700);
      const rawLabelW = ctx.measureText(item.label).width;
      setFont(ctx, 14, 800);
      const countW = ctx.measureText(countText).width;
      let label = item.label;
      let pillW = rawLabelW + 6 + countW + 28;
      if (pillW > maxPillW) {
        setFont(ctx, 16, 700);
        const allowed = Math.max(16, maxPillW - 28 - 6 - countW);
        label = ellipsize(ctx, item.label, allowed);
        pillW = ctx.measureText(label).width + 6 + countW + 28;
      }
      if (cursorX + pillW > innerRight && cursorX > innerLeft) {
        cursorX = innerLeft;
        cursorY += pillH + gapY;
      }
      if (cursorY + pillH > ry + rh - 22) break;
      fillRoundRect(ctx, cursorX, cursorY, pillW, pillH, pillH / 2, '#FBF1E7');
      roundRectPath(ctx, cursorX, cursorY, pillW, pillH, pillH / 2);
      ctx.strokeStyle = 'rgba(226, 62, 34, 0.10)';
      ctx.lineWidth = 1;
      ctx.stroke();
      setFont(ctx, 16, 700);
      ctx.fillStyle = C.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(label, cursorX + 14, cursorY + 25);
      const labelW = ctx.measureText(label).width;
      setFont(ctx, 14, 800);
      ctx.fillStyle = C.brand;
      ctx.fillText(countText, cursorX + 14 + labelW + 6, cursorY + 25);
      cursorX += pillW + gapX;
    }
  }
}

function drawFootprintSection(ctx: CanvasRenderingContext2D, stats: YearStats): void {
  drawSectionTitle(ctx, '年度足迹与高光', '每一锅都算数', 1004);

  // ---- 左卡：最常去的店 TOP3 ----
  const lx = 48;
  const ly = 1024;
  const lw = 316;
  const lh = 216;
  drawCard(ctx, lx, ly, lw, lh, 28);
  drawText(ctx, '最常去的店', lx + 24, ly + 36, { size: 23, weight: 800, color: C.ink });
  drawText(ctx, 'TOP 3', lx + lw - 24, ly + 35, { size: 13, weight: 700, color: C.ink3, align: 'right' });

  const shops = stats.shopRanking.slice(0, 3);
  if (shops.length === 0) {
    drawText(ctx, '还没有店铺记录', lx + lw / 2, ly + 120, { size: 16, weight: 600, color: C.ink3, align: 'center' });
  } else {
    const rankColors = ['#E2A33E', '#A9A4A0', '#C08A5E'];
    shops.forEach((s, i) => {
      const rowY = ly + 76 + i * 38;
      const rankCy = rowY - 6;
      drawCircle(ctx, lx + 36, rankCy, 11, rankColors[i]);
      drawText(ctx, String(i + 1), lx + 36, rankCy + 4.5, { size: 12.5, weight: 800, color: '#FFFFFF', align: 'center' });
      const name = truncateText(ctx, s.shopName.trim() || '未命名店铺', 18, 600, 154);
      drawText(ctx, name, lx + 56, rowY, { size: 18, weight: 600, color: C.ink });
      drawText(ctx, s.count + ' 次', lx + lw - 24, rowY, { size: 15, weight: 600, color: C.ink2, align: 'right' });
    });
  }
  drawText(ctx, '按到店顿次统计', lx + 24, ly + lh - 22, { size: 12.5, weight: 500, color: C.ink3 });

  // ---- 右卡：高光时刻 ----
  const rx = 386;
  const ry = 1024;
  const rw = 316;
  const rh = 216;
  drawCard(ctx, rx, ry, rw, rh, 28);
  drawText(ctx, '高光时刻', rx + 24, ry + 36, { size: 23, weight: 800, color: C.ink });

  const innerL = rx + 24;
  const innerR = rx + rw - 24;
  const maxW = innerR - innerL;
  const maxMeal = stats.maxMeal;
  if (maxMeal) {
    drawText(ctx, '最贵的一顿', innerL, ry + 66, { size: 13, weight: 600, color: C.ink3 });
    drawText(ctx, formatYuan(maxMeal.amountCents), innerL, ry + 100, { size: 27, weight: 800, color: C.brand, maxWidth: maxW, minSize: 18 });
    const shop = maxMeal.shopName.trim() || '未命名店铺';
    const sub = truncateText(ctx, shop + ' · ' + maxMeal.date, 14, 500, maxW);
    drawText(ctx, sub, innerL, ry + 124, { size: 14, weight: 500, color: C.ink2 });
  } else {
    drawText(ctx, '还没有高光记录', rx + rw / 2, ry + 96, { size: 16, weight: 600, color: C.ink3, align: 'center' });
  }

  ctx.strokeStyle = C.hairline;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(innerL, ry + 140);
  ctx.lineTo(innerR, ry + 140);
  ctx.stroke();

  drawText(ctx, stats.distinctIngredients + ' 种', innerL, ry + 172, { size: 22, weight: 800, color: C.ink, maxWidth: 122, minSize: 16 });
  drawText(ctx, '解锁食材', innerL, ry + 194, { size: 13, weight: 600, color: C.ink3 });
  drawText(ctx, stats.unlockedBadgeIds.length + ' 枚', innerL + 150, ry + 172, { size: 22, weight: 800, color: C.ink, maxWidth: 118, minSize: 16 });
  drawText(ctx, '解锁徽章', innerL + 150, ry + 194, { size: 13, weight: 600, color: C.ink3 });
}

function drawFlameBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  drawCircle(ctx, cx, cy, 20, 'rgba(226, 62, 34, 0.10)');
  ctx.beginPath();
  ctx.moveTo(cx, cy - 12);
  ctx.bezierCurveTo(cx + 9, cy - 4, cx + 10, cy + 4, cx + 5, cy + 9);
  ctx.bezierCurveTo(cx + 2, cy + 12, cx - 2, cy + 12, cx - 5, cy + 9);
  ctx.bezierCurveTo(cx - 10, cy + 4, cx - 8, cy - 2, cx - 3, cy - 7);
  ctx.bezierCurveTo(cx - 2, cy - 3, cx + 1, cy - 2, cx + 1, cy - 5);
  ctx.closePath();
  ctx.fillStyle = '#E85D2A';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, 3.2, 4.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FBE3A8';
  ctx.fill();
}

/** 根据数据判定年度专属称号。 */
function pickHonorTitle(records: HotpotRecord[], stats: YearStats): string {
  const count = stats.totalCount > 0 ? stats.totalCount : records.length;
  if (count <= 0) return '火锅新星 · 下一锅见';

  let avgSpicy = 0;
  if (records.length > 0) {
    avgSpicy = records.reduce((sum, r) => sum + Math.max(0, Math.min(4, Number(r.spicyLevel) || 0)), 0) / records.length;
  } else {
    const total = stats.spicyDistribution.reduce((sum, d) => sum + d.count, 0);
    avgSpicy = total > 0 ? stats.spicyDistribution.reduce((sum, d) => sum + d.level * d.count, 0) / total : 0;
  }
  const topBroth = stats.brothTop[0]?.key || '';

  if (avgSpicy >= 3) return '无辣不欢掌门';
  if (count >= 40) return '火锅重度依赖者';
  if (topBroth === 'tomato') return '番茄浓汤脑袋';
  if (topBroth === 'beef_oil' && avgSpicy >= 2) return '牛油红汤掌门人';
  if (topBroth === 'chaoshan' || topBroth === 'coconut' || topBroth === 'pork_belly' || topBroth === 'bone') return '清汤养生掌门';
  if (topBroth === 'mushroom') return '菌菇鲜味鉴赏家';
  if (avgSpicy <= 0.4) return '温柔清汤守护者';
  if (stats.maxStreakWeeks >= 8) return '周周有锅的坚持派';
  if (stats.distinctIngredients >= 40) return '涮菜收藏家';
  return '人间烟火气收藏家';
}

function drawHonor(ctx: CanvasRenderingContext2D, year: number, records: HotpotRecord[], stats: YearStats): void {
  const x = 48;
  const y = 1258;
  const w = 654;
  const h = 96;

  ctx.save();
  ctx.shadowColor = 'rgba(226, 62, 34, 0.12)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  roundRectPath(ctx, x, y, w, h, 28);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#FDEBE3');
  g.addColorStop(0.55, '#FFF5EC');
  g.addColorStop(1, '#FBE9D2');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, x, y, w, h, 28);
  ctx.strokeStyle = 'rgba(226, 62, 34, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawFlameBadge(ctx, x + 46, y + 48);
  drawFlameBadge(ctx, x + w - 46, y + 48);

  drawText(ctx, year + ' · 年度专属称号', W / 2, y + 34, { size: 14, weight: 700, color: '#B9532F', align: 'center' });
  const title = pickHonorTitle(records, stats);
  drawText(ctx, '「' + title + '」', W / 2, y + 76, { size: 34, weight: 800, color: C.brand, align: 'center', maxWidth: 500, minSize: 22 });
}

function drawPoster(ctx: CanvasRenderingContext2D, input: { year: number; records: HotpotRecord[]; stats: YearStats }): void {
  const { year, records, stats } = input;

  // 背景：暖米白渐变 + 两处柔和暖光
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, C.bgTop);
  bg.addColorStop(1, C.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(650, 420, 0, 650, 420, 340);
  glow1.addColorStop(0, 'rgba(242, 184, 75, 0.20)');
  glow1.addColorStop(1, 'rgba(242, 184, 75, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(30, 1330, 0, 30, 1330, 380);
  glow2.addColorStop(0, 'rgba(226, 62, 34, 0.10)');
  glow2.addColorStop(1, 'rgba(226, 62, 34, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  drawHeader(ctx, year);
  drawCoreCard(ctx, stats);
  drawFlavorSection(ctx, stats);
  drawFootprintSection(ctx, stats);
  drawHonor(ctx, year, records, stats);

  // 落款
  drawText(ctx, '来自 锅记 HotpotLog', W / 2, 1384, { size: 18, weight: 600, color: C.ink3, align: 'center' });
}

export async function generateAnnualReportDataUrl(input: {
  year: number;
  records: HotpotRecord[];
  stats: YearStats;
  includeSample?: boolean;
  seasonMode?: boolean;
}): Promise<string> {
  const { year, records, stats } = input;
  const includeSample = Boolean(input.includeSample);
  const seasonMode = Boolean(input.seasonMode);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前环境不支持 Canvas 绘图，无法生成年报图片');

  const startD = `${year}-10-01`, endD = `${year + 1}-03-31`;
  const list = (records || []).filter(
    r => r && typeof r.date === 'string' && (seasonMode ? (r.date >= startD && r.date <= endD) : r.date.startsWith(year + '-')) && (includeSample || !r.isSample)
  );

  drawPoster(ctx, { year, records: list, stats });
  return canvas.toDataURL('image/png');
}
