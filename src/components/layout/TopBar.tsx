import React from 'react';
import type { Chapter, Work } from '../../types/models';

export type MainView = 'editor' | 'characters' | 'world' | 'plot' | 'stats';

interface Props {
  work: Work | null;
  chapter: Chapter | null;
  mainView: MainView;
  onChangeView: (view: MainView) => void;
  saveState: 'saved' | 'saving';
  todayChars: number;
  dailyGoal: number;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenSearch: () => void;
  onOpenExport: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

export const TopBar: React.FC<Props> = ({
  work,
  chapter,
  mainView,
  onChangeView,
  saveState,
  todayChars,
  dailyGoal,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  onOpenSearch,
  onOpenExport,
  onOpenSettings,
  onOpenShortcuts,
}) => {
  const goalPct = dailyGoal > 0 ? Math.min(100, Math.round((todayChars / dailyGoal) * 100)) : 0;

  const navItems: { id: MainView; label: string }[] = [
    { id: 'editor', label: '원고' },
    { id: 'characters', label: '캐릭터' },
    { id: 'world', label: '세계관' },
    { id: 'plot', label: '플롯·복선' },
    { id: 'stats', label: '통계' },
  ];

  return (
    <header
      className="h-10 px-3 border-b flex items-center justify-between gap-2 select-none shrink-0"
      style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-line)' }}
    >
      {/* Left: Sidebar toggle + Title breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={onToggleLeft}
          className="px-1.5 py-0.5 text-xs rounded-[2px] cursor-pointer"
          style={{
            color: leftOpen ? 'var(--text-main)' : 'var(--text-muted)',
            backgroundColor: leftOpen ? 'var(--bg-hover)' : 'transparent',
          }}
          title="왼쪽 사이드바 열기/닫기"
        >
          목록
        </button>
        <span className="text-xs font-semibold tracking-tight shrink-0" style={{ color: 'var(--text-main)' }}>
          소설공방
        </span>
        {work && (
          <div className="hidden md:flex items-center gap-1.5 text-xs truncate" style={{ color: 'var(--text-muted)' }}>
            <span>/</span>
            <span className="truncate max-w-[140px]" style={{ color: 'var(--text-main)' }}>
              {work.title}
            </span>
            {chapter && mainView === 'editor' && (
              <>
                <span>/</span>
                <span className="truncate max-w-[160px]">{chapter.title}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Center: Text navigation */}
      <nav className="flex items-center gap-0.5">
        {navItems.map((item) => {
          const active = mainView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChangeView(item.id)}
              className="px-2.5 py-1 text-xs rounded-[2px] cursor-pointer transition-colors"
              style={{
                color: active ? 'var(--accent)' : 'var(--text-muted)',
                fontWeight: active ? 600 : 400,
                backgroundColor: active ? 'var(--accent-bg)' : 'transparent',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Save status, Goal, Export, Settings, Right Panel */}
      <div className="flex items-center gap-2.5 shrink-0 text-xs">
        {/* Save status */}
        <span
          className="hidden sm:inline text-[11.5px]"
          style={{ color: saveState === 'saved' ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          {saveState === 'saved' ? '저장됨' : '저장 중…'}
        </span>

        {/* Chapter char count + daily goal bar */}
        <div
          className="hidden lg:flex items-center gap-2 pl-2 border-l"
          style={{ borderColor: 'var(--border-line)', color: 'var(--text-muted)' }}
          title={`오늘 ${todayChars.toLocaleString()}자 / 목표 ${dailyGoal.toLocaleString()}자 (${goalPct}%)`}
        >
          {chapter && (
            <span className="text-[11.5px]">
              {chapter.charCountWithSpace.toLocaleString()}자
            </span>
          )}
          <div className="flex items-center gap-1.5">
            <div
              className="w-16 h-1.5 rounded-[1px] overflow-hidden"
              style={{ backgroundColor: 'var(--bg-active)' }}
            >
              <div
                className="h-full"
                style={{ width: `${goalPct}%`, backgroundColor: 'var(--accent)' }}
              />
            </div>
            <span className="text-[11px]">{goalPct}%</span>
          </div>
        </div>

        <button
          onClick={onOpenSearch}
          className="text-xs px-1.5 py-0.5 cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
          title="전체 검색 (Ctrl+K / Ctrl+Shift+F)"
        >
          검색
        </button>
        <button onClick={onOpenExport} className="btn-white" style={{ padding: '2px 8px' }}>
          내보내기
        </button>
        <button
          onClick={onOpenSettings}
          className="text-xs px-1 py-0.5 cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          설정
        </button>
        <button
          onClick={onOpenShortcuts}
          className="hidden xl:inline text-xs px-1 py-0.5 cursor-pointer"
          style={{ color: 'var(--text-subtle)' }}
          title="단축키 목록 (Ctrl+/)"
        >
          ?
        </button>
        <button
          onClick={onToggleRight}
          className="px-1.5 py-0.5 text-xs rounded-[2px] cursor-pointer"
          style={{
            color: rightOpen ? 'var(--text-main)' : 'var(--text-muted)',
            backgroundColor: rightOpen ? 'var(--bg-hover)' : 'transparent',
          }}
          title="오른쪽 참조 패널 열기/닫기"
        >
          패널
        </button>
      </div>
    </header>
  );
};
