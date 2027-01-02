export type MissionCategoryId = 'de' | 'cs' | 'as' | 'other';

export interface MissionCategoryGroup {
  id: MissionCategoryId;
  title: string;
  subtitle: string;
  maps: string[];
}

export interface MapDisplayInfo {
  name: string;
  category: MissionCategoryId;
  modeLabel: string;
  objectiveHint: string;
}

const MAP_HINTS: Record<string, string> = {
  de_dust2: '经典沙城 II • A/B 双点爆破',
  de_dust: '经典沙城 I • 桥下/大厅攻防',
  de_inferno: '炼狱小镇 • 香蕉道与 A/B 爆破',
  de_nuke: '核子危机 • 上下双层核设施',
  de_train: '列车停放站 • 经典多车厢攻防',
  de_aztec: '阿兹特克遗迹 • 雨林双桥爆破',
  de_cbble: '古堡激战 • 中庭与城堡长廊',
  cs_italy: '意大利小镇 • 营救市场人质',
  cs_assault: '仓库突击 • 室内渗透营救人质',
  cs_office: '办公室 • 雪夜室内人质解救',
  cs_militia: '民兵基地 • 山谷房屋人质营救',
  as_oilrig: '海上钻井平台 • 护送 VIP 撤离',
};

export function classifyMap(mapName: string): MapDisplayInfo {
  const cleanName = mapName.trim() || 'de_dust2';
  const lower = cleanName.toLowerCase();
  if (lower.startsWith('de_')) {
    return {
      name: cleanName,
      category: 'de',
      modeLabel: '爆破任务 (Bomb Defusal)',
      objectiveHint: MAP_HINTS[lower] ?? 'T 安放 C4 爆破包点 / CT 守点与拆包',
    };
  }
  if (lower.startsWith('cs_')) {
    return {
      name: cleanName,
      category: 'cs',
      modeLabel: '人质解救 (Hostage Rescue)',
      objectiveHint: MAP_HINTS[lower] ?? 'CT 接近人质按 E 护送至撤离点 / T 防守',
    };
  }
  if (lower.startsWith('as_')) {
    return {
      name: cleanName,
      category: 'as',
      modeLabel: 'VIP 暗杀护送 (Assassination)',
      objectiveHint: MAP_HINTS[lower] ?? 'CT 护送 VIP 至直升机撤离点 / T 截杀',
    };
  }
  return {
    name: cleanName,
    category: 'other',
    modeLabel: '自定义 / 对战地图',
    objectiveHint: MAP_HINTS[lower] ?? '经典对抗 / 死斗训练地图',
  };
}

export function groupMapsByMission(maps: string[]): MissionCategoryGroup[] {
  const seenLower = new Set<string>();
  const unique: string[] = [];
  for (const raw of maps) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    unique.push(trimmed);
  }
  unique.sort((a, b) => {
    if (a.toLowerCase() === 'de_dust2') return -1;
    if (b.toLowerCase() === 'de_dust2') return 1;
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  });

  const buckets: Record<MissionCategoryId, string[]> = {
    de: [],
    cs: [],
    as: [],
    other: [],
  };

  for (const m of unique) {
    buckets[classifyMap(m).category].push(m);
  }

  const groups: MissionCategoryGroup[] = [
    {
      id: 'de',
      title: '爆破任务 (de_*)',
      subtitle: 'T 下包爆破 A/B 点 • CT 守卫与拆弹',
      maps: buckets.de,
    },
    {
      id: 'cs',
      title: '人质解救 (cs_*)',
      subtitle: 'CT 营救人质撤离 • T 看守人质区',
      maps: buckets.cs,
    },
    {
      id: 'as',
      title: 'VIP 暗杀 (as_*)',
      subtitle: 'CT 护送 VIP 撤离 • T 截杀 VIP',
      maps: buckets.as,
    },
    {
      id: 'other',
      title: '其他地图',
      subtitle: '自由训练 / 竞技对抗地图',
      maps: buckets.other,
    },
  ];

  return groups.filter((g) => g.maps.length > 0);
}

export function pickDefaultMap(maps: string[]): string {
  const clean = maps.map((m) => m.trim()).filter(Boolean);
  const dust2 = clean.find((m) => m.toLowerCase() === 'de_dust2');
  if (dust2) return dust2;
  const firstDe = clean.find((m) => m.toLowerCase().startsWith('de_'));
  if (firstDe) return firstDe;
  return clean[0] ?? 'de_dust2';
}
