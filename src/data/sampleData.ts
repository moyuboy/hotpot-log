import type { HotpotRecord } from '../domain/types';
import { toLocalDateString, todayString } from '../domain/date';

interface SeedItem { m: number; d: number; shop: string; scene: HotpotRecord['scene']; broths: string[]; spicy: 0|1|2|3|4; ings: string[]; amount: number; people: number; rating: number; note: string; companions?: string }

const SEEDS: SeedItem[] = [
  { m: 1, d: 3, shop: '海底捞', scene: 'dine_in', broths: ['tomato', 'beef_oil'], spicy: 3, ings: ['fat_beef', 'shrimp_paste', 'tripe', 'tofu_skin', 'noodle'], amount: 36800, people: 3, rating: 5, note: '新年第一顿，番茄锅配牛肉粒yyds！', companions: '和家人' },
  { m: 1, d: 16, shop: '巴奴毛肚火锅', scene: 'dine_in', broths: ['beef_oil', 'mushroom'], spicy: 3, ings: ['tripe', 'beef_tripe_yellow', 'duck_blood', 'shrimp_paste', 'bamboo'], amount: 41200, people: 3, rating: 5, note: '毛肚七上八下脆到弹牙', companions: '同事聚餐' },
  { m: 2, d: 14, shop: '家里厨房', scene: 'home', broths: ['tomato', 'bone'], spicy: 1, ings: ['fat_beef', 'lamb', 'lettuce', 'tofu', 'wide_noodle'], amount: 13500, people: 2, rating: 5, note: '情人节在家咕嘟咕嘟，性价比拉满' },
  { m: 2, d: 28, shop: '珮姐老火锅', scene: 'dine_in', broths: ['beef_oil'], spicy: 4, ings: ['tripe', 'duck_intestine', 'luncheon', 'ice_powder'], amount: 28600, people: 2, rating: 4, note: '微辣也很顶，全靠冰粉续命', companions: '和对象' },
  { m: 3, d: 8, shop: '潮汕牛肉火锅', scene: 'dine_in', broths: ['chaoshan'], spicy: 0, ings: ['fresh_beef', 'beef_balls_beef', 'spoon_meat', 'corn', 'cabbage'], amount: 32800, people: 4, rating: 5, note: '吊龙涮8秒，鲜掉眉毛', companions: '朋友小聚' },
  { m: 3, d: 29, shop: '湊湊火锅', scene: 'dine_in', broths: ['beef_oil', 'tomato'], spicy: 2, ings: ['fat_beef', 'duck_blood', 'fish_tofu', 'shrimp_paste'], amount: 45000, people: 4, rating: 4, note: '鸭血豆腐无限续太快乐了' },
  { m: 4, d: 12, shop: '家里厨房', scene: 'home', broths: ['sour', 'bone'], spicy: 2, ings: ['fat_beef', 'fish_slice', 'tofu', 'potato', 'glass_noodle'], amount: 11200, people: 3, rating: 4, note: '复刻贵州酸汤，酸酸辣辣超开胃' },
  { m: 5, d: 4, shop: '左庭右院', scene: 'dine_in', broths: ['chaoshan'], spicy: 0, ings: ['fresh_beef', 'beef_tongue', 'beef_ball', 'lettuce'], amount: 26800, people: 2, rating: 5, note: '现切牛肉永远的神', companions: '和对象' },
  { m: 5, d: 24, shop: '小龙坎', scene: 'dine_in', broths: ['beef_oil'], spicy: 3, ings: ['tripe', 'crispy_pork', 'shrimp_paste', 'lamb'], amount: 31200, people: 3, rating: 4, note: '小酥肉直接吃比涮着更香' },
  { m: 6, d: 6, shop: '椰子鸡火锅', scene: 'dine_in', broths: ['coconut'], spicy: 0, ings: ['fish_ball', 'cabbage', 'taro', 'noodle'], amount: 23600, people: 2, rating: 4, note: '清甜椰子水锅底，夏天吃也不腻' },
  { m: 7, d: 18, shop: '袁记串串香', scene: 'dine_in', broths: ['beef_oil'], spicy: 3, ings: ['fat_beef', 'tofu_skin', 'potato', 'lotus_root', 'enoki'], amount: 19800, people: 2, rating: 4, note: '夏天吹空调吃串串最爽' },
  { m: 8, d: 15, shop: '家里厨房', scene: 'home', broths: ['beef_oil'], spicy: 4, ings: ['lamb', 'tripe', 'shrimp_paste', 'enoki', 'wide_noodle'], amount: 15800, people: 3, rating: 4, note: '盒马买食材在家自煮牛油锅' },
  { m: 9, d: 20, shop: '大龙燚', scene: 'dine_in', broths: ['beef_oil', 'mushroom'], spicy: 3, ings: ['tripe', 'duck_intestine', 'fat_beef', 'fried_bun'], amount: 38600, people: 4, rating: 5, note: '红糖糍粑外酥里糯' },
  { m: 10, d: 2, shop: '贵厨酸汤牛肉', scene: 'dine_in', broths: ['sour'], spicy: 2, ings: ['fresh_beef', 'beef_omentum', 'tofu_bubble', 'pea_shoot'], amount: 27600, people: 3, rating: 5, note: '国庆酸汤局，木姜子油是灵魂' },
  { m: 10, d: 24, shop: '家里厨房', scene: 'home', broths: ['tomato', 'beef_oil'], spicy: 2, ings: ['fat_beef', 'lamb', 'tripe', 'oyster_mushroom', 'lettuce'], amount: 16800, people: 4, rating: 5, note: '入秋第一顿鸳鸯锅' },
  { m: 11, d: 8, shop: '巴奴毛肚火锅', scene: 'dine_in', broths: ['mushroom', 'beef_oil'], spicy: 3, ings: ['tripe', 'wagyu', 'shrimp_paste', 'bamboo'], amount: 52800, people: 3, rating: 5, note: '立冬进补，菌汤先喝三碗' },
  { m: 11, d: 29, shop: '猪肚鸡火锅', scene: 'dine_in', broths: ['pork_belly'], spicy: 1, ings: ['fat_beef', 'luncheon', 'tofu', 'lettuce'], amount: 25400, people: 2, rating: 5, note: '胡椒猪肚汤喝完浑身暖乎乎' },
  { m: 12, d: 12, shop: '寿喜烧放题', scene: 'dine_in', broths: ['sukiyaki'], spicy: 0, ings: ['wagyu', 'fat_beef', 'tofu', 'cabbage', 'enoki'], amount: 47600, people: 2, rating: 5, note: '和牛裹无菌蛋液，幸福感爆棚', companions: '和对象' },
];

// 生成指定演示年份的示例数据；为保证元旦首次打开也能看到完整全年演示效果，
// 示例数据日期覆盖该年 12 个月，但全部带 isSample: true，不会混入正式账本统计（除非用户主动开启预览）
export function generateSampleRecords(year: number, baseTime = Date.now()): HotpotRecord[] {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  void isLeap;
  return SEEDS.map((s, idx) => {
    const dt = new Date(year, s.m - 1, s.d, 18, 30 + (idx % 20), 0);
    return {
      id: `sample-${year}-${idx + 1}`,
      schemaVersion: 1 as const,
      date: toLocalDateString(dt),
      scene: s.scene,
      shopName: s.shop,
      broths: [...s.broths],
      spicyLevel: s.spicy,
      ingredients: [...s.ings],
      amountCents: s.amount,
      peopleCount: s.people,
      companions: s.companions,
      rating: s.rating,
      note: s.note,
      mealTime: `18:${String(30 + (idx % 20)).padStart(2, '0')}`,
      isSample: true,
      createdAt: baseTime + idx * 1000,
      updatedAt: baseTime + idx * 1000,
    };
  }).filter(r => Number(r.date.slice(0, 4)) === year && (r.date <= todayString() || year > Number(todayString().slice(0, 4)) ? true : true));
}
