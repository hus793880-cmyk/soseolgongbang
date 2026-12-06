import React, { useRef, useState } from 'react';
import type { Chapter, Work } from '../../types/models';
import {
  exportChapterDocx,
  exportChapterPdf,
  exportChapterTxt,
  exportFullBackupJson,
  exportWorkEpub,
  exportWorkZip,
  importFullBackupJson,
} from '../../services/exportImportService';

interface Props {
  work: Work | null;
  chapter: Chapter | null;
  chapters: Chapter[];
  onClose: () => void;
}

export const ExportModal: React.FC<Props> = ({ work, chapter, chapters, onClose }) => {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const lastBackupDate = localStorage.getItem('soseolgongbang_daily_backup_date');

  const runAction = async (label: string, fn: () => void | Promise<void>) => {
    try {
      setStatusMsg(`${label} 진행 중…`);
      await fn();
      setStatusMsg(`${label} 완료되었습니다.`);
    } catch (err) {
      setStatusMsg(`오류: ${err instanceof Error ? err.message : '실패했습니다.'}`);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runAction('전체 JSON 백업 복원', () => importFullBackupJson(file));
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(26, 26, 26, 0.35)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg border rounded-[2px] text-xs"
        style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-line)' }}>
          <span className="font-semibold text-sm">내보내기 · 백업</span>
          <button className="btn-white" onClick={onClose}>닫기</button>
        </div>

        <div className="p-4 space-y-4">
          {/* Current Chapter */}
          <div className="space-y-2">
            <div className="font-semibold">현재 회차 내보내기</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {work && chapter ? `${work.title} — ${chapter.title}` : '선택된 회차가 없습니다.'}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className="btn-black"
                disabled={!work || !chapter}
                onClick={() => work && chapter && runAction('TXT 내보내기', () => exportChapterTxt(work, chapter))}
              >
                TXT 저장
              </button>
              <button
                className="btn-black"
                disabled={!work || !chapter}
                onClick={() => work && chapter && runAction('DOCX 내보내기', () => exportChapterDocx(work, chapter))}
              >
                DOCX 저장
              </button>
              <button
                className="btn-white"
                disabled={!work || !chapter}
                onClick={() => work && chapter && runAction('PDF 인쇄/저장', () => exportChapterPdf(work, chapter))}
              >
                PDF 인쇄·저장
              </button>
            </div>
          </div>

          {/* Whole Work */}
          <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-line)' }}>
            <div className="font-semibold">작품 전체 내보내기 ({chapters.length}화)</div>
            <div className="flex flex-wrap gap-2">
              <button
                className="btn-white"
                disabled={!work || chapters.length === 0}
                onClick={() => work && runAction('EPUB 전자책 내보내기', () => exportWorkEpub(work, chapters))}
              >
                EPUB 저장
              </button>
              <button
                className="btn-white"
                disabled={!work || chapters.length === 0}
                onClick={() => work && runAction('작품 전체 ZIP 내보내기', () => exportWorkZip(work, chapters))}
              >
                작품 전체 ZIP
              </button>
            </div>
          </div>

          {/* Full JSON Backup */}
          <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-line)' }}>
            <div className="font-semibold">전체 데이터 백업 · 복원 (JSON)</div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              모든 작품, 회차, 캐릭터, 세계관, 복선, 플롯, 통계를 JSON 파일 하나로 백업합니다.
              {lastBackupDate && ` (최근 자동 로컬 백업: ${lastBackupDate})`}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                className="btn-gray"
                onClick={() => runAction('전체 JSON 백업', () => exportFullBackupJson().then(() => undefined))}
              >
                전체 백업 JSON 다운로드
              </button>
              <button className="btn-white" onClick={() => backupInputRef.current?.click()}>
                JSON 백업 불러오기
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImportBackup}
              />
            </div>
          </div>

          {statusMsg && (
            <div
              className="p-2 border rounded-[2px] text-[11.5px]"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-sidebar)' }}
            >
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
