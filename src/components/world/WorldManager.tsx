import React, { useMemo, useState } from 'react';
import { db } from '../../db/database';
import type { AppSettings, Chapter, Character, WorldCategory, WorldEntry } from '../../types/models';
import { WORLD_CATEGORIES } from '../../utils/templates';
import { extractWikiLinks, readFileAsDataURL, uid } from '../../utils/textUtils';
import { callAiRaw } from '../../services/aiService';
import { BulkWorldModal } from './BulkWorldModal';

interface Props {
  workId: string;
  entries: WorldEntry[];
  characters: Character[];
  chapters: Chapter[];
  settings: AppSettings;
  initialSelectedId?: string | null;
  onJumpToChapter: (chapterId: string) => void;
}

export const WorldManager: React.FC<Props> = ({
  workId,
  entries,
  characters,
  chapters,
  settings,
  initialSelectedId,
  onJumpToChapter,
}) => {
  const [subTab, setSubTab] = useState<'wiki' | 'timeline'>('wiki');
  const [categoryFilter, setCategoryFilter] = useState<WorldCategory | '전체'>('전체');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? entries[0]?.id ?? null
  );
  const [editMode, setEditMode] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiError, setAiError] = useState('');

  const handleRunWorldAi = async (promptText?: string) => {
    const q = (promptText ?? aiPrompt).trim();
    if (!selected || !q) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await callAiRaw(
        settings,
        '당신은 웹소설 세계관 설정 전문가입니다. 기존 설정과 모순되지 않게 구체적이고 실용적인 한국어 설정을 제안하세요.',
        `[현재 세계관 항목]\n카테고리: ${selected.category}\n제목: ${selected.name}\n내용:\n${selected.description}\n\n[사용자 요청]\n${q}`
      );
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 오류');
    } finally {
      setAiLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (categoryFilter !== '전체' && e.category !== categoryFilter) return false;
      if (
        q &&
        !e.name.toLowerCase().includes(q) &&
        !e.description.toLowerCase().includes(q) &&
        !e.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [entries, categoryFilter, search]);

  const selected = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? entries[0] ?? null,
    [entries, selectedId]
  );

  // Backlinks: other world entries & chapters linking to [[selected.name]]
  const backlinks = useMemo(() => {
    if (!selected) return { worldRefs: [] as WorldEntry[], chapterRefs: [] as Chapter[] };
    const token = `[[${selected.name}]]`;
    const worldRefs = entries.filter(
      (e) => e.id !== selected.id && e.description.includes(token)
    );
    const chapterRefs = chapters
      .filter((c) => c.plainText.includes(token) || c.plainText.includes(selected.name))
      .sort((a, b) => a.order - b.order);
    return { worldRefs, chapterRefs };
  }, [selected, entries, chapters]);

  const timelineEntries = useMemo(() => {
    return entries
      .filter((e) => e.category === '사건/연표' || Boolean(e.timelineDate))
      .sort((a, b) => (a.timelineOrder ?? 99999) - (b.timelineOrder ?? 99999));
  }, [entries]);

  const handleCreateEntry = async () => {
    const now = Date.now();
    const id = uid('world');
    const cat: WorldCategory = categoryFilter === '전체' ? '세계관 개요' : categoryFilter;
    await db.worldEntries.put({
      id,
      workId,
      category: cat,
      name: '새 설정 항목',
      description: '',
      relatedCharacterIds: [],
      relatedPlaces: [],
      relatedChapterIds: [],
      tags: [],
      timelineDate: cat === '사건/연표' ? '제국력 400년' : undefined,
      timelineOrder: cat === '사건/연표' ? 400 : undefined,
      createdAt: now,
      updatedAt: now,
    });
    setSelectedId(id);
    setEditMode(true);
    setSubTab('wiki');
  };

  const updateEntry = async (patch: Partial<WorldEntry>) => {
    if (!selected) return;
    await db.worldEntries.update(selected.id, { ...patch, updatedAt: Date.now() });
  };

  const handleDeleteEntry = async () => {
    if (!selected) return;
    if (!confirm(`‘${selected.name}’ 설정 항목을 삭제할까요?`)) return;
    await db.worldEntries.delete(selected.id);
    setSelectedId(null);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;
    const url = await readFileAsDataURL(file);
    await updateEntry({ image: url });
  };

  const renderDescriptionWithWikiLinks = (text: string) => {
    const parts = text.split(/(\[\[[^\[\]\n]{1,40}\]\])/g);
    return parts.map((part, idx) => {
      const m = part.match(/^\[\[(.+)\]\]$/);
      if (m) {
        const targetName = m[1].trim();
        const found = entries.find((e) => e.name === targetName);
        return (
          <button
            key={idx}
            type="button"
            onClick={() => {
              if (found) {
                setSelectedId(found.id);
                setEditMode(false);
              }
            }}
            className="underline cursor-pointer mx-0.5"
            style={{ color: found ? 'var(--accent)' : 'var(--text-muted)' }}
            title={found ? `${targetName} 항목으로 이동` : '아직 등록되지 않은 항목'}
          >
            {targetName}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0" style={{ backgroundColor: 'var(--bg-paper)' }}>
      {/* Sub-header */}
      <div
        className="flex items-center justify-between px-5 py-2 border-b text-xs"
        style={{ borderColor: 'var(--border-line)' }}
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold text-sm">세계관 위키</span>
          <div className="flex gap-1">
            <button
              className={subTab === 'wiki' ? 'btn-black' : 'btn-white'}
              onClick={() => setSubTab('wiki')}
            >
              설정 노트 ({entries.length})
            </button>
            <button
              className={subTab === 'timeline' ? 'btn-black' : 'btn-white'}
              onClick={() => setSubTab('timeline')}
            >
              사건 연표 ({timelineEntries.length})
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button className="btn-white" onClick={() => setBulkOpen(true)}>
            일괄 등록 (자동 분류)
          </button>
          <button className="btn-black" onClick={handleCreateEntry}>
            + 새 항목
          </button>
        </div>
      </div>

      {subTab === 'timeline' ? (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl mx-auto">
            <h2 className="text-sm font-semibold mb-4">사건 연표 (날짜순)</h2>
            {timelineEntries.length === 0 ? (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                ‘사건/연표’ 카테고리로 항목을 추가하면 시간순 타임라인으로 정리됩니다.
              </div>
            ) : (
              <div className="relative pl-6 border-l space-y-6" style={{ borderColor: 'var(--border-strong)' }}>
                {timelineEntries.map((ev) => (
                  <div key={ev.id} className="relative">
                    <span
                      className="absolute -left-[29px] top-1.5 w-2.5 h-2.5 rounded-full border"
                      style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--accent)' }}
                    />
                    <div className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                      {ev.timelineDate || `순서 ${ev.timelineOrder ?? '-'}`}
                    </div>
                    <button
                      className="text-sm font-semibold mt-0.5 hover:underline cursor-pointer text-left"
                      onClick={() => {
                        setSelectedId(ev.id);
                        setSubTab('wiki');
                        setEditMode(false);
                      }}
                    >
                      {ev.name}
                    </button>
                    <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {ev.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* Entry List */}
          <div
            className="w-60 shrink-0 border-r flex flex-col min-h-0"
            style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
          >
            <div className="p-2 border-b space-y-1.5" style={{ borderColor: 'var(--border-line)' }}>
              <input
                className="input-paper w-full"
                placeholder="설정 이름·태그 검색…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className="input-paper w-full"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as WorldCategory | '전체')}
              >
                <option value="전체">카테고리: 전체</option>
                {WORLD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 overflow-y-auto">
              {filtered.map((item) => {
                const active = selected?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setEditMode(false);
                    }}
                    className="px-3 py-2 border-b cursor-pointer"
                    style={{
                      borderColor: 'var(--border-line)',
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                    }}
                  >
                    <div className="text-xs font-medium truncate">{item.name}</div>
                    <div className="text-[11px] flex justify-between" style={{ color: 'var(--text-muted)' }}>
                      <span>{item.category}</span>
                      {item.timelineDate && <span>{item.timelineDate}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detail View / Edit */}
          <div className="flex-1 overflow-y-auto p-6">
            {selected ? (
              <div className="max-w-3xl space-y-4 text-xs">
                <div className="flex items-start justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-line)' }}>
                  <div>
                    <div className="text-[11px] mb-0.5" style={{ color: 'var(--accent)' }}>
                      {selected.category}
                      {selected.timelineDate ? ` · ${selected.timelineDate}` : ''}
                    </div>
                    <h2 className="text-lg font-bold">{selected.name}</h2>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      className={aiOpen ? 'btn-black' : 'btn-gray'}
                      onClick={() => setAiOpen((v) => !v)}
                    >
                      AI 도우미
                    </button>
                    <button
                      className={editMode ? 'btn-black' : 'btn-white'}
                      onClick={() => setEditMode((v) => !v)}
                    >
                      {editMode ? '보기 모드' : '편집'}
                    </button>
                    <button className="btn-white" onClick={handleDeleteEntry}>
                      삭제
                    </button>
                  </div>
                </div>

                {aiOpen && (
                  <div
                    className="p-3 border rounded-[2px] space-y-2"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-sidebar)' }}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <input
                        className="input-paper flex-1 min-w-[200px]"
                        placeholder="이 설정에 대해 AI에게 요청하세요 (예: 약점과 제약 조건을 보강해 줘)"
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleRunWorldAi()}
                      />
                      <button className="btn-black" disabled={aiLoading} onClick={() => handleRunWorldAi()}>
                        {aiLoading ? '생성 중…' : '실행'}
                      </button>
                      <button
                        className="btn-white"
                        disabled={aiLoading}
                        onClick={() => handleRunWorldAi('이 설정의 세부 규칙, 예외 사항, 소설 속 갈등 활용 포인트를 보강해 줘.')}
                      >
                        설정 보강
                      </button>
                    </div>
                    {aiError && <div style={{ color: 'var(--spell-spelling)' }}>{aiError}</div>}
                    {aiResult && (
                      <div className="p-2.5 border rounded-[2px] space-y-2" style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}>
                        <div className="whitespace-pre-wrap leading-relaxed">{aiResult}</div>
                        <div className="flex gap-1.5">
                          <button
                            className="btn-black"
                            onClick={() => {
                              updateEntry({
                                description: `${selected.description}\n\n${aiResult}`.trim(),
                              });
                              setAiResult('');
                            }}
                          >
                            설명에 추가
                          </button>
                          <button className="btn-white" onClick={() => setAiResult('')}>닫기</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {editMode ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>항목 이름</label>
                        <input
                          className="input-paper w-full"
                          value={selected.name}
                          onChange={(e) => updateEntry({ name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>카테고리</label>
                        <select
                          className="input-paper w-full"
                          value={selected.category}
                          onChange={(e) => updateEntry({ category: e.target.value as WorldCategory })}
                        >
                          {WORLD_CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>연표 날짜 (선택)</label>
                        <input
                          className="input-paper w-full"
                          placeholder="예: 제국력 412년"
                          value={selected.timelineDate ?? ''}
                          onChange={(e) => updateEntry({ timelineDate: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>연표 정렬 숫자</label>
                        <input
                          type="number"
                          className="input-paper w-full"
                          placeholder="예: 412"
                          value={selected.timelineOrder ?? ''}
                          onChange={(e) =>
                            updateEntry({
                              timelineOrder: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>
                        설명 ([[다른 항목 이름]]으로 위키 링크 연결)
                      </label>
                      <textarea
                        rows={7}
                        className="input-paper w-full leading-relaxed"
                        value={selected.description}
                        onChange={(e) => updateEntry({ description: e.target.value })}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>태그 (쉼표 구분)</label>
                        <input
                          className="input-paper w-full"
                          value={selected.tags.join(', ')}
                          onChange={(e) =>
                            updateEntry({
                              tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>관련 장소 (쉼표 구분)</label>
                        <input
                          className="input-paper w-full"
                          value={selected.relatedPlaces.join(', ')}
                          onChange={(e) =>
                            updateEntry({
                              relatedPlaces: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            })
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>참고 이미지 첨부</label>
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="text-xs" />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {selected.image && (
                      <img
                        src={selected.image}
                        alt={selected.name}
                        className="max-h-56 border rounded-[2px] object-contain"
                        style={{ borderColor: 'var(--border-line)' }}
                      />
                    )}
                    <div
                      className="whitespace-pre-wrap leading-7 text-[14px]"
                      style={{ fontFamily: "'Noto Serif KR', serif" }}
                    >
                      {selected.description
                        ? renderDescriptionWithWikiLinks(selected.description)
                        : '설명이 비어 있습니다. 우측 상단 [편집]을 눌러 내용을 작성해 주세요.'}
                    </div>

                    {selected.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selected.tags.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 border rounded-[2px] text-[11px]"
                            style={{ borderColor: 'var(--border-line)', color: 'var(--text-muted)' }}
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Outgoing links */}
                    {extractWikiLinks(selected.description).length > 0 && (
                      <div className="pt-3 border-t" style={{ borderColor: 'var(--border-line)' }}>
                        <div className="font-semibold mb-1.5">연결된 설정</div>
                        <div className="flex flex-wrap gap-1.5">
                          {extractWikiLinks(selected.description).map((linkName) => {
                            const target = entries.find((e) => e.name === linkName);
                            return (
                              <button
                                key={linkName}
                                className="btn-white"
                                onClick={() => target && setSelectedId(target.id)}
                                disabled={!target}
                              >
                                [[{linkName}]]
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Backlinks */}
                    <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-line)' }}>
                      <div className="font-semibold">역링크 (이 항목을 참조하는 곳)</div>
                      <div className="space-y-1.5">
                        {backlinks.worldRefs.length === 0 && backlinks.chapterRefs.length === 0 ? (
                          <div className="text-[11.5px]" style={{ color: 'var(--text-subtle)' }}>
                            아직 이 항목을 참조하는 설정이나 회차가 없습니다.
                          </div>
                        ) : (
                          <>
                            {backlinks.worldRefs.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>세계관:</span>
                                {backlinks.worldRefs.map((w) => (
                                  <button key={w.id} className="btn-gray" onClick={() => setSelectedId(w.id)}>
                                    {w.name}
                                  </button>
                                ))}
                              </div>
                            )}
                            {backlinks.chapterRefs.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>회차 원고:</span>
                                {backlinks.chapterRefs.map((ch) => (
                                  <button key={ch.id} className="btn-white" onClick={() => onJumpToChapter(ch.id)}>
                                    {ch.title}
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Related characters */}
                    {selected.relatedCharacterIds.length > 0 && (
                      <div className="pt-3 border-t" style={{ borderColor: 'var(--border-line)' }}>
                        <div className="font-semibold mb-1.5">관련 캐릭터</div>
                        <div className="flex flex-wrap gap-1.5">
                          {selected.relatedCharacterIds.map((cid) => {
                            const c = characters.find((x) => x.id === cid);
                            if (!c) return null;
                            return (
                              <span
                                key={cid}
                                className="px-2 py-0.5 border rounded-[2px] text-[11.5px]"
                                style={{ borderColor: 'var(--border-line)' }}
                              >
                                {c.name}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                항목을 선택하거나 새로 만들어 주세요.
              </div>
            )}
          </div>
        </div>
      )}

      {bulkOpen && (
        <BulkWorldModal
          workId={workId}
          existingNames={entries.map((e) => e.name)}
          settings={settings}
          onImported={() => {
            setSubTab('wiki');
            setCategoryFilter('전체');
          }}
          onClose={() => setBulkOpen(false)}
        />
      )}
    </div>
  );
};
