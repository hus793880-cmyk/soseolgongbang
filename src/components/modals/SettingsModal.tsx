import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import type { AppSettings, EditorFont, ThemeMode } from '../../types/models';
import { EDITOR_FONTS } from '../../utils/templates';

interface Props {
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({ settings, onUpdate, onClose }) => {
  const dictWords = useLiveQuery(() => db.userDictionary.toArray(), []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(26, 26, 26, 0.35)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto border rounded-[2px] text-xs"
        style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-line)' }}>
          <span className="font-semibold text-sm">환경 설정</span>
          <button className="btn-white" onClick={onClose}>닫기</button>
        </div>

        <div className="p-4 space-y-5">
          {/* Theme & Typography */}
          <section className="space-y-2.5">
            <div className="font-semibold">화면 및 서식</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>화면 테마</label>
                <select
                  className="input-paper w-full"
                  value={settings.theme}
                  onChange={(e) => onUpdate({ theme: e.target.value as ThemeMode })}
                >
                  <option value="paper">종이모드 (#FAF9F6 기본)</option>
                  <option value="light">라이트모드</option>
                  <option value="dark">다크모드</option>
                </select>
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>본문 글꼴</label>
                <select
                  className="input-paper w-full"
                  value={settings.editorFont}
                  onChange={(e) => onUpdate({ editorFont: e.target.value as EditorFont })}
                >
                  {EDITOR_FONTS.map((f) => (
                    <option key={f.value} value={f.value}>{f.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>
                  자동 저장 간격 (초)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  className="input-paper w-full"
                  value={Math.round(settings.autoSaveMs / 1000)}
                  onChange={(e) => onUpdate({ autoSaveMs: Math.max(1, Number(e.target.value)) * 1000 })}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>
                  일일 목표 글자수
                </label>
                <input
                  type="number"
                  min={500}
                  step={500}
                  className="input-paper w-full"
                  value={settings.dailyGoalChars}
                  onChange={(e) => onUpdate({ dailyGoalChars: Math.max(100, Number(e.target.value)) })}
                />
              </div>
            </div>
          </section>

          {/* Spellcheck */}
          <section className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border-line)' }}>
            <div className="font-semibold">한글 맞춤법 검사</div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.spellcheckEnabled}
                onChange={(e) => onUpdate({ spellcheckEnabled: e.target.checked })}
              />
              <span>실시간 한글 맞춤법 검사 활성화 (800ms 디바운스)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.spellcheckUseApi}
                onChange={(e) => onUpdate({ spellcheckUseApi: e.target.checked })}
              />
              <span>LanguageTool 한국어 API 연동 사용 (오프라인 시 로컬 규칙으로 자동 폴백)</span>
            </label>

            {dictWords && dictWords.length > 0 && (
              <div className="pt-1">
                <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  사용자 교정 사전 ({dictWords.length}단어)
                </div>
                <div className="flex flex-wrap gap-1">
                  {dictWords.map((w) => (
                    <span
                      key={w.word}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 border rounded-[2px]"
                      style={{ borderColor: 'var(--border-line)' }}
                    >
                      {w.word}
                      <button
                        className="cursor-pointer"
                        onClick={() => db.userDictionary.delete(w.word)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* AI Assist (Optional) */}
          <section className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border-line)' }}>
            <div className="flex items-center justify-between">
              <span className="font-semibold">AI 집필 보조 (선택 기능)</span>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.aiEnabled}
                  onChange={(e) => onUpdate({ aiEnabled: e.target.checked })}
                />
                <span>사용하기</span>
              </label>
            </div>
            {settings.aiEnabled && (
              <div className="space-y-2.5 p-3 border rounded-[2px]" style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}>
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>AI 제공자</label>
                  <select
                    className="input-paper w-full"
                    value={settings.aiProvider}
                    onChange={(e) => onUpdate({ aiProvider: e.target.value as 'openrouter' | 'gemini' })}
                  >
                    <option value="gemini">Google Gemini API</option>
                    <option value="openrouter">OpenRouter API</option>
                  </select>
                </div>
                {settings.aiProvider === 'gemini' ? (
                  <>
                    <div>
                      <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>Gemini API 키 (로컬 브라우저에만 저장)</label>
                      <input
                        type="password"
                        className="input-paper w-full"
                        placeholder="AIza..."
                        value={settings.geminiApiKey}
                        onChange={(e) => onUpdate({ geminiApiKey: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>
                        모델명 (404 시 최신 Gemini 모델 자동 연결)
                      </label>
                      <input
                        className="input-paper w-full"
                        placeholder="gemini-2.5-flash"
                        value={settings.geminiModel}
                        onChange={(e) => onUpdate({ geminiModel: e.target.value })}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>OpenRouter API 키</label>
                      <input
                        type="password"
                        className="input-paper w-full"
                        placeholder="sk-or-..."
                        value={settings.openRouterApiKey}
                        onChange={(e) => onUpdate({ openRouterApiKey: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>모델명</label>
                      <input
                        className="input-paper w-full"
                        value={settings.openRouterModel}
                        onChange={(e) => onUpdate({ openRouterModel: e.target.value })}
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
