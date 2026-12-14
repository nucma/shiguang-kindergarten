/**
 * @hhf/core · 全端唯一领域类型
 * 零 DOM / 零 Storage / 零网络。server 与所有客户端共用这份定义。
 * 角色四级（D8 已合并，无独立班主任）：parent 0 < teacher 1 < principal 2 < sysAdmin 3。
 * 「主班教师」只是 classes.headTeacherId 岗位标记，不是身份、不进 Membership.role。
 */

export type GradeKey = 'tuo' | 'small' | 'mid' | 'big';

export type Role = 'parent' | 'teacher' | 'principal' | 'sysAdmin';

export const ROLE_LEVELS: Readonly<Record<Role, 0 | 1 | 2 | 3>> = {
  parent: 0,
  teacher: 1,
  principal: 2,
  sysAdmin: 3,
};

/** 令牌 scope：pin:readonly 不是成员角色，不进 memberships。 */
export type TokenScope = 'identity' | 'pin:readonly';

export interface Membership {
  id: string;
  orgId: string;
  userId: string;
  role: Role;
  /** teacher 用 classIds 限本班；parent 为空，可见孩子由 parentChild 决定。 */
  classIds: string[];
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface ClassRoom {
  id: string;
  orgId: string;
  name: string;
  grade: GradeKey;
  /** 岗位标记：D1 代加通知收件人，非独立身份。 */
  headTeacherId: string | null;
  teacherIds: string[];
  term: string;
}

export interface ParentChild {
  id: string;
  orgId: string;
  parentUserId: string;
  childId: string;
  relation: string;
}

export interface Child {
  id: string;
  orgId: string;
  classId: string;
  name: string;
  gender: 'b' | 'g' | '';
  color: string;
  active: boolean;
  /** 云存储对象 key，不是 base64。 */
  photoKey: string;
  joinedAt: string;
  note: string;
  /** 每孩独立 6 位口令，仅用于解析 pin:readonly 会话。 */
  parentCode: string;
}

/** 流水是唯一真相源；只追加，撤销用 void 软撤，余额永不落库。 */
export interface Ledger {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  /** 小红花整数，兑换为负；服务端权威重算，禁止浮点。 */
  delta: number;
  reason: string;
  tags: string[];
  batchId: string;
  /** 实际操作人；自动结算为 'auto'。 */
  operatorId: string;
  /** D1 代加必填，普通加分留空。 */
  onBehalfOfClassId: string | null;
  notifiedAt: string | null;
  at: string;
  settleDate: string;
  void: boolean;
  voidAt: string;
  voidBy: string;
}

export type LedgerEntry = Ledger;

export interface Tag {
  id: string;
  orgId: string;
  name: string;
  color: string;
  icon: string;
  grades: GradeKey[];
}

export interface Duty {
  id: string;
  orgId: string;
  name: string;
  icon: string;
  desc: string;
  order: number;
  grades: GradeKey[];
}

export interface Gift {
  id: string;
  orgId: string;
  name: string;
  icon: string;
  type: 'item' | 'honor' | 'activity';
  /** 以大红花计价，展示时由 costSmall() 按合成比折算。 */
  costBig: number;
  stock: number;
  weeklyLimit: number;
  fulfill: 'now' | 'later';
  grades: GradeKey[];
}

export interface Redemption {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  giftId: string;
  costSmall: number;
  costBig: number;
  /** 精确关联扣款流水，撤销只 void 这一笔。 */
  ledgerId: string;
  instant: boolean;
  status: 'pending' | 'done';
  at: string;
  void: boolean;
  voidAt: string;
}

export interface AttendanceRecord {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  date: string;
  status: 'ok' | 'late' | 'leave';
  at: string;
  method: 'face' | 'manual';
  photoKey: string;
  temp: string;
  throat: string;
  hand: string;
  note: string;
}

export interface DutyLog {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  dutyId: string;
  date: string;
  status: 'done' | 'pending';
  confirmedAt: string;
  confirmedBy: string;
}

/* ---------------- 保教七集合：独立、不计分、不进 ledger ---------------- */

export interface CareHealth {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  date: string;
  temp: string;
  symptom: string[];
  disposition: string;
  notifiedAt: string;
  takenAt: string;
  observer: string;
  note: string;
  at: string;
}

export interface CareMedicine {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  date: string;
  name: string;
  dose: string;
  time: string;
  guardian: string;
  sign: string;
  verifyBy: string;
  verifyAt: string;
  status: 'pending' | 'done';
  doneAt: string;
  note: string;
  at: string;
}

export interface CareAbsence {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  date: string;
  type: 'sick' | 'personal' | 'other';
  symptoms: string;
  followUp: string;
  contactedAt: string;
  escalated: boolean;
  note: string;
  at: string;
}

export interface CareDaily {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  date: string;
  category: 'meal' | 'nap' | 'mood' | 'activity' | string;
  value: string;
  note: string;
  at: string;
}

export interface CareObservation {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  date: string;
  text: string;
  tags: string[];
  photoKey: string;
  at: string;
}

/** 交接班无 childId：班级级记录。 */
export interface CareHandover {
  id: string;
  orgId: string;
  classId: string;
  date: string;
  from: string;
  to: string;
  text: string;
  done: boolean;
  at: string;
}

export interface CareDanger {
  id: string;
  orgId: string;
  classId: string;
  childId: string;
  date: string;
  item: string;
  foundBy: string;
  keptBy: string;
  returnedTo: string;
  returnedAt: string;
  at: string;
}

export const CARE_COLLECTION_KEYS = [
  'health',
  'medicine',
  'absence',
  'daily',
  'observations',
  'handovers',
  'danger',
] as const;

export type CareCollectionKey = (typeof CARE_COLLECTION_KEYS)[number];

/** 七集合的容器类型；care_* 独立集合，不产生流水。 */
export interface CareCollections {
  health: CareHealth[];
  medicine: CareMedicine[];
  absence: CareAbsence[];
  daily: CareDaily[];
  observations: CareObservation[];
  handovers: CareHandover[];
  danger: CareDanger[];
}

/** 前端命令对象：server 收到后权威重算，不信任任何客户端算出的余额/成本。 */
export interface CommandEnvelope<TKind extends string, TPayload> {
  kind: TKind;
  idempotencyKey: string;
  operatorId: string;
  orgId: string;
  at: string;
  payload: TPayload;
}

/* ---------------- 家长可见性配置（追加；以上既有定义保持不变） ----------------
 * 只决定「家长能看到什么」，不改任何业务数据或 §2 功能域读写权。
 * 四级角色无班主任：parent 0 < teacher 1 < principal 2 < sysAdmin 3。 */

export type ModuleKey = 'flower' | 'attendance' | 'duty' | 'daily' | 'care' | 'observation';

export type SensitiveKey = 'healthTemp' | 'medicineDetail' | 'absenceReason' | 'observationPhoto';

/** 十项可配置 key：六模块 + 四敏感项。 */
export type VisibilityKey = ModuleKey | SensitiveKey;

/** 硬红线 key：配置永远不可打开，解析结果中恒为 false。 */
export type RedLineKey =
  | 'otherChildren'
  | 'classAggregates'
  | 'writeActions'
  | 'handovers'
  | 'danger'
  | 'roleSwitch';

/** 园所/班级可写的一整份可见值（十项齐全）。 */
export type ParentVisibility = Record<VisibilityKey, boolean>;

/** 仅显式设置的项参与覆盖；未出现的 key 表示「继承」，不是 false。 */
export type ClassVisibilityOverride = Partial<ParentVisibility>;

/** 园所锁定集：仅四项敏感可锁（true 即锁），模块本轮不设锁；班级不可覆盖、不可解锁。 */
export type VisibilityLocks = Readonly<Record<SensitiveKey, boolean>>;

/** 解析结果：十项有效值 + 恒 false 的红线。 */
export type ResolvedVisibility = Record<VisibilityKey, boolean> & Record<RedLineKey, false>;

/** 全量配置快照；version 由 visibilityVersion() 计算，用于家长端缓存失效。 */
export interface ParentVisibilityConfig {
  version: string;
  orgDefault: ParentVisibility;
  locks: VisibilityLocks;
  classes: Readonly<Record<string, ClassVisibilityOverride>>;
}
