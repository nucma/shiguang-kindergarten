/** 17 条教师路由沿用旧项目 hash 语义；setttings/setting 双写兼容 */
export const TEACHER_ROUTES = [
  'overview', 'score', 'attend', 'duty', 'health', 'medicine', 'absence', 'daily',
  'observe', 'pick', 'group', 'tools', 'gift', 'data', 'kids', 'setting', 'about',
] as const;

export type RouteKey = (typeof TEACHER_ROUTES)[number] | 'parent' | 'classroom' | 'kidwall';

export interface NavItem { r: RouteKey; n: string; i: string }
export interface NavSection { sec: string; items: NavItem[] }

export const NAV: NavSection[] = [
  { sec: '班级', items: [
    { r: 'overview', n: '全班状态', i: 'users' },
    { r: 'score', n: '积分明细', i: 'flower' },
    { r: 'attend', n: '每日签到', i: 'calendar' },
    { r: 'duty', n: '值日生', i: 'broom' },
  ] },
  { sec: '保育与安全', items: [
    { r: 'health', n: '晨检与体温', i: 'heart' },
    { r: 'medicine', n: '服药委托', i: 'shield' },
    { r: 'absence', n: '缺勤追踪', i: 'calendar' },
    { r: 'daily', n: '在园动态', i: 'sun' },
    { r: 'observe', n: '观察速记', i: 'pencil' },
  ] },
  { sec: '课堂工具', items: [
    { r: 'pick', n: '随机选人', i: 'wheel' },
    { r: 'group', n: '随机分组', i: 'group' },
    { r: 'tools', n: '班级工具箱', i: 'timer' },
  ] },
  { sec: '红花', items: [
    { r: 'gift', n: '兑换台', i: 'gift' },
    { r: 'data', n: '班级数据', i: 'chart' },
  ] },
  { sec: '管理', items: [
    { r: 'kids', n: '孩子名册', i: 'users' },
    { r: 'setting', n: '设置', i: 'cog' },
    { r: 'about', n: '关于', i: 'info' },
  ] },
];

const ALIASES: Record<string, RouteKey> = {
  '': 'overview', '/': 'overview',
  settings: 'setting',
  parent: 'parent', classroom: 'classroom', kidwall: 'kidwall',
};

export function parseHash(hash: string): RouteKey {
  const clean = hash.replace(/^#\/?/, '').replace(/\/.*$/, '').trim();
  if (ALIASES[clean]) return ALIASES[clean];
  return (TEACHER_ROUTES as readonly string[]).includes(clean) ? (clean as RouteKey) : 'overview';
}

export function hashFor(route: RouteKey): string {
  if (route === 'overview') return '#/';
  return `#/${route}`;
}

export const ROUTE_TITLES: Record<RouteKey, string> = {
  overview: '全班状态', score: '积分明细', attend: '每日签到', duty: '值日生',
  health: '晨检与体温', medicine: '服药委托', absence: '缺勤追踪', daily: '在园动态',
  observe: '观察速记', pick: '随机选人', group: '随机分组', tools: '班级工具箱',
  gift: '兑换台', data: '班级数据', kids: '孩子名册', setting: '设置', about: '关于',
  parent: '家长视图', classroom: '教室大屏', kidwall: '幼儿视图',
};
