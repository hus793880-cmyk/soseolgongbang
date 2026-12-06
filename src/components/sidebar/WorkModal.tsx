import React, { useState } from 'react';
import { db } from '../../db/database';
import type { Genre, Work } from '../../types/models';
import { GENRES, SCHEDULE_DAYS } from '../../utils/templates';
import { readFileAsDataURL, uid } from '../../utils/textUtils';

interface Props {
  work?: Work | null;
  onSaved: (workId: string) => void;
  onClose: () => void;
}

export const WorkModal: React.FC<Props> = ({ work, onSaved, onClose }) => {
  const [title, setTitle] = useState(work?.title ?? '');
  const [genre, setGenre] = useState<Genre>(work?.genre ?? '판타지');
  const [tagsText, setTagsText] = useState(work?.tags.join(', ') ?? '');
  const [synopsis, setSynopsis] = useState(work?.synopsis ?? '');
  const [overallPlot, setOverallPlot] = useState(work?.overallPlot ?? '');
  const [scheduleDays, setScheduleDays] = useState<string[]>(work?.scheduleDays ?? ['월', '수', '금']);
  const [coverImage, setCoverImage] = useState<string | undefined>(work?.coverImage);

  const toggleDay = (d: string) => {
    setScheduleDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataURL(file);
    setCoverImage(dataUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = Date.now();
    const id = work?.id ?? uid('work');
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload: Work = {
      id,
      title: title.trim(),
      genre,
      tags,
      synopsis: synopsis.trim(),
      coverImage,
      scheduleDays,
      overallPlot: overallPlot.trim(),
      createdAt: work?.createdAt ?? now,
      updatedAt: now,
    };

    await db.works.put(payload);

    // If new work, create initial chapter 1
    if (!work) {
      await db.chapters.put({
        id: uid('chap'),
        workId: id,
        order: 0,
        title: '1화. 프롤로그',
        contentHtml: '<p></p>',
        plainText: '',
        charCountWithSpace: 0,
        charCountNoSpace: 0,
        memo: '',
        status: '초안',
        createdAt: now,
        updatedAt: now,
      });
    }

    onSaved(id);
    onClose();
  };

  const handleDelete = async () => {
    if (!work) return;
    if (!confirm(`‘${work.title}’ 작품과 모든 회차·설정을 삭제할까요?`)) return;
    await db.transaction(
      'rw',
      [
        db.works,
        db.chapters,
        db.snapshots,
        db.characters,
        db.relations,
        db.worldEntries,
        db.plotCards,
        db.foreshadows,
        db.ideas,
      ],
      async () => {
        await db.works.delete(work.id);
        await db.chapters.where('workId').equals(work.id).delete();
        await db.snapshots.where('workId').equals(work.id).delete();
        await db.characters.where('workId').equals(work.id).delete();
        await db.relations.where('workId').equals(work.id).delete();
        await db.worldEntries.where('workId').equals(work.id).delete();
        await db.plotCards.where('workId').equals(work.id).delete();
        await db.foreshadows.where('workId').equals(work.id).delete();
        await db.ideas.where('workId').equals(work.id).delete();
      }
    );
    onSaved('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(26, 26, 26, 0.35)' }}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto border rounded-[2px]"
        style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-4 py-2.5 border-b"
          style={{ borderColor: 'var(--border-line)' }}
        >
          <span className="font-semibold text-sm">{work ? '작품 정보 편집' : '새 작품 만들기'}</span>
          <button type="button" className="btn-white" onClick={onClose}>
            닫기
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="flex gap-4">
            {/* Cover upload */}
            <div className="w-24 shrink-0">
              <div
                className="w-24 h-32 border rounded-[2px] flex items-center justify-center overflow-hidden mb-1.5"
                style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
              >
                {coverImage ? (
                  <img src={coverImage} alt="표지" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>표지 없음</span>
                )}
              </div>
              <label className="btn-white block text-center cursor-pointer" style={{ padding: '2px 4px', fontSize: '11px' }}>
                표지 선택
                <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
              </label>
            </div>

            <div className="flex-1 space-y-2.5">
              <div>
                <label className="block mb-1 font-medium">작품 제목 *</label>
                <input
                  required
                  className="input-paper w-full"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="작품 제목을 입력하세요"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block mb-1 font-medium">장르</label>
                  <select
                    className="input-paper w-full"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value as Genre)}
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 font-medium">태그 (쉼표 구분)</label>
                  <input
                    className="input-paper w-full"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="회귀, 성장, 검술"
                  />
                </div>
              </div>
              <div>
                <label className="block mb-1 font-medium">연재 요일</label>
                <div className="flex gap-1">
                  {SCHEDULE_DAYS.map((d) => {
                    const active = scheduleDays.includes(d);
                    return (
                      <button
                        type="button"
                        key={d}
                        onClick={() => toggleDay(d)}
                        className={active ? 'btn-black' : 'btn-white'}
                        style={{ padding: '2px 7px', fontSize: '11px' }}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block mb-1 font-medium">시놉시스</label>
            <textarea
              rows={3}
              className="input-paper w-full resize-y"
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="작품의 핵심 로그라인과 줄거리를 적어두세요."
            />
          </div>

          <div>
            <label className="block mb-1 font-medium">전체 줄거리 (기승전결 / 3막 개요)</label>
            <textarea
              rows={4}
              className="input-paper w-full resize-y"
              value={overallPlot}
              onChange={(e) => setOverallPlot(e.target.value)}
              placeholder="1막 / 2막 / 3막의 큰 흐름을 정리해 두세요."
            />
          </div>
        </div>

        <div
          className="flex items-center justify-between px-4 py-2.5 border-t"
          style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          <div>
            {work && (
              <button type="button" className="btn-white" onClick={handleDelete}>
                작품 삭제
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-white" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="btn-black">
              {work ? '변경 저장' : '작품 생성'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
