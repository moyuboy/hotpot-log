import type { SceneType, SpicyLevel } from './types';

export interface BrothOption { key: string; name: string; color: string; spicy?: boolean; keywords?: string[] }
export const BROTHS: BrothOption[] = [
  { key: 'beef_oil', name: '牛油麻辣', color: '#C8281E', spicy: true, keywords: ['牛油', '红油', '重庆', '老火锅', '四川火锅'] },
  { key: 'clear_oil', name: '清油麻辣', color: '#E85D2A', spicy: true, keywords: ['清油', '麻辣'] },
  { key: 'tomato', name: '番茄浓汤', color: '#F26B4F', keywords: ['番茄', '西红柿', '浓汤'] },
  { key: 'mushroom', name: '野菌高汤', color: '#9A6B3F', keywords: ['菌汤', '菌菇', '野山菌'] },
  { key: 'bone', name: '猪骨浓汤', color: '#C9A86A', keywords: ['骨汤', '大骨', '高汤', '三鲜', '清汤'] },
  { key: 'chaoshan', name: '潮汕牛骨清汤', color: '#5C8A4D', keywords: ['潮汕', '牛骨清汤', '牛肉火锅', '清汤锅底'] },
  { key: 'coconut', name: '椰子鸡', color: '#7FB069', keywords: ['椰子', '椰青', '椰子鸡'] },
  { key: 'pork_belly', name: '猪肚鸡', color: '#D6BFA3', keywords: ['猪肚', '猪肚鸡'] },
  { key: 'sour', name: '贵州酸汤', color: '#E94B2C', keywords: ['酸汤', '贵州', '红酸汤', '苗家酸汤', '番茄酸汤'] },
  { key: 'tom_yum', name: '冬阴功', color: '#F0801A', keywords: ['冬阴功', '泰式', '东南亚'] },
  { key: 'sukiyaki', name: '寿喜烧', color: '#B87A3D', keywords: ['寿喜', '寿喜烧', '和牛寿喜'] },
  { key: 'congee', name: '顺德粥底', color: '#E6D8B8', keywords: ['粥底', '顺德', '毋米粥'] },
  { key: 'fish_maw', name: '花胶鸡', color: '#E6B85C', keywords: ['花胶', '金汤', '花胶鸡'] },
  { key: 'spicy_soy', name: '韩式部队/泡菜', color: '#D64527', keywords: ['部队', '泡菜', '韩式'] },
  { key: 'plain', name: '清水/白汤', color: '#A8B5A2', keywords: ['清水', '白汤', '开水'] },
];
export const BROTH_MAP: Record<string, BrothOption> = Object.fromEntries(BROTHS.map(b => [b.key, b]));
export function brothLabel(key: string): string { return BROTH_MAP[key]?.name ?? key; }
export function brothColor(key: string): string { return BROTH_MAP[key]?.color ?? '#B86B52'; }

export interface IngredientGroup { key: string; label: string; icon: string; items: { key: string; name: string }[] }
export const INGREDIENT_GROUPS: IngredientGroup[] = [
  { key: 'meat', label: '肉卷鲜肉', icon: 'beef', items: [
    { key: 'fat_beef', name: '肥牛卷' }, { key: 'lamb', name: '羊肉卷' }, { key: 'fresh_beef', name: '嫩牛肉' },
    { key: 'wagyu', name: '雪花和牛' }, { key: 'beef_balls_beef', name: '吊龙' }, { key: 'spoon_meat', name: '匙柄' },
    { key: 'neck_meat', name: '梅花猪肉' }, { key: 'luncheon', name: '午餐肉' }, { key: 'bacon', name: '培根' },
    { key: 'pork_ribs', name: '排骨' }, { key: 'crispy_pork', name: '小酥肉' },
  ]},
  { key: 'offal', label: '毛肚内脏', icon: 'flame', items: [
    { key: 'tripe', name: '毛肚' }, { key: 'beef_tripe_yellow', name: '黄喉' }, { key: 'duck_intestine', name: '鸭肠' },
    { key: 'goose_intestine', name: '鹅肠' }, { key: 'duck_blood', name: '鸭血' }, { key: 'beef_tongue', name: '牛舌' },
    { key: 'pig_brain', name: '脑花' }, { key: 'beef_omentum', name: '胸口油' }, { key: 'tendon', name: '牛蹄筋' },
    { key: 'kidney', name: '腰片' }, { key: 'beef_liver', name: '猪肝' }, { key: 'beef_tripe_fresh', name: '鲜毛肚' },
  ]},
  { key: 'ball', label: '丸滑虾滑', icon: 'circle-dot', items: [
    { key: 'shrimp_paste', name: '虾滑' }, { key: 'beef_ball', name: '手打牛丸' }, { key: 'fish_ball', name: '鱼丸' },
    { key: 'fish_tofu', name: '鱼豆腐' }, { key: 'squid_ball', name: '墨鱼丸' }, { key: 'lobster_ball', name: '龙虾丸' },
    { key: 'cheese_ball', name: '芝士丸' }, { key: 'fuchong', name: '福袋' }, { key: 'crab_stick', name: '蟹柳' },
    { key: 'egg_dumpling', name: '蛋饺' }, { key: 'pork_ball', name: '贡丸' },
  ]},
  { key: 'seafood', label: '海鲜河鲜', icon: 'fish', items: [
    { key: 'shrimp', name: '基围虾' }, { key: 'oyster', name: '生蚝' }, { key: 'abalone', name: '鲍鱼' },
    { key: 'squid', name: '鱿鱼' }, { key: 'scallop', name: '扇贝' }, { key: 'fish_slice', name: '鱼片' },
    { key: 'eels', name: '黄鳝' }, { key: 'clam', name: '花蛤' }, { key: 'crab', name: '梭子蟹' }, { key: 'sea_cucumber', name: '海参' },
  ]},
  { key: 'veggie', label: '蔬菜菌菇', icon: 'leaf', items: [
    { key: 'potato', name: '土豆片' }, { key: 'lotus_root', name: '藕片' }, { key: 'taro', name: '芋头' },
    { key: 'lettuce', name: '生菜' }, { key: 'spinach', name: '菠菜' }, { key: 'crown_daisy', name: '茼蒿' },
    { key: 'cabbage', name: '娃娃菜' }, { key: 'pea_shoot', name: '豌豆尖' }, { key: 'enoki', name: '金针菇' },
    { key: 'oyster_mushroom', name: '平菇' }, { key: 'shiitake', name: '香菇' }, { key: 'bamboo', name: '笋片' },
    { key: 'corn', name: '玉米' }, { key: 'winter_melon', name: '冬瓜' }, { key: 'wood_ear', name: '木耳' }, { key: 'kelp', name: '海带苗' },
  ]},
  { key: 'soy', label: '豆制品', icon: 'layers', items: [
    { key: 'tofu', name: '老豆腐' }, { key: 'frozen_tofu', name: '冻豆腐' }, { key: 'bean_curd_skin', name: '响铃卷' },
    { key: 'tofu_skin', name: '腐竹' }, { key: 'yuba_fresh', name: '鲜豆皮' }, { key: 'dried_tofu', name: '千张' },
    { key: 'tofu_bubble', name: '油豆腐' }, { key: 'blood_tofu', name: '血豆腐' },
  ]},
  { key: 'staple', label: '主食小吃', icon: 'utensils', items: [
    { key: 'noodle', name: '手工面' }, { key: 'instant_noodle', name: '方便面' }, { key: 'sweet_potato_noodle', name: '红薯粉' },
    { key: 'wide_noodle', name: '宽粉' }, { key: 'glass_noodle', name: '粉丝' }, { key: 'rice_cake', name: '年糕' },
    { key: 'dumpling', name: '饺子' }, { key: 'fried_dough', name: '油条' }, { key: 'fried_bun', name: '红糖糍粑' },
    { key: 'fried_rice', name: '蛋炒饭' }, { key: 'ice_powder', name: '冰粉' },
  ]},
];
export const INGREDIENTS: { key: string; name: string; group: string }[] = INGREDIENT_GROUPS.flatMap(g => g.items.map(i => ({ ...i, group: g.key })));
export const INGREDIENT_NAME_TO_KEY: Record<string, string> = Object.fromEntries(INGREDIENTS.map(i => [i.name, i.key]));
export const INGREDIENT_KEY_TO_NAME: Record<string, string> = Object.fromEntries(INGREDIENTS.map(i => [i.key, i.name]));
export function ingredientLabel(key: string): string { return INGREDIENT_KEY_TO_NAME[key] ?? key; }
export function resolveIngredientKey(text: string): string {
  const t = text.trim();
  if (INGREDIENT_KEY_TO_NAME[t]) return t;
  if (INGREDIENT_NAME_TO_KEY[t]) return INGREDIENT_NAME_TO_KEY[t];
  const hit = INGREDIENTS.find(i => t.includes(i.name) || i.name.includes(t));
  return hit ? hit.key : t;
}

export interface SaucePreset { name: string; items: string[] }
export const SAUCE_PRESETS: SaucePreset[] = [
  { name: '香油蒜泥经典碟', items: ['香油', '蒜泥', '香菜', '葱花', '蚝油'] },
  { name: '北方麻酱浓香碟', items: ['芝麻酱', '腐乳', '韭菜花', '蒜泥', '香菜'] },
  { name: '潮汕沙茶酱碟', items: ['沙茶酱', '芹菜粒', '炸蒜', '生抽', '小米辣'] },
  { name: '干碟辣椒面', items: ['辣椒面', '花生碎', '芝麻', '花椒面'] },
  { name: '海鲜酱油清爽碟', items: ['生抽', '青柠', '小米辣', '蒜泥', '香油'] },
  { name: '寿喜烧无菌蛋', items: ['可生食鸡蛋', '葱花'] },
];
export const SAUCE_ITEMS = ['香油', '蒜泥', '香菜', '葱花', '蚝油', '芝麻酱', '沙茶酱', '腐乳', '韭菜花', '小米辣', '醋', '生抽', '花生碎', '芝麻', '辣椒油', '花椒油', '青柠', '辣椒面', '白糖', '芹菜粒'];

export interface BrandPreset { name: string; scene?: SceneType; broths?: string[] }
export const POPULAR_BRANDS: BrandPreset[] = [
  { name: '海底捞', broths: ['tomato', 'clear_oil', 'beef_oil', 'mushroom'] },
  { name: '巴奴毛肚火锅', broths: ['beef_oil', 'mushroom'] },
  { name: '湊湊火锅', broths: ['beef_oil', 'bone'] },
  { name: '珮姐老火锅', broths: ['beef_oil'] },
  { name: '大龙燚', broths: ['beef_oil'] },
  { name: '小龙坎', broths: ['beef_oil'] },
  { name: '蜀九香', broths: ['beef_oil', 'clear_oil'] },
  { name: '潮汕牛肉火锅', scene: 'dine_in', broths: ['chaoshan'] },
  { name: '左庭右院', broths: ['chaoshan'] },
  { name: '八合里', broths: ['chaoshan'] },
  { name: '椰子鸡火锅', broths: ['coconut'] },
  { name: '猪肚鸡火锅', broths: ['pork_belly'] },
  { name: '贵厨酸汤牛肉', broths: ['sour'] },
  { name: '呷哺呷哺', broths: ['bone', 'tomato'] },
  { name: '袁记串串香', broths: ['beef_oil'] },
  { name: '马路边边串串', broths: ['beef_oil'] },
  { name: '寿喜烧放题', broths: ['sukiyaki'] },
  { name: '家里厨房', scene: 'home', broths: ['tomato', 'bone'] },
];

export const SCENE_LABELS: Record<SceneType, string> = { dine_in: '堂食探店', home: '在家煮锅', takeout: '外卖到家', camping: '户外露营' };
export const SPICY_LABELS: Record<SpicyLevel, string> = { 0: '不辣', 1: '微辣', 2: '中辣', 3: '重辣', 4: '特辣' };

export interface BadgeDef { id: string; name: string; desc: string; color: string; icon: string }
export const BADGES: BadgeDef[] = [
  { id: 'first_of_year', name: '年度第一锅', desc: '开启这一年热气腾腾的第一顿火锅', color: '#E23E22', icon: 'sparkles' },
  { id: 'ten_pots', name: '十锅入门', desc: '累计吃满 10 顿火锅', color: '#F0801A', icon: 'pot' },
  { id: 'fifty_pots', name: '火锅宗师', desc: '累计吃满 50 顿火锅', color: '#B8860B', icon: 'crown' },
  { id: 'hundred_pots', name: '百锅传奇', desc: '累计吃满 100 顿火锅，真正的火锅信仰', color: '#C8281E', icon: 'trophy' },
  { id: 'spicy_lover', name: '无辣不欢', desc: '重辣或特辣累计满 10 次', color: '#D62828', icon: 'flame' },
  { id: 'tomato_fan', name: '番茄脑袋', desc: '番茄锅底累计满 8 次', color: '#F26B4F', icon: 'heart' },
  { id: 'monthly_four', name: '一月四锅', desc: '任意自然月吃满 4 顿火锅', color: '#F2B84B', icon: 'calendar-check' },
  { id: 'solo_hotpot', name: '独享浪漫', desc: '一个人也要好好吃火锅（1人食满 3 次）', color: '#7FB069', icon: 'user' },
  { id: 'regular_customer', name: '回头客认证', desc: '在同一家店累计吃满 5 次', color: '#5C8A4D', icon: 'store' },
  { id: 'party_animal', name: '呼朋唤友', desc: '6 人及以上的热闹火锅局满 3 次', color: '#E85D2A', icon: 'users' },
  { id: 'ingredient_explorer', name: '涮菜收藏家', desc: '解锁不同食材满 30 种', color: '#9A6B3F', icon: 'compass' },
  { id: 'top_rated', name: '五星品鉴家', desc: '给出 5 星好评满 15 次', color: '#E2A33E', icon: 'star' },
];
// 年度顿数目标完全可选：0 表示未设目标（不设默认 52 等任何 KPI 指标）
export const DEFAULT_TARGET_COUNT = 0;
export const SPICY_CHART_COLORS = ['var(--spicy-0)', 'var(--spicy-1)', 'var(--spicy-2)', 'var(--spicy-3)', 'var(--spicy-4)'];
