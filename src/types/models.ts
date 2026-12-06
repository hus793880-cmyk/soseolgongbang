export type Genre =
  | '판타지'
  | '현대판타지'
  | '무협'
  | '로판'
  | '로맨스'
  | 'SF'
  | '미스터리'
  | '대체역사'
  | '기타';

export type ChapterStatus = '초안' | '수정 중' | '완료' | '발행 예정';

export type CharacterStatus = '생존' | '사망' | '실종' | '불명';

export type RelationType =
  | '우호'
  | '적대'
  | '가족'
  | '스승/제자'
  | '연인'
  | '동료'
  | '라이벌'
  | '기타';

export type WorldCategory =
  | '세계관 개요'
  | '국가/세력'
  | '지리/장소'
  | '종족'
  | '직업/클래스'
  | '스킬/능력'
  | '아이템'
  | '마법/시스템'
  | '사건/연표'
  | '용어사전'
  | '기타';

export type PlotStage = '구상' | '집필 중' | '완료';
export type PlotAct = '1막' | '2막' | '3막' | '기타';
export type PlotPriority = '높음' | '보통' | '낮음';

export type ThemeMode = 'paper' | 'light' | 'dark';
export type EditorFont = 'Noto Serif KR' | 'Pretendard' | 'Nanum Myeongjo' | 'Gowun Batang';

export interface Work {
  id: string;
  title: string;
  genre: Genre;
  tags: string[];
  synopsis: string;
  coverImage?: string; // base64 data URL
  scheduleDays: string[]; // ['월', '수', '금']
  overallPlot: string;
  createdAt: number;
  updatedAt: number;
}

export interface Chapter {
  id: string;
  workId: string;
  order: number;
  title: string;
  contentHtml: string;
  plainText: string;
  charCountWithSpace: number;
  charCountNoSpace: number;
  memo: string;
  status: ChapterStatus;
  createdAt: number;
  updatedAt: number;
}

export interface ChapterSnapshot {
  id: string;
  chapterId: string;
  workId: string;
  title: string;
  contentHtml: string;
  plainText: string;
  charCountWithSpace: number;
  note: string;
  isAuto: boolean;
  createdAt: number;
}

export interface Character {
  id: string;
  workId: string;
  name: string;
  alias: string;
  age: string;
  gender: string;
  raceOrJob: string;
  appearance: string;
  personality: string;
  speechStyle: string;
  catchphrase: string;
  backstory: string;
  abilities: string;
  weaknesses: string;
  goal: string;
  firstAppearanceChapterId?: string;
  status: CharacterStatus;
  secret: string;
  avatar?: string; // base64 data URL
  colorTag: string; // muted neutral / earth / charcoal tones
  sampleDialogues: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CharacterRelation {
  id: string;
  workId: string;
  sourceId: string;
  targetId: string;
  type: RelationType;
  label: string;
}

export interface WorldEntry {
  id: string;
  workId: string;
  category: WorldCategory;
  name: string;
  description: string;
  relatedCharacterIds: string[];
  relatedPlaces: string[];
  relatedChapterIds: string[];
  tags: string[];
  image?: string;
  timelineDate?: string; // for '사건/연표' sorting, e.g. '제국력 312년'
  timelineOrder?: number; // numeric sort order for timeline
  createdAt: number;
  updatedAt: number;
}

export interface PlotCard {
  id: string;
  workId: string;
  title: string;
  summary: string;
  stage: PlotStage;
  act: PlotAct;
  priority: PlotPriority;
  linkedChapterId?: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface Foreshadow {
  id: string;
  workId: string;
  title: string;
  description: string;
  plantedChapterId?: string;
  plannedPayoffChapterId?: string;
  resolved: boolean;
  resolvedChapterId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface IdeaNote {
  id: string;
  workId: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface DailyStat {
  date: string; // YYYY-MM-DD
  charsWritten: number;
  updatedAt: number;
}

export interface UserDictionaryWord {
  word: string;
  addedAt: number;
}

export interface AppSettings {
  id: string; // 'default'
  theme: ThemeMode;
  editorFont: EditorFont;
  fontSize: number; // 14..22
  lineHeight: number; // 1.4..2.0
  paragraphSpacing: number; // 0.4..1.6 (em)
  autoSaveMs: number; // default 2000
  dailyGoalChars: number; // default 5000
  spellcheckEnabled: boolean;
  spellcheckUseApi: boolean;
  aiEnabled: boolean;
  aiProvider: 'openrouter' | 'gemini';
  openRouterApiKey: string;
  openRouterModel: string;
  geminiApiKey: string;
  geminiModel: string;
  lastAutoBackupDate?: string; // YYYY-MM-DD
}

export interface SpellIssue {
  id: string;
  from: number; // ProseMirror pos or plainText offset
  to: number;
  textOffset: number;
  textLength: number;
  wrongText: string;
  type: 'spelling' | 'spacing' | 'particle';
  message: string;
  suggestions: string[];
  source: 'languagetool' | 'local';
}
