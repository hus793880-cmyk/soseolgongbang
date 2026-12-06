import React, { useMemo, useState } from 'react';
import { db } from '../../db/database';
import type {
  AppSettings,
  Chapter,
  Character,
  CharacterRelation,
  CharacterStatus,
  RelationType,
} from '../../types/models';
import { CHARACTER_STATUSES, MUTED_COLOR_TAGS, RELATION_TYPES } from '../../utils/templates';
import { isCharacterMentioned, readFileAsDataURL, uid } from '../../utils/textUtils';
import { aiAnalyzeCharacterRelations, aiAssistCharacter } from '../../services/aiService';
import { BulkCharacterModal } from './BulkCharacterModal';

interface Props {
  workId: string;
  characters: Character[];
  relations: CharacterRelation[];
  chapters: Chapter[];
  settings: AppSettings;
  initialSelectedId?: string | null;
  onJumpToChapter: (chapterId: string) => void;
}

export const CharacterManager: React.FC<Props> = ({
  workId,
  characters,
  relations,
  chapters,
  settings,
  initialSelectedId,
  onJumpToChapter,
}) => {
  const [subTab, setSubTab] = useState<'profile' | 'graph'>('profile');
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? characters[0]?.id ?? null
  );
  const [search, setSearch] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);

  // Relation creation form
  const [relSource, setRelSource] = useState('');
  const [relTarget, setRelTarget] = useState('');
  const [relType, setRelType] = useState<RelationType>('우호');
  const [relLabel, setRelLabel] = useState('');

  // AI states (Relation graph + Profile helper)
  const [aiRelPrompt, setAiRelPrompt] = useState('');
  const [aiRelLoading, setAiRelLoading] = useState(false);
  const [aiRelMsg, setAiRelMsg] = useState('');
  const [aiCharOpen, setAiCharOpen] = useState(false);
  const [aiCharPrompt, setAiCharPrompt] = useState('');
  const [aiCharLoading, setAiCharLoading] = useState(false);
  const [aiCharResult, setAiCharResult] = useState('');
  const [aiCharError, setAiCharError] = useState('');

  const handleAiGenerateRelations = async () => {
    if (characters.length < 2) {
      setAiRelMsg('관계도를 분석하려면 캐릭터가 2명 이상 필요합니다.');
      return;
    }
    setAiRelLoading(true);
    setAiRelMsg('');
    try {
      const suggestions = await aiAnalyzeCharacterRelations({
        settings,
        characters,
        customInstruction: aiRelPrompt,
      });
      const nameToId = new Map(characters.map((c) => [c.name.trim(), c.id]));
      const existingPairs = new Set(
        relations.map((r) => [r.sourceId, r.targetId].sort().join('::'))
      );
      const toInsert: CharacterRelation[] = [];
      for (const s of suggestions) {
        const sid = nameToId.get(s.sourceName);
        const tid = nameToId.get(s.targetName);
        if (!sid || !tid || sid === tid) continue;
        const pairKey = [sid, tid].sort().join('::');
        if (existingPairs.has(pairKey)) continue;
        existingPairs.add(pairKey);
        toInsert.push({
          id: uid('rel'),
          workId,
          sourceId: sid,
          targetId: tid,
          type: s.type,
          label: s.label,
        });
      }
      if (toInsert.length > 0) {
        await db.relations.bulkPut(toInsert);
        setAiRelMsg(`AI가 캐릭터 성격을 분석해 ${toInsert.length}개의 관계를 자동 연결했습니다.`);
      } else {
        setAiRelMsg('추가할 새로운 관계가 없거나 이미 모두 연결되어 있습니다.');
      }
    } catch (err) {
      setAiRelMsg(err instanceof Error ? err.message : 'AI 관계도 분석 오류');
    } finally {
      setAiRelLoading(false);
    }
  };

  const handleAiAssistChar = async (promptText?: string) => {
    const q = (promptText ?? aiCharPrompt).trim();
    if (!selected || !q) return;
    setAiCharLoading(true);
    setAiCharError('');
    try {
      const res = await aiAssistCharacter({ settings, character: selected, prompt: q });
      setAiCharResult(res);
    } catch (err) {
      setAiCharError(err instanceof Error ? err.message : 'AI 오류');
    } finally {
      setAiCharLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.alias.toLowerCase().includes(q) ||
        c.raceOrJob.toLowerCase().includes(q)
    );
  }, [characters, search]);

  const selected = useMemo(
    () => characters.find((c) => c.id === selectedId) ?? characters[0] ?? null,
    [characters, selectedId]
  );

  const appearedChapters = useMemo(() => {
    if (!selected) return [];
    return chapters
      .filter((ch) => isCharacterMentioned(ch.plainText, selected.name))
      .sort((a, b) => a.order - b.order);
  }, [selected, chapters]);

  const handleCreateCharacter = async () => {
    const now = Date.now();
    const id = uid('char');
    await db.characters.put({
      id,
      workId,
      name: '새 캐릭터',
      alias: '',
      age: '',
      gender: '',
      raceOrJob: '',
      appearance: '',
      personality: '',
      speechStyle: '',
      catchphrase: '',
      backstory: '',
      abilities: '',
      weaknesses: '',
      goal: '',
      status: '생존',
      secret: '',
      colorTag: MUTED_COLOR_TAGS[0].value,
      sampleDialogues: ['', '', ''],
      createdAt: now,
      updatedAt: now,
    });
    setSelectedId(id);
    setSubTab('profile');
  };

  const updateChar = async (patch: Partial<Character>) => {
    if (!selected) return;
    await db.characters.update(selected.id, { ...patch, updatedAt: Date.now() });
  };

  const handleDeleteChar = async () => {
    if (!selected) return;
    if (!confirm(`‘${selected.name}’ 캐릭터를 삭제할까요?`)) return;
    await db.characters.delete(selected.id);
    const rels = relations.filter((r) => r.sourceId === selected.id || r.targetId === selected.id);
    await db.relations.bulkDelete(rels.map((r) => r.id));
    setSelectedId(null);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;
    const url = await readFileAsDataURL(file);
    await updateChar({ avatar: url });
  };

  const handleAddRelation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relSource || !relTarget || relSource === relTarget) return;
    await db.relations.put({
      id: uid('rel'),
      workId,
      sourceId: relSource,
      targetId: relTarget,
      type: relType,
      label: relLabel.trim() || relType,
    });
    setRelLabel('');
  };

  const handleDeleteRelation = async (id: string) => {
    await db.relations.delete(id);
  };

  // Compute circular coordinates for relation graph
  const graphNodes = useMemo(() => {
    const cx = 320;
    const cy = 220;
    const r = Math.min(165, Math.max(95, characters.length * 24));
    return characters.map((c, i) => {
      const angle = (i / Math.max(1, characters.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        char: c,
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
      };
    });
  }, [characters]);

  const nodeMap = useMemo(() => new Map(graphNodes.map((n) => [n.char.id, n])), [graphNodes]);

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0" style={{ backgroundColor: 'var(--bg-paper)' }}>
      {/* Sub-header */}
      <div
        className="flex items-center justify-between px-5 py-2 border-b text-xs"
        style={{ borderColor: 'var(--border-line)' }}
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold text-sm">캐릭터 관리</span>
          <div className="flex gap-1">
            <button
              className={subTab === 'profile' ? 'btn-black' : 'btn-white'}
              onClick={() => setSubTab('profile')}
            >
              프로필 ({characters.length})
            </button>
            <button
              className={subTab === 'graph' ? 'btn-black' : 'btn-white'}
              onClick={() => setSubTab('graph')}
            >
              관계도 ({relations.length})
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button className="btn-white" onClick={() => setBulkOpen(true)}>
            일괄 등록
          </button>
          <button className="btn-black" onClick={handleCreateCharacter}>
            + 새 캐릭터
          </button>
        </div>
      </div>

      {subTab === 'graph' ? (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-auto">
          {/* SVG Relationship Graph */}
          <div className="flex-1 flex flex-col items-center justify-center p-4 min-h-[420px]">
            {characters.length < 2 ? (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                관계도를 그리려면 캐릭터를 2명 이상 등록해 주세요.
              </div>
            ) : (
              <svg viewBox="0 0 640 440" className="w-full max-w-2xl h-auto border rounded-[2px]" style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}>
                {/* Edges */}
                {relations.map((rel) => {
                  const s = nodeMap.get(rel.sourceId);
                  const t = nodeMap.get(rel.targetId);
                  if (!s || !t) return null;
                  const mx = (s.x + t.x) / 2;
                  const my = (s.y + t.y) / 2;
                  const isHostile = rel.type === '적대' || rel.type === '라이벌';
                  return (
                    <g key={rel.id}>
                      <line
                        x1={s.x}
                        y1={s.y}
                        x2={t.x}
                        y2={t.y}
                        stroke={isHostile ? '#7A3E36' : '#8C8880'}
                        strokeWidth={1.3}
                        strokeDasharray={isHostile ? '4 3' : undefined}
                      />
                      <rect
                        x={mx - 36}
                        y={my - 9}
                        width={72}
                        height={18}
                        rx={2}
                        fill="var(--bg-paper)"
                        stroke="var(--border-line)"
                      />
                      <text
                        x={mx}
                        y={my + 3}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--text-muted)"
                      >
                        {rel.type}
                      </text>
                    </g>
                  );
                })}

                {/* Nodes */}
                {graphNodes.map(({ char, x, y }) => (
                  <g
                    key={char.id}
                    className="cursor-pointer"
                    onClick={() => {
                      setSelectedId(char.id);
                      setSubTab('profile');
                    }}
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={28}
                      fill="var(--bg-sidebar)"
                      stroke={char.colorTag || '#1A1A1A'}
                      strokeWidth={2}
                    />
                    <text
                      x={x}
                      y={y + 1}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="600"
                      fill="var(--text-main)"
                    >
                      {char.name.slice(0, 4)}
                    </text>
                    <text
                      x={x}
                      y={y + 15}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="var(--text-muted)"
                    >
                      {char.status}
                    </text>
                  </g>
                ))}
              </svg>
            )}
            <p className="mt-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              캐릭터 원을 클릭하면 상세 프로필로 이동합니다.
            </p>
          </div>

          {/* Relation list & form */}
          <div
            className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l p-4 space-y-3 overflow-y-auto text-xs"
            style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
          >
            {/* AI Auto Relation Builder */}
            <div className="p-2.5 border rounded-[2px] space-y-2" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-paper)' }}>
              <div className="font-semibold">AI 관계도 자동 분석</div>
              <input
                className="input-paper w-full"
                placeholder="추가 지시 (예: 적대·협력 구도 중심으로)"
                value={aiRelPrompt}
                onChange={(e) => setAiRelPrompt(e.target.value)}
              />
              <button
                type="button"
                className="btn-black w-full"
                disabled={aiRelLoading}
                onClick={handleAiGenerateRelations}
              >
                {aiRelLoading ? '성격·배경 분석 중…' : 'AI로 관계도 자동 그리기'}
              </button>
              {aiRelMsg && (
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {aiRelMsg}
                </div>
              )}
            </div>

            <div className="font-semibold pt-1">수동 관계 추가</div>
            <form onSubmit={handleAddRelation} className="space-y-2">
              <select className="input-paper w-full" value={relSource} onChange={(e) => setRelSource(e.target.value)}>
                <option value="">인물 A 선택</option>
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select className="input-paper w-full" value={relTarget} onChange={(e) => setRelTarget(e.target.value)}>
                <option value="">인물 B 선택</option>
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select className="input-paper w-full" value={relType} onChange={(e) => setRelType(e.target.value as RelationType)}>
                {RELATION_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <input
                className="input-paper w-full"
                placeholder="관계 설명 (예: 서고의 스승과 제자)"
                value={relLabel}
                onChange={(e) => setRelLabel(e.target.value)}
              />
              <button type="submit" className="btn-black w-full">관계 연결</button>
            </form>

            <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-line)' }}>
              <div className="font-semibold">등록된 관계</div>
              {relations.map((r) => {
                const sName = characters.find((c) => c.id === r.sourceId)?.name ?? '?';
                const tName = characters.find((c) => c.id === r.targetId)?.name ?? '?';
                return (
                  <div
                    key={r.id}
                    className="p-2 border rounded-[2px] flex items-center justify-between"
                    style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}
                  >
                    <div>
                      <div className="font-medium">{sName} ↔ {tName}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        [{r.type}] {r.label}
                      </div>
                    </div>
                    <button className="text-[11px] underline" onClick={() => handleDeleteRelation(r.id)}>
                      삭제
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* Character List */}
          <div
            className="w-56 shrink-0 border-r flex flex-col min-h-0"
            style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
          >
            <div className="p-2 border-b" style={{ borderColor: 'var(--border-line)' }}>
              <input
                className="input-paper w-full"
                placeholder="캐릭터 검색…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex-1 overflow-y-auto">
              {filtered.map((c) => {
                const active = selected?.id === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className="px-3 py-2.5 border-b cursor-pointer flex items-center gap-2.5"
                    style={{
                      borderColor: 'var(--border-line)',
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: c.colorTag }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{c.name}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {c.alias || c.raceOrJob || c.status}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Character Detail Form */}
          <div className="flex-1 overflow-y-auto p-6">
            {selected ? (
              <div className="max-w-3xl space-y-5 text-xs">
                {/* Header & Avatar */}
                <div className="flex items-start gap-4 pb-4 border-b" style={{ borderColor: 'var(--border-line)' }}>
                  <div>
                    <div
                      className="w-20 h-20 border rounded-[2px] flex items-center justify-center overflow-hidden mb-1.5"
                      style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
                    >
                      {selected.avatar ? (
                        <img src={selected.avatar} alt={selected.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-lg font-serif" style={{ color: 'var(--text-muted)' }}>
                          {selected.name.slice(0, 1)}
                        </span>
                      )}
                    </div>
                    <label className="btn-white block text-center cursor-pointer" style={{ padding: '2px 4px', fontSize: '11px' }}>
                      이미지
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                    </label>
                  </div>

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label="이름">
                      <input
                        className="input-paper w-full font-semibold"
                        value={selected.name}
                        onChange={(e) => updateChar({ name: e.target.value })}
                      />
                    </Field>
                    <Field label="별명 / 이명">
                      <input
                        className="input-paper w-full"
                        value={selected.alias}
                        onChange={(e) => updateChar({ alias: e.target.value })}
                      />
                    </Field>
                    <Field label="현재 상태">
                      <select
                        className="input-paper w-full"
                        value={selected.status}
                        onChange={(e) => updateChar({ status: e.target.value as CharacterStatus })}
                      >
                        {CHARACTER_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="색상 태그">
                      <div className="flex items-center gap-1.5 pt-1">
                        {MUTED_COLOR_TAGS.map((tag) => (
                          <button
                            key={tag.value}
                            type="button"
                            onClick={() => updateChar({ colorTag: tag.value })}
                            className="w-5 h-5 rounded-[2px] border cursor-pointer"
                            style={{
                              backgroundColor: tag.value,
                              borderColor: selected.colorTag === tag.value ? 'var(--text-main)' : 'transparent',
                              outline: selected.colorTag === tag.value ? '1px solid var(--text-main)' : 'none',
                            }}
                            title={tag.label}
                          />
                        ))}
                      </div>
                    </Field>
                  </div>

                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      className={aiCharOpen ? 'btn-black' : 'btn-gray'}
                      onClick={() => setAiCharOpen((v) => !v)}
                    >
                      AI 도우미
                    </button>
                    <button className="btn-white" onClick={handleDeleteChar}>
                      삭제
                    </button>
                  </div>
                </div>

                {aiCharOpen && (
                  <div
                    className="p-3 border rounded-[2px] space-y-2"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-sidebar)' }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        className="input-paper flex-1 min-w-[180px]"
                        placeholder="이 캐릭터에 대해 AI에게 요청하세요 (예: 말투 예시 대사 5개 써줘)"
                        value={aiCharPrompt}
                        onChange={(e) => setAiCharPrompt(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAiAssistChar()}
                      />
                      <button className="btn-black" disabled={aiCharLoading} onClick={() => handleAiAssistChar()}>
                        {aiCharLoading ? '생성 중…' : '실행'}
                      </button>
                      <button
                        className="btn-white"
                        disabled={aiCharLoading}
                        onClick={() => handleAiAssistChar('이 캐릭터의 성격과 말투에 딱 맞는 예시 대사 5개를 번호 없이 줄바꿈으로 제안해 줘.')}
                      >
                        예시 대사 5종
                      </button>
                      <button
                        className="btn-white"
                        disabled={aiCharLoading}
                        onClick={() => handleAiAssistChar('비어 있는 설정(외모, 약점, 비밀 설정 등)을 캐릭터 성격에 맞게 입체적으로 채워줘.')}
                      >
                        빈 설정 제안
                      </button>
                    </div>
                    {aiCharError && <div style={{ color: 'var(--spell-spelling)' }}>{aiCharError}</div>}
                    {aiCharResult && (
                      <div className="p-2.5 border rounded-[2px] space-y-2" style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}>
                        <div className="whitespace-pre-wrap leading-relaxed">{aiCharResult}</div>
                        <div className="flex gap-1.5">
                          <button
                            className="btn-gray"
                            onClick={() => navigator.clipboard?.writeText(aiCharResult)}
                          >
                            복사
                          </button>
                          <button className="btn-white" onClick={() => setAiCharResult('')}>
                            닫기
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Basic attributes */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Field label="나이">
                    <input className="input-paper w-full" value={selected.age} onChange={(e) => updateChar({ age: e.target.value })} />
                  </Field>
                  <Field label="성별">
                    <input className="input-paper w-full" value={selected.gender} onChange={(e) => updateChar({ gender: e.target.value })} />
                  </Field>
                  <Field label="종족 / 직업">
                    <input className="input-paper w-full" value={selected.raceOrJob} onChange={(e) => updateChar({ raceOrJob: e.target.value })} />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="외모">
                    <textarea rows={2} className="input-paper w-full" value={selected.appearance} onChange={(e) => updateChar({ appearance: e.target.value })} />
                  </Field>
                  <Field label="성격">
                    <textarea rows={2} className="input-paper w-full" value={selected.personality} onChange={(e) => updateChar({ personality: e.target.value })} />
                  </Field>
                  <Field label="말투">
                    <textarea rows={2} className="input-paper w-full" value={selected.speechStyle} onChange={(e) => updateChar({ speechStyle: e.target.value })} />
                  </Field>
                  <Field label="말버릇">
                    <textarea rows={2} className="input-paper w-full" value={selected.catchphrase} onChange={(e) => updateChar({ catchphrase: e.target.value })} />
                  </Field>
                  <Field label="능력 / 스킬">
                    <textarea rows={2} className="input-paper w-full" value={selected.abilities} onChange={(e) => updateChar({ abilities: e.target.value })} />
                  </Field>
                  <Field label="약점">
                    <textarea rows={2} className="input-paper w-full" value={selected.weaknesses} onChange={(e) => updateChar({ weaknesses: e.target.value })} />
                  </Field>
                </div>

                <Field label="목표">
                  <input className="input-paper w-full" value={selected.goal} onChange={(e) => updateChar({ goal: e.target.value })} />
                </Field>
                <Field label="배경 스토리">
                  <textarea rows={3} className="input-paper w-full" value={selected.backstory} onChange={(e) => updateChar({ backstory: e.target.value })} />
                </Field>
                <Field label="비밀 설정">
                  <textarea rows={2} className="input-paper w-full" value={selected.secret} onChange={(e) => updateChar({ secret: e.target.value })} />
                </Field>

                {/* Sample Dialogues (3+) */}
                <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-line)' }}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">말투 예시 대사 (3개 이상 권장)</span>
                    <button
                      type="button"
                      className="btn-white"
                      onClick={() =>
                        updateChar({ sampleDialogues: [...selected.sampleDialogues, ''] })
                      }
                    >
                      + 대사 추가
                    </button>
                  </div>
                  {selected.sampleDialogues.map((line, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}.
                      </span>
                      <input
                        className="input-paper flex-1"
                        placeholder="캐릭터의 대표적인 대사를 적어두세요"
                        value={line}
                        onChange={(e) => {
                          const next = [...selected.sampleDialogues];
                          next[idx] = e.target.value;
                          updateChar({ sampleDialogues: next });
                        }}
                      />
                      {selected.sampleDialogues.length > 3 && (
                        <button
                          type="button"
                          className="text-[11px] underline"
                          onClick={() => {
                            const next = selected.sampleDialogues.filter((_, i) => i !== idx);
                            updateChar({ sampleDialogues: next });
                          }}
                        >
                          삭제
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* First appearance & Auto-detected appearances */}
                <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-line)' }}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      등장 회차 자동 목록 ({appearedChapters.length}화)
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      본문에 @{selected.name} 또는 [[{selected.name}]] 언급 시 자동 연결
                    </span>
                  </div>
                  {appearedChapters.length === 0 ? (
                    <div className="text-[11.5px]" style={{ color: 'var(--text-subtle)' }}>
                      아직 본문에 등장한 회차가 없습니다.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {appearedChapters.map((ch) => (
                        <button
                          key={ch.id}
                          onClick={() => onJumpToChapter(ch.id)}
                          className="btn-white"
                          style={{ padding: '3px 8px' }}
                        >
                          {ch.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                캐릭터를 선택하거나 새로 추가해 주세요.
              </div>
            )}
          </div>
        </div>
      )}

      {bulkOpen && (
        <BulkCharacterModal
          workId={workId}
          existingNames={characters.map((c) => c.name)}
          onImported={() => setSubTab('profile')}
          onClose={() => setBulkOpen(false)}
        />
      )}
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <label className="block mb-1 text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
      {label}
    </label>
    {children}
  </div>
);
