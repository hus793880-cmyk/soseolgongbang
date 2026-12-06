import Dexie, { type EntityTable } from 'dexie';
import type {
  Work,
  Chapter,
  ChapterSnapshot,
  Character,
  CharacterRelation,
  WorldEntry,
  PlotCard,
  Foreshadow,
  IdeaNote,
  DailyStat,
  UserDictionaryWord,
  AppSettings,
} from '../types/models';

export class SoseolGongbangDB extends Dexie {
  works!: EntityTable<Work, 'id'>;
  chapters!: EntityTable<Chapter, 'id'>;
  snapshots!: EntityTable<ChapterSnapshot, 'id'>;
  characters!: EntityTable<Character, 'id'>;
  relations!: EntityTable<CharacterRelation, 'id'>;
  worldEntries!: EntityTable<WorldEntry, 'id'>;
  plotCards!: EntityTable<PlotCard, 'id'>;
  foreshadows!: EntityTable<Foreshadow, 'id'>;
  ideas!: EntityTable<IdeaNote, 'id'>;
  dailyStats!: EntityTable<DailyStat, 'date'>;
  userDictionary!: EntityTable<UserDictionaryWord, 'word'>;
  settings!: EntityTable<AppSettings, 'id'>;

  constructor() {
    super('SoseolGongbangDB');
    this.version(1).stores({
      works: 'id, title, genre, updatedAt',
      chapters: 'id, workId, order, status, updatedAt',
      snapshots: 'id, chapterId, workId, createdAt',
      characters: 'id, workId, name, status, updatedAt',
      relations: 'id, workId, sourceId, targetId',
      worldEntries: 'id, workId, category, name, timelineOrder, updatedAt',
      plotCards: 'id, workId, stage, act, order, linkedChapterId',
      foreshadows: 'id, workId, resolved, plantedChapterId',
      ideas: 'id, workId, updatedAt',
      dailyStats: 'date',
      userDictionary: 'word',
      settings: 'id',
    });
  }
}

export const db = new SoseolGongbangDB();

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  theme: 'paper',
  editorFont: 'Noto Serif KR',
  fontSize: 17,
  lineHeight: 1.8,
  paragraphSpacing: 0.9,
  autoSaveMs: 2000,
  dailyGoalChars: 5000,
  spellcheckEnabled: true,
  spellcheckUseApi: true,
  aiEnabled: false,
  aiProvider: 'gemini',
  openRouterApiKey: '',
  openRouterModel: 'google/gemini-2.5-flash',
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
};

export async function ensureDefaultSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('default');
  if (existing) {
    // Auto-migrate deprecated gemini-2.0-flash / old default
    if (
      !existing.geminiModel ||
      existing.geminiModel === 'gemini-2.0-flash' ||
      existing.geminiModel === 'gemini-2.5-flash'
    ) {
      const updated = { ...existing, geminiModel: 'gemini-3.8-flash' };
      await db.settings.put(updated);
      return updated;
    }
    return existing;
  }
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function recordDailyChars(delta: number): Promise<void> {
  if (delta <= 0) return;
  const today = getTodayKey();
  const existing = await db.dailyStats.get(today);
  if (existing) {
    await db.dailyStats.update(today, {
      charsWritten: existing.charsWritten + delta,
      updatedAt: Date.now(),
    });
  } else {
    await db.dailyStats.put({
      date: today,
      charsWritten: delta,
      updatedAt: Date.now(),
    });
  }
}
