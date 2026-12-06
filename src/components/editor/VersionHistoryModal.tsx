import React, { useMemo, useState } from 'react';
import { diffWordsWithSpace } from 'diff';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import type { Chapter, ChapterSnapshot } from '../../types/models';
import { formatDateShort, uid } from '../../utils/textUtils';

interface Props {
  chapter: Chapter;
  onRestore: (snapshot: ChapterSnapshot) => void;
  onClose: () => void;
}

export const VersionHistoryModal: React.FC<Props> = ({ chapter, onRestore, onClose }) => {
  const snapshots = useLiveQuery(
    () =>
      db.snapshots
        .where('chapterId')
        .equals(chapter.id)
        .reverse()
        .sortBy('createdAt'),
    [chapter.id]
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const selected = useMemo(
    () => snapshots?.find((s) => s.id === selectedId) ?? snapshots?.[0] ?? null,
    [snapshots, selectedId]
  );

  const diffParts = useMemo(() => {
    if (!selected) return [];
    return diffWordsWithSpace(selected.plainText, chapter.plainText);
  }, [selected, chapter.plainText]);

  const handleCreateManualSnapshot = async () => {
    await db.snapshots.put({
      id: uid('snap'),
      chapterId: chapter.id,
      workId: chapter.workId,
      title: chapter.title,
      contentHtml: chapter.contentHtml,
      plainText: chapter.plainText,
      charCountWithSpace: chapter.charCountWithSpace,
      note: note.trim() || '수동 스냅샷',
      isAuto: false,
      createdAt: Date.now(),
    });
    setNote('');
  };

  const handleDeleteSnapshot = async (id: string) => {
    await db.snapshots.delete(id);
    if (selectedId === id) setSelectedId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(26, 26, 26, 0.35)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[78vh] flex flex-col border rounded-[2px]"
        style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-2.5 border-b"
          style={{ borderColor: 'var(--border-line)' }}
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm">버전 기록</span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {chapter.title} · 30분마다 자동 스냅샷
            </span>
          </div>
          <button className="btn-white" onClick={onClose}>
            닫기
          </button>
        </div>

        {/* Manual snapshot bar */}
        <div
          className="flex items-center gap-2 px-4 py-2 border-b"
          style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          <input
            className="input-paper flex-1"
            placeholder="스냅샷 메모 (예: 1차 퇴고 완료)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateManualSnapshot()}
          />
          <button className="btn-black" onClick={handleCreateManualSnapshot}>
            현재 버전 저장
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 flex min-h-0">
          {/* Snapshot list */}
          <div
            className="w-64 border-r overflow-y-auto"
            style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
          >
            {!snapshots || snapshots.length === 0 ? (
              <div className="p-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                저장된 버전이 없습니다. 상단에서 수동 스냅샷을 저장하거나 30분 자동 저장을 기다려 주세요.
              </div>
            ) : (
              snapshots.map((snap) => {
                const isSel = selected?.id === snap.id;
                return (
                  <div
                    key={snap.id}
                    onClick={() => setSelectedId(snap.id)}
                    className="px-3 py-2.5 border-b cursor-pointer"
                    style={{
                      borderColor: 'var(--border-line)',
                      backgroundColor: isSel ? 'var(--bg-active)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium truncate">{snap.note}</span>
                      <span
                        className="text-[11px] px-1 border rounded-[2px]"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                      >
                        {snap.isAuto ? '자동' : '수동'}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between mt-1 text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>{formatDateShort(snap.createdAt)}</span>
                      <span>{snap.charCountWithSpace.toLocaleString()}자</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Diff view */}
          <div className="flex-1 flex flex-col min-w-0">
            {selected ? (
              <>
                <div
                  className="flex items-center justify-between px-4 py-2 border-b text-xs"
                  style={{ borderColor: 'var(--border-line)' }}
                >
                  <div>
                    <span className="font-medium">{selected.note}</span>
                    <span className="ml-2" style={{ color: 'var(--text-muted)' }}>
                      ({formatDateShort(selected.createdAt)} ↔ 현재 본문 비교)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      className="btn-white"
                      onClick={() => handleDeleteSnapshot(selected.id)}
                    >
                      삭제
                    </button>
                    <button
                      className="btn-black"
                      onClick={() => {
                        if (confirm('선택한 버전으로 현재 회차 본문을 복원할까요?')) {
                          onRestore(selected);
                          onClose();
                        }
                      }}
                    >
                      이 버전으로 복원
                    </button>
                  </div>
                </div>
                <div
                  className="flex-1 overflow-y-auto p-5 whitespace-pre-wrap leading-relaxed"
                  style={{ fontFamily: "'Noto Serif KR', serif", fontSize: '14.5px' }}
                >
                  {diffParts.map((part, i) => {
                    if (part.added) {
                      return (
                        <span
                          key={i}
                          style={{
                            backgroundColor: 'var(--accent-bg)',
                            color: 'var(--accent)',
                            textDecoration: 'underline',
                          }}
                        >
                          {part.value}
                        </span>
                      );
                    }
                    if (part.removed) {
                      return (
                        <span
                          key={i}
                          style={{
                            backgroundColor: 'var(--bg-active)',
                            color: 'var(--spell-spelling)',
                            textDecoration: 'line-through',
                          }}
                        >
                          {part.value}
                        </span>
                      );
                    }
                    return <span key={i}>{part.value}</span>;
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                비교할 버전을 선택하세요.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
