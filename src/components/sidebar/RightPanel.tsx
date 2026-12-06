import React, { useState } from 'react';
import { db } from '../../db/database';
import type {
  AppSettings,
  Chapter,
  Character,
  Foreshadow,
  SpellIssue,
  WorldEntry,
} from '../../types/models';
import { addWordToUserDictionary, checkKoreanSpelling } from '../../services/spellcheckService';
import { runAiAssist, type AiTaskType } from '../../services/aiService';

export type RightTab = 'characters' | 'world' | 'foreshadow' | 'memo' | 'spell' | 'ai';

interface Props {
  activeTab: RightTab;
  onChangeTab: (tab: RightTab) => void;
  chapter: Chapter | null;
  characters: Character[];
  worldEntries: WorldEntry[];
  foreshadows: Foreshadow[];
  spellIssues: SpellIssue[];
  settings: AppSettings;
  selectedText: string;
  onJumpToSpellOffset: (offset: number, length: number) => void;
  onUpdateSpellIssues: (issues: SpellIssue[]) => void;
  onInsertAiText: (text: string) => void;
  onOpenCharacterDetail: (charId: string) => void;
  onOpenWorldDetail: (worldId: string) => void;
  onOpenSettings: () => void;
}

export const RightPanel: React.FC<Props> = ({
  activeTab,
  onChangeTab,
  chapter,
  characters,
  worldEntries,
  foreshadows,
  spellIssues,
  settings,
  selectedText,
  onJumpToSpellOffset,
  onUpdateSpellIssues,
  onInsertAiText,
  onOpenCharacterDetail,
  onOpenWorldDetail,
  onOpenSettings,
}) => {
  const [filterText, setFilterText] = useState('');
  const [checkingFull, setCheckingFull] = useState(false);

  // AI states
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiError, setAiError] = useState('');

  const tabs: { id: RightTab; label: string }[] = [
    { id: 'characters', label: '캐릭터' },
    { id: 'world', label: '세계관' },
    { id: 'foreshadow', label: '복선' },
    { id: 'memo', label: '메모' },
    { id: 'spell', label: `맞춤법${spellIssues.length ? `(${spellIssues.length})` : ''}` },
    ...(settings.aiEnabled ? [{ id: 'ai' as const, label: 'AI' }] : []),
  ];

  const handleFullSpellcheck = async () => {
    if (!chapter) return;
    setCheckingFull(true);
    try {
      const raw = await checkKoreanSpelling(chapter.plainText, settings.spellcheckUseApi);
      const mapped: SpellIssue[] = raw.map((r) => ({ ...r, from: 0, to: 0 }));
      onUpdateSpellIssues(mapped);
    } finally {
      setCheckingFull(false);
    }
  };

  const handleRunAi = async (task: AiTaskType) => {
    if (!chapter) return;
    setAiLoading(true);
    setAiError('');
    try {
      const result = await runAiAssist({
        task,
        settings,
        chapterText: chapter.plainText,
        selectedText,
        characters,
        foreshadows,
      });
      setAiResult(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 호출 중 오류가 발생했습니다.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <aside
      className="w-72 lg:w-80 shrink-0 border-l flex flex-col min-h-0 text-xs"
      style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-line)' }}
    >
      {/* Tabs */}
      <div
        className="flex items-center border-b overflow-x-auto shrink-0"
        style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onChangeTab(t.id)}
              className="px-2.5 py-2 text-[11.5px] whitespace-nowrap cursor-pointer border-b-2 transition-colors"
              style={{
                borderBottomColor: active ? 'var(--accent)' : 'transparent',
                color: active ? 'var(--text-main)' : 'var(--text-muted)',
                fontWeight: active ? 600 : 400,
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {activeTab === 'characters' && (
          <>
            <input
              className="input-paper w-full"
              placeholder="캐릭터 빠른 검색…"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
            {characters
              .filter(
                (c) =>
                  !filterText.trim() ||
                  c.name.includes(filterText.trim()) ||
                  c.alias.includes(filterText.trim())
              )
              .map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 border rounded-[2px] space-y-1"
                  style={{ borderColor: 'var(--border-line)' }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: c.colorTag }}
                      />
                      <span className="font-semibold">{c.name}</span>
                      {c.alias && (
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          ({c.alias})
                        </span>
                      )}
                    </div>
                    <button
                      className="text-[11px] underline cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      onClick={() => onOpenCharacterDetail(c.id)}
                    >
                      상세
                    </button>
                  </div>
                  {c.speechStyle && (
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      말투: {c.speechStyle}
                    </div>
                  )}
                  {c.sampleDialogues[0] && (
                    <div
                      className="text-[11px] italic pl-2 border-l"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
                    >
                      “{c.sampleDialogues[0]}”
                    </div>
                  )}
                </div>
              ))}
          </>
        )}

        {activeTab === 'world' && (
          <>
            <input
              className="input-paper w-full"
              placeholder="세계관 항목 검색…"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
            {worldEntries
              .filter(
                (w) =>
                  !filterText.trim() ||
                  w.name.includes(filterText.trim()) ||
                  w.description.includes(filterText.trim())
              )
              .map((w) => (
                <div
                  key={w.id}
                  className="p-2.5 border rounded-[2px] space-y-1"
                  style={{ borderColor: 'var(--border-line)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{w.name}</span>
                    <button
                      className="text-[11px] underline cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      onClick={() => onOpenWorldDetail(w.id)}
                    >
                      열기
                    </button>
                  </div>
                  <div className="text-[10.5px]" style={{ color: 'var(--accent)' }}>
                    {w.category}
                  </div>
                  <p className="text-[11.5px] line-clamp-3 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {w.description}
                  </p>
                </div>
              ))}
          </>
        )}

        {activeTab === 'foreshadow' && (
          <div className="space-y-2">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              미회수 {foreshadows.filter((f) => !f.resolved).length}건 / 전체 {foreshadows.length}건
            </div>
            {foreshadows.map((f) => (
              <div
                key={f.id}
                className="p-2.5 border rounded-[2px] space-y-1.5"
                style={{
                  borderColor: 'var(--border-line)',
                  backgroundColor: f.resolved ? 'var(--bg-sidebar)' : 'var(--bg-paper)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`font-semibold ${f.resolved ? 'line-through opacity-65' : ''}`}>
                    {f.title}
                  </span>
                  <button
                    className="btn-white"
                    style={{ padding: '1px 6px', fontSize: '10.5px' }}
                    onClick={() => db.foreshadows.update(f.id, { resolved: !f.resolved, updatedAt: Date.now() })}
                  >
                    {f.resolved ? '복구' : '회수'}
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {f.description}
                </p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'memo' && (
          <div className="space-y-2">
            <div className="font-semibold">현재 회차 메모</div>
            {chapter ? (
              <>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {chapter.title}
                </div>
                <textarea
                  rows={14}
                  className="input-paper w-full leading-relaxed resize-y"
                  placeholder="장면 메모, 수정 포인트, 복선 체크사항을 적어두세요."
                  value={chapter.memo}
                  onChange={(e) =>
                    db.chapters.update(chapter.id, {
                      memo: e.target.value,
                      updatedAt: Date.now(),
                    })
                  }
                />
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)' }}>회차를 선택해 주세요.</div>
            )}
          </div>
        )}

        {activeTab === 'spell' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold">한글 맞춤법 검사</span>
              <button
                className="btn-black"
                onClick={handleFullSpellcheck}
                disabled={checkingFull || !chapter}
              >
                {checkingFull ? '검사 중…' : '전체 문서 검사'}
              </button>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              3단계 검사: LanguageTool API + 로컬 한국어 규칙 + 사용자 교정 사전 (오프라인 폴백 지원)
            </div>

            {spellIssues.length === 0 ? (
              <div
                className="p-3 border rounded-[2px] text-center"
                style={{ borderColor: 'var(--border-line)', color: 'var(--text-muted)' }}
              >
                발견된 맞춤법·띄어쓰기·조사 오류가 없습니다.
              </div>
            ) : (
              <div className="space-y-2">
                {spellIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className="p-2.5 border rounded-[2px] space-y-1 cursor-pointer"
                    style={{ borderColor: 'var(--border-line)' }}
                    onClick={() => onJumpToSpellOffset(issue.textOffset, issue.textLength)}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-[10.5px] px-1 border rounded-[2px]"
                        style={{
                          borderColor:
                            issue.type === 'spacing'
                              ? 'var(--spell-spacing)'
                              : issue.type === 'particle'
                              ? 'var(--spell-particle)'
                              : 'var(--spell-spelling)',
                          color:
                            issue.type === 'spacing'
                              ? 'var(--spell-spacing)'
                              : issue.type === 'particle'
                              ? 'var(--spell-particle)'
                              : 'var(--spell-spelling)',
                        }}
                      >
                        {issue.type === 'spacing'
                          ? '띄어쓰기'
                          : issue.type === 'particle'
                          ? '조사'
                          : '맞춤법'}
                      </span>
                      <button
                        className="text-[10.5px] underline"
                        style={{ color: 'var(--text-muted)' }}
                        onClick={async (e) => {
                          e.stopPropagation();
                          await addWordToUserDictionary(issue.wrongText);
                          handleFullSpellcheck();
                        }}
                      >
                        사전에 추가
                      </button>
                    </div>
                    <div className="font-medium">
                      <span className="line-through mr-1.5" style={{ color: 'var(--spell-spelling)' }}>
                        {issue.wrongText}
                      </span>
                      {issue.suggestions.length > 0 && (
                        <span style={{ color: 'var(--accent)' }}>
                          → {issue.suggestions.join(' / ')}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {issue.message}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">AI 집필 보조</span>
              <button className="text-[11px] underline" onClick={onOpenSettings}>
                API 설정
              </button>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              제안 결과는 원문에 자동 적용되지 않으며, 아래 [본문에 삽입]을 누를 때만 추가됩니다.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button className="btn-white" disabled={aiLoading} onClick={() => handleRunAi('continue')}>
                이어쓰기 제안
              </button>
              <button className="btn-white" disabled={aiLoading} onClick={() => handleRunAi('polish')}>
                문장 다듬기
              </button>
              <button className="btn-white" disabled={aiLoading} onClick={() => handleRunAi('tone_check')}>
                말투 일관성
              </button>
              <button className="btn-white" disabled={aiLoading} onClick={() => handleRunAi('foreshadow_summary')}>
                복선 요약
              </button>
            </div>

            {aiLoading && (
              <div className="p-3 border rounded-[2px] text-center" style={{ borderColor: 'var(--border-line)' }}>
                제안을 생성하는 중…
              </div>
            )}
            {aiError && (
              <div
                className="p-2.5 border rounded-[2px] text-[11.5px]"
                style={{ borderColor: 'var(--spell-spelling)', color: 'var(--spell-spelling)' }}
              >
                {aiError}
              </div>
            )}
            {aiResult && (
              <div className="p-3 border rounded-[2px] space-y-2" style={{ borderColor: 'var(--border-strong)' }}>
                <div className="whitespace-pre-wrap leading-relaxed text-[12.5px]">{aiResult}</div>
                <div className="flex gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-line)' }}>
                  <button
                    className="btn-black flex-1"
                    onClick={() => {
                      onInsertAiText(aiResult);
                      setAiResult('');
                    }}
                  >
                    본문에 삽입
                  </button>
                  <button className="btn-white" onClick={() => setAiResult('')}>
                    닫기
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
