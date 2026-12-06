import React, { useMemo, useRef, useState } from 'react';
import { db } from '../../db/database';
import type { Chapter, ChapterStatus, Work } from '../../types/models';
import { CHAPTER_STATUSES, CHAPTER_TEMPLATES, type ChapterTemplate } from '../../utils/templates';
import { countChars, formatDateShort, htmlToPlainText, uid } from '../../utils/textUtils';
import { importFileAsChapter } from '../../services/exportImportService';

interface Props {
  works: Work[];
  selectedWorkId: string | null;
  chapters: Chapter[];
  selectedChapterId: string | null;
  onSelectWork: (workId: string) => void;
  onSelectChapter: (chapterId: string) => void;
  onNewWork: () => void;
  onEditWork: (work: Work) => void;
}

export const LeftSidebar: React.FC<Props> = ({
  works,
  selectedWorkId,
  chapters,
  selectedChapterId,
  onSelectWork,
  onSelectChapter,
  onNewWork,
  onEditWork,
}) => {
  const [workViewMode, setWorkViewMode] = useState<'list' | 'card'>('list');
  const [workSearch, setWorkSearch] = useState('');
  const [worksExpanded, setWorksExpanded] = useState(false);

  const [chapterSearch, setChapterSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ChapterStatus | '전체'>('전체');
  const [sortMode, setSortMode] = useState<'order' | 'updated'>('order');
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentWork = useMemo(
    () => works.find((w) => w.id === selectedWorkId) ?? null,
    [works, selectedWorkId]
  );

  const filteredWorks = useMemo(() => {
    const q = workSearch.trim().toLowerCase();
    return [...works]
      .filter((w) => !q || w.title.toLowerCase().includes(q) || w.genre.includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [works, workSearch]);

  const filteredChapters = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    const list = chapters.filter((c) => {
      if (statusFilter !== '전체' && c.status !== statusFilter) return false;
      if (q && !c.title.toLowerCase().includes(q) && !c.plainText.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    if (sortMode === 'updated') {
      return [...list].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return [...list].sort((a, b) => a.order - b.order);
  }, [chapters, chapterSearch, statusFilter, sortMode]);

  const handleCreateChapter = async (template: ChapterTemplate) => {
    if (!selectedWorkId) return;
    const nextOrder = chapters.length > 0 ? Math.max(...chapters.map((c) => c.order)) + 1 : 0;
    const num = chapters.length + 1;
    const title = template.id === 'ep1' ? `${num}화. 제목 없음` : `${num}화. 새 회차`;
    const plain = htmlToPlainText(template.contentHtml);
    const counts = countChars(plain);
    const now = Date.now();
    const id = uid('chap');

    await db.chapters.put({
      id,
      workId: selectedWorkId,
      order: nextOrder,
      title,
      contentHtml: template.contentHtml,
      plainText: plain,
      charCountWithSpace: counts.withSpace,
      charCountNoSpace: counts.noSpace,
      memo: '',
      status: '초안',
      createdAt: now,
      updatedAt: now,
    });
    setShowTemplateMenu(false);
    onSelectChapter(id);
  };

  const handleDuplicateChapter = async (chap: Chapter) => {
    const nextOrder = chapters.length > 0 ? Math.max(...chapters.map((c) => c.order)) + 1 : 0;
    const now = Date.now();
    const id = uid('chap');
    await db.chapters.put({
      ...chap,
      id,
      order: nextOrder,
      title: `${chap.title} (사본)`,
      createdAt: now,
      updatedAt: now,
    });
    onSelectChapter(id);
  };

  const handleDeleteChapter = async (chap: Chapter) => {
    if (!confirm(`‘${chap.title}’ 회차를 삭제할까요?`)) return;
    await db.chapters.delete(chap.id);
    await db.snapshots.where('chapterId').equals(chap.id).delete();
    if (selectedChapterId === chap.id) {
      const rest = chapters.filter((c) => c.id !== chap.id).sort((a, b) => a.order - b.order);
      onSelectChapter(rest[0]?.id ?? '');
    }
  };

  const handleDropChapter = async (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const sorted = [...chapters].sort((a, b) => a.order - b.order);
    const fromIdx = sorted.findIndex((c) => c.id === dragId);
    const toIdx = sorted.findIndex((c) => c.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const [moved] = sorted.splice(fromIdx, 1);
    sorted.splice(toIdx, 0, moved);

    await db.transaction('rw', db.chapters, async () => {
      for (let i = 0; i < sorted.length; i++) {
        await db.chapters.update(sorted[i].id, { order: i });
      }
    });
    setDragId(null);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedWorkId) return;
    const nextOrder = chapters.length > 0 ? Math.max(...chapters.map((c) => c.order)) + 1 : 0;
    const res = await importFileAsChapter(file, selectedWorkId, nextOrder);
    if (res.warning) {
      setImportMsg(res.warning);
    } else if (res.chapter) {
      setImportMsg(null);
      onSelectChapter(res.chapter.id);
    }
    e.target.value = '';
  };

  return (
    <aside
      className="w-64 shrink-0 border-r flex flex-col min-h-0 select-none"
      style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--border-line)' }}
    >
      {/* Works section */}
      <div className="p-2.5 border-b" style={{ borderColor: 'var(--border-line)' }}>
        <div className="flex items-center justify-between mb-1.5">
          <button
            className="text-[11px] font-semibold tracking-wide cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            onClick={() => setWorksExpanded((v) => !v)}
          >
            작품 ({works.length}) {worksExpanded ? '▴' : '▾'}
          </button>
          <div className="flex items-center gap-1">
            {worksExpanded && (
              <button
                className="text-[11px] px-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                onClick={() => setWorkViewMode((m) => (m === 'list' ? 'card' : 'list'))}
              >
                {workViewMode === 'list' ? '카드' : '목록'}
              </button>
            )}
            <button
              className="text-[11px] px-1.5 py-0.5 border rounded-[2px] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-paper)' }}
              onClick={onNewWork}
            >
              + 새 작품
            </button>
          </div>
        </div>

        {/* Compact current work summary or expanded list */}
        {!worksExpanded && currentWork ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold truncate">{currentWork.title}</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {currentWork.genre} · {chapters.length}화
              </div>
            </div>
            <button
              className="text-[11px] underline shrink-0 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              onClick={() => onEditWork(currentWork)}
            >
              편집
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <input
              className="input-paper w-full"
              style={{ padding: '3px 6px', fontSize: '11.5px' }}
              placeholder="작품 검색…"
              value={workSearch}
              onChange={(e) => setWorkSearch(e.target.value)}
            />
            <div className={workViewMode === 'card' ? 'grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto' : 'space-y-0.5 max-h-48 overflow-y-auto'}>
              {filteredWorks.map((w) => {
                const active = w.id === selectedWorkId;
                return (
                  <div
                    key={w.id}
                    onClick={() => {
                      onSelectWork(w.id);
                      setWorksExpanded(false);
                    }}
                    className="p-1.5 rounded-[2px] border cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--border-line)',
                      backgroundColor: active ? 'var(--accent-bg)' : 'var(--bg-paper)',
                    }}
                  >
                    {workViewMode === 'card' && w.coverImage && (
                      <img src={w.coverImage} alt="" className="w-full h-14 object-cover mb-1 rounded-[1px]" />
                    )}
                    <div className="text-xs font-medium truncate">{w.title}</div>
                    <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{w.genre}</span>
                      <span>{formatDateShort(w.updatedAt).split(' ')[0]}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Chapters header & filters */}
      <div className="p-2.5 border-b space-y-1.5" style={{ borderColor: 'var(--border-line)' }}>
        <div className="flex items-center justify-between relative">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            회차 목록 ({filteredChapters.length})
          </span>
          <div className="flex items-center gap-1">
            <button
              className="text-[11px] px-1.5 py-0.5 border rounded-[2px] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-paper)' }}
              onClick={() => fileInputRef.current?.click()}
              title="TXT, DOCX 파일 가져오기 (HWP 안내)"
            >
              가져오기
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.docx,.hwp,.hwpx"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              className="btn-black"
              style={{ padding: '2px 7px', fontSize: '11px' }}
              onClick={() => setShowTemplateMenu((v) => !v)}
            >
              + 회차
            </button>
          </div>

          {showTemplateMenu && (
            <div
              className="absolute right-0 top-6 z-30 w-52 border rounded-[2px] py-1"
              style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
            >
              {CHAPTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => handleCreateChapter(tpl)}
                  className="w-full text-left px-2.5 py-1.5 hover:opacity-80 cursor-pointer border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-line)' }}
                >
                  <div className="text-xs font-medium">{tpl.label}</div>
                  <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {tpl.description}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {importMsg && (
          <div
            className="p-2 text-[11px] border rounded-[2px]"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-paper)', color: 'var(--text-main)' }}
          >
            {importMsg}
            <button className="block mt-1 underline text-[10.5px]" onClick={() => setImportMsg(null)}>
              확인
            </button>
          </div>
        )}

        <input
          className="input-paper w-full"
          style={{ padding: '3px 6px', fontSize: '11.5px' }}
          placeholder="회차 제목·내용 검색"
          value={chapterSearch}
          onChange={(e) => setChapterSearch(e.target.value)}
        />

        <div className="flex items-center gap-1">
          <select
            className="input-paper flex-1"
            style={{ padding: '2px 4px', fontSize: '11px' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ChapterStatus | '전체')}
          >
            <option value="전체">상태: 전체</option>
            {CHAPTER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className="input-paper"
            style={{ padding: '2px 4px', fontSize: '11px' }}
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as 'order' | 'updated')}
          >
            <option value="order">회차순</option>
            <option value="updated">최근수정순</option>
          </select>
        </div>
      </div>

      {/* Chapter list (drag & drop reorder) */}
      <div className="flex-1 overflow-y-auto">
        {filteredChapters.length === 0 ? (
          <div className="p-4 text-xs text-center" style={{ color: 'var(--text-subtle)' }}>
            회차가 없습니다.
          </div>
        ) : (
          filteredChapters.map((chap) => {
            const active = chap.id === selectedChapterId;
            return (
              <div
                key={chap.id}
                draggable={sortMode === 'order'}
                onDragStart={() => setDragId(chap.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropChapter(chap.id)}
                onClick={() => onSelectChapter(chap.id)}
                className="group px-2.5 py-2 border-b cursor-pointer transition-colors"
                style={{
                  borderColor: 'var(--border-line)',
                  backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                  borderLeft: active ? '2px solid var(--accent)' : '2px solid transparent',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[12.5px] truncate"
                    style={{
                      fontWeight: active ? 600 : 400,
                      color: active ? 'var(--text-main)' : 'var(--text-main)',
                    }}
                  >
                    {chap.title}
                  </span>
                </div>
                <div
                  className="flex items-center justify-between mt-0.5 text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    {chap.charCountWithSpace.toLocaleString()}자 · {chap.status}
                  </span>
                  <span className="opacity-0 group-hover:opacity-100 flex items-center gap-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDuplicateChapter(chap);
                      }}
                      className="hover:underline"
                      title="복제"
                    >
                      복제
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteChapter(chap);
                      }}
                      className="hover:underline"
                      title="삭제"
                    >
                      삭제
                    </button>
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
