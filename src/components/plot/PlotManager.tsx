import React, { useMemo, useState } from 'react';
import { db } from '../../db/database';
import type {
  AppSettings,
  Chapter,
  Foreshadow,
  IdeaNote,
  PlotAct,
  PlotCard,
  PlotPriority,
  PlotStage,
  Work,
} from '../../types/models';
import { PLOT_ACTS, PLOT_PRIORITIES, PLOT_STAGES } from '../../utils/templates';
import { countChars, htmlToPlainText, plainTextToHtml, uid } from '../../utils/textUtils';
import { aiAssistPlot } from '../../services/aiService';

interface Props {
  work: Work;
  chapters: Chapter[];
  plotCards: PlotCard[];
  foreshadows: Foreshadow[];
  ideas: IdeaNote[];
  settings: AppSettings;
  onJumpToChapter: (chapterId: string) => void;
}

export const PlotManager: React.FC<Props> = ({
  work,
  chapters,
  plotCards,
  foreshadows,
  ideas,
  settings,
  onJumpToChapter,
}) => {
  const [subTab, setSubTab] = useState<'kanban' | 'foreshadow' | 'ideas' | 'synopsis'>('kanban');
  const [actFilter, setActFilter] = useState<PlotAct | '전체'>('전체');

  // New Plot Card form
  const [newPlotTitle, setNewPlotTitle] = useState('');
  const [newPlotSummary, setNewPlotSummary] = useState('');
  const [newPlotAct, setNewPlotAct] = useState<PlotAct>('1막');
  const [newPlotPriority, setNewPlotPriority] = useState<PlotPriority>('보통');
  const [newPlotChapterId, setNewPlotChapterId] = useState('');

  // Foreshadow form & filter
  const [onlyUnresolved, setOnlyUnresolved] = useState(false);
  const [foreTitle, setForeTitle] = useState('');
  const [foreDesc, setForeDesc] = useState('');
  const [forePlanted, setForePlanted] = useState('');
  const [forePlanned, setForePlanned] = useState('');

  // Idea form
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaContent, setIdeaContent] = useState('');
  const [ideaTags, setIdeaTags] = useState('');

  // AI plot helper
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiError, setAiError] = useState('');

  const handleRunPlotAi = async (promptText?: string) => {
    const q = (promptText ?? aiPrompt).trim();
    if (!q) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await aiAssistPlot({
        settings,
        work,
        chapters: sortedChapters,
        foreshadows,
        prompt: q,
      });
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 오류');
    } finally {
      setAiLoading(false);
    }
  };

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.order - b.order),
    [chapters]
  );

  const filteredPlotCards = useMemo(() => {
    return plotCards
      .filter((c) => actFilter === '전체' || c.act === actFilter)
      .sort((a, b) => a.order - b.order);
  }, [plotCards, actFilter]);

  const filteredForeshadows = useMemo(() => {
    return foreshadows
      .filter((f) => (!onlyUnresolved ? true : !f.resolved))
      .sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.updatedAt - a.updatedAt);
  }, [foreshadows, onlyUnresolved]);

  const handleAddPlotCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlotTitle.trim()) return;
    const now = Date.now();
    await db.plotCards.put({
      id: uid('plot'),
      workId: work.id,
      title: newPlotTitle.trim(),
      summary: newPlotSummary.trim(),
      stage: '구상',
      act: newPlotAct,
      priority: newPlotPriority,
      linkedChapterId: newPlotChapterId || undefined,
      order: plotCards.length,
      createdAt: now,
      updatedAt: now,
    });
    setNewPlotTitle('');
    setNewPlotSummary('');
    setNewPlotChapterId('');
  };

  const handleMoveStage = async (card: PlotCard, stage: PlotStage) => {
    await db.plotCards.update(card.id, { stage, updatedAt: Date.now() });
  };

  const handleDeletePlotCard = async (id: string) => {
    await db.plotCards.delete(id);
  };

  const handleAddForeshadow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foreTitle.trim()) return;
    const now = Date.now();
    await db.foreshadows.put({
      id: uid('fore'),
      workId: work.id,
      title: foreTitle.trim(),
      description: foreDesc.trim(),
      plantedChapterId: forePlanted || undefined,
      plannedPayoffChapterId: forePlanned || undefined,
      resolved: false,
      createdAt: now,
      updatedAt: now,
    });
    setForeTitle('');
    setForeDesc('');
    setForePlanted('');
    setForePlanned('');
  };

  const handleToggleForeshadow = async (f: Foreshadow) => {
    await db.foreshadows.update(f.id, {
      resolved: !f.resolved,
      updatedAt: Date.now(),
    });
  };

  const handleDeleteForeshadow = async (id: string) => {
    await db.foreshadows.delete(id);
  };

  const handleAddIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    const now = Date.now();
    await db.ideas.put({
      id: uid('idea'),
      workId: work.id,
      title: ideaTitle.trim(),
      content: ideaContent.trim(),
      tags: ideaTags.split(',').map((s) => s.trim()).filter(Boolean),
      createdAt: now,
      updatedAt: now,
    });
    setIdeaTitle('');
    setIdeaContent('');
    setIdeaTags('');
  };

  const handleConvertIdeaToPlot = async (idea: IdeaNote) => {
    const now = Date.now();
    await db.plotCards.put({
      id: uid('plot'),
      workId: work.id,
      title: idea.title,
      summary: idea.content,
      stage: '구상',
      act: '기타',
      priority: '보통',
      order: plotCards.length,
      createdAt: now,
      updatedAt: now,
    });
    setSubTab('kanban');
  };

  const handleConvertIdeaToChapter = async (idea: IdeaNote) => {
    const now = Date.now();
    const nextOrder = chapters.length > 0 ? Math.max(...chapters.map((c) => c.order)) + 1 : 0;
    const html = plainTextToHtml(idea.content);
    const plain = htmlToPlainText(html);
    const c = countChars(plain);
    const id = uid('chap');
    await db.chapters.put({
      id,
      workId: work.id,
      order: nextOrder,
      title: `${chapters.length + 1}화. ${idea.title}`,
      contentHtml: html,
      plainText: plain,
      charCountWithSpace: c.withSpace,
      charCountNoSpace: c.noSpace,
      memo: '아이디어 보관함에서 전환됨',
      status: '초안',
      createdAt: now,
      updatedAt: now,
    });
    onJumpToChapter(id);
  };

  const chapterName = (id?: string) =>
    sortedChapters.find((c) => c.id === id)?.title ?? '미지정';

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0" style={{ backgroundColor: 'var(--bg-paper)' }}>
      {/* Sub-header */}
      <div
        className="flex items-center justify-between flex-wrap gap-2 px-5 py-2 border-b text-xs"
        style={{ borderColor: 'var(--border-line)' }}
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold text-sm">플롯 · 복선 · 아이디어</span>
          <div className="flex gap-1">
            <button className={subTab === 'kanban' ? 'btn-black' : 'btn-white'} onClick={() => setSubTab('kanban')}>
              플롯 보드 ({plotCards.length})
            </button>
            <button className={subTab === 'foreshadow' ? 'btn-black' : 'btn-white'} onClick={() => setSubTab('foreshadow')}>
              복선 ({foreshadows.filter((f) => !f.resolved).length}/{foreshadows.length})
            </button>
            <button className={subTab === 'ideas' ? 'btn-black' : 'btn-white'} onClick={() => setSubTab('ideas')}>
              아이디어 ({ideas.length})
            </button>
            <button className={subTab === 'synopsis' ? 'btn-black' : 'btn-white'} onClick={() => setSubTab('synopsis')}>
              시놉시스·3막
            </button>
          </div>
        </div>
        <button className={aiOpen ? 'btn-black' : 'btn-gray'} onClick={() => setAiOpen((v) => !v)}>
          AI 플롯 도우미
        </button>
      </div>

      {aiOpen && (
        <div
          className="px-5 py-3 border-b space-y-2 text-xs"
          style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              className="input-paper flex-1 min-w-[220px]"
              placeholder="플롯·복선·엔딩 훅에 대해 AI에게 자유롭게 요청하세요"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleRunPlotAi()}
            />
            <button className="btn-black" disabled={aiLoading} onClick={() => handleRunPlotAi()}>
              {aiLoading ? '생성 중…' : '실행'}
            </button>
            <button
              className="btn-white"
              disabled={aiLoading}
              onClick={() => handleRunPlotAi('다음 회차의 기승전결 플롯과 엔딩 훅 3가지를 제안해 줘.')}
            >
              다음 화 플롯
            </button>
            <button
              className="btn-white"
              disabled={aiLoading}
              onClick={() => handleRunPlotAi('미회수 복선들을 가장 극적으로 회수할 수 있는 시나리오를 제안해 줘.')}
            >
              복선 회수안
            </button>
          </div>
          {aiError && <div style={{ color: 'var(--spell-spelling)' }}>{aiError}</div>}
          {aiResult && (
            <div className="p-3 border rounded-[2px] space-y-2" style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}>
              <div className="whitespace-pre-wrap leading-relaxed">{aiResult}</div>
              <div className="flex gap-1.5">
                <button
                  className="btn-black"
                  onClick={async () => {
                    const now = Date.now();
                    await db.ideas.put({
                      id: uid('idea'),
                      workId: work.id,
                      title: `AI 제안: ${(aiPrompt || '플롯/복선').slice(0, 24)}`,
                      content: aiResult,
                      tags: ['AI제안'],
                      createdAt: now,
                      updatedAt: now,
                    });
                    setAiResult('');
                    setSubTab('ideas');
                  }}
                >
                  아이디어 보관함에 저장
                </button>
                <button className="btn-white" onClick={() => setAiResult('')}>닫기</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5 text-xs">
        {subTab === 'kanban' && (
          <div className="space-y-4">
            {/* Add plot card + Act filter */}
            <form
              onSubmit={handleAddPlotCard}
              className="p-3 border rounded-[2px] flex flex-wrap items-center gap-2"
              style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
            >
              <input
                className="input-paper flex-1 min-w-[160px]"
                placeholder="새 플롯 카드 제목"
                value={newPlotTitle}
                onChange={(e) => setNewPlotTitle(e.target.value)}
              />
              <input
                className="input-paper flex-1 min-w-[200px]"
                placeholder="핵심 사건 요약"
                value={newPlotSummary}
                onChange={(e) => setNewPlotSummary(e.target.value)}
              />
              <select className="input-paper" value={newPlotAct} onChange={(e) => setNewPlotAct(e.target.value as PlotAct)}>
                {PLOT_ACTS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <select className="input-paper" value={newPlotPriority} onChange={(e) => setNewPlotPriority(e.target.value as PlotPriority)}>
                {PLOT_PRIORITIES.map((p) => <option key={p} value={p}>중요도: {p}</option>)}
              </select>
              <select className="input-paper max-w-[150px]" value={newPlotChapterId} onChange={(e) => setNewPlotChapterId(e.target.value)}>
                <option value="">회차 연결 없음</option>
                {sortedChapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>{ch.title}</option>
                ))}
              </select>
              <button type="submit" className="btn-black">카드 추가</button>
            </form>

            <div className="flex items-center gap-1.5">
              <span style={{ color: 'var(--text-muted)' }}>막 필터:</span>
              {(['전체', ...PLOT_ACTS] as const).map((a) => (
                <button
                  key={a}
                  className={actFilter === a ? 'btn-black' : 'btn-white'}
                  style={{ padding: '2px 8px', fontSize: '11px' }}
                  onClick={() => setActFilter(a)}
                >
                  {a}
                </button>
              ))}
            </div>

            {/* 3-Column Kanban */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PLOT_STAGES.map((stage) => {
                const cards = filteredPlotCards.filter((c) => c.stage === stage);
                return (
                  <div
                    key={stage}
                    className="border rounded-[2px] flex flex-col min-h-[340px]"
                    style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
                  >
                    <div
                      className="px-3 py-2 border-b flex items-center justify-between font-semibold"
                      style={{ borderColor: 'var(--border-line)' }}
                    >
                      <span>{stage}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{cards.length}</span>
                    </div>
                    <div className="p-2.5 space-y-2 flex-1">
                      {cards.map((card) => (
                        <div
                          key={card.id}
                          className="p-3 border rounded-[2px] space-y-1.5"
                          style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-[12.5px]">{card.title}</span>
                            <span
                              className="text-[10.5px] px-1 border rounded-[2px]"
                              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                            >
                              {card.act} · {card.priority}
                            </span>
                          </div>
                          {card.summary && (
                            <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                              {card.summary}
                            </p>
                          )}
                          {card.linkedChapterId && (
                            <button
                              className="text-[11px] underline cursor-pointer"
                              style={{ color: 'var(--accent)' }}
                              onClick={() => onJumpToChapter(card.linkedChapterId!)}
                            >
                              연결: {chapterName(card.linkedChapterId)}
                            </button>
                          )}
                          <div className="pt-1.5 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-line)' }}>
                            <div className="flex gap-1">
                              {PLOT_STAGES.filter((s) => s !== stage).map((target) => (
                                <button
                                  key={target}
                                  className="btn-gray"
                                  style={{ padding: '1px 6px', fontSize: '10.5px' }}
                                  onClick={() => handleMoveStage(card, target)}
                                >
                                  → {target}
                                </button>
                              ))}
                            </div>
                            <button
                              className="text-[11px] underline cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              onClick={() => handleDeletePlotCard(card.id)}
                            >
                              삭제
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'foreshadow' && (
          <div className="max-w-4xl space-y-4">
            <form
              onSubmit={handleAddForeshadow}
              className="p-3 border rounded-[2px] space-y-2"
              style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
            >
              <div className="font-semibold">새 복선 등록</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  className="input-paper"
                  placeholder="복선 이름 (예: 멈춘 은빛 회중시계)"
                  value={foreTitle}
                  onChange={(e) => setForeTitle(e.target.value)}
                />
                <input
                  className="input-paper"
                  placeholder="복선 내용 및 의도"
                  value={foreDesc}
                  onChange={(e) => setForeDesc(e.target.value)}
                />
                <select className="input-paper" value={forePlanted} onChange={(e) => setForePlanted(e.target.value)}>
                  <option value="">깔린 회차 선택</option>
                  {sortedChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>깔린 회차: {ch.title}</option>
                  ))}
                </select>
                <select className="input-paper" value={forePlanned} onChange={(e) => setForePlanned(e.target.value)}>
                  <option value="">회수 예정 회차 선택</option>
                  {sortedChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>회수 예정: {ch.title}</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn-black">복선 등록</button>
            </form>

            <div className="flex items-center justify-between">
              <span className="font-semibold">
                등록된 복선 ({filteredForeshadows.length}건)
              </span>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnresolved}
                  onChange={(e) => setOnlyUnresolved(e.target.checked)}
                />
                <span>미회수 복선만 보기</span>
              </label>
            </div>

            <div className="space-y-2">
              {filteredForeshadows.map((f) => (
                <div
                  key={f.id}
                  className="p-3 border rounded-[2px] flex items-start justify-between gap-3"
                  style={{
                    borderColor: 'var(--border-line)',
                    backgroundColor: f.resolved ? 'var(--bg-sidebar)' : 'var(--bg-paper)',
                  }}
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[11px] px-1.5 py-0.5 border rounded-[2px]"
                        style={{
                          borderColor: f.resolved ? 'var(--accent)' : 'var(--border-strong)',
                          color: f.resolved ? 'var(--accent)' : 'var(--text-main)',
                        }}
                      >
                        {f.resolved ? '회수 완료' : '미회수'}
                      </span>
                      <span className={`font-semibold text-[13px] ${f.resolved ? 'line-through opacity-70' : ''}`}>
                        {f.title}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {f.description}
                    </p>
                    <div className="flex flex-wrap gap-3 text-[11px]" style={{ color: 'var(--text-subtle)' }}>
                      <span>깔린 회차: {chapterName(f.plantedChapterId)}</span>
                      <span>회수 예정: {chapterName(f.plannedPayoffChapterId)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      className={f.resolved ? 'btn-white' : 'btn-black'}
                      onClick={() => handleToggleForeshadow(f)}
                    >
                      {f.resolved ? '미회수로 변경' : '회수 완료'}
                    </button>
                    <button className="btn-white" onClick={() => handleDeleteForeshadow(f.id)}>
                      삭제
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {subTab === 'ideas' && (
          <div className="max-w-4xl space-y-4">
            <form
              onSubmit={handleAddIdea}
              className="p-3 border rounded-[2px] space-y-2"
              style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
            >
              <div className="font-semibold">새 아이디어 메모</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  className="input-paper"
                  placeholder="아이디어 제목"
                  value={ideaTitle}
                  onChange={(e) => setIdeaTitle(e.target.value)}
                />
                <input
                  className="input-paper"
                  placeholder="태그 (쉼표 구분)"
                  value={ideaTags}
                  onChange={(e) => setIdeaTags(e.target.value)}
                />
              </div>
              <textarea
                rows={3}
                className="input-paper w-full"
                placeholder="떠오른 장면, 대사, 설정 조각을 자유롭게 적어두세요."
                value={ideaContent}
                onChange={(e) => setIdeaContent(e.target.value)}
              />
              <button type="submit" className="btn-black">보관함에 저장</button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ideas.map((idea) => (
                <div
                  key={idea.id}
                  className="p-3 border rounded-[2px] flex flex-col justify-between gap-2"
                  style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}
                >
                  <div>
                    <div className="font-semibold text-[13px]">{idea.title}</div>
                    <p className="mt-1 text-xs whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {idea.content}
                    </p>
                    {idea.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {idea.tags.map((t) => (
                          <span key={t} className="text-[10.5px] px-1.5 py-0.5 border rounded-[2px]" style={{ borderColor: 'var(--border-line)', color: 'var(--text-muted)' }}>
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-line)' }}>
                    <div className="flex gap-1.5">
                      <button className="btn-gray" onClick={() => handleConvertIdeaToPlot(idea)}>
                        플롯으로 전환
                      </button>
                      <button className="btn-white" onClick={() => handleConvertIdeaToChapter(idea)}>
                        회차로 전환
                      </button>
                    </div>
                    <button className="text-[11px] underline" onClick={() => db.ideas.delete(idea.id)}>
                      삭제
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {subTab === 'synopsis' && (
          <div className="max-w-3xl space-y-4">
            <div>
              <label className="block font-semibold mb-1.5">전체 시놉시스</label>
              <textarea
                rows={6}
                className="input-paper w-full leading-relaxed"
                value={work.synopsis}
                onChange={(e) => db.works.update(work.id, { synopsis: e.target.value, updatedAt: Date.now() })}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1.5">3막 구조 / 전체 줄거리</label>
              <textarea
                rows={10}
                className="input-paper w-full leading-relaxed"
                value={work.overallPlot}
                onChange={(e) => db.works.update(work.id, { overallPlot: e.target.value, updatedAt: Date.now() })}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
