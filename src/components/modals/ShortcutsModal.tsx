import React from 'react';

interface Props {
  onClose: () => void;
}

const SHORTCUTS = [
  ['Ctrl + S', '현재 회차 수동 저장'],
  ['Ctrl + B / I / U', '굵게 / 기울임 / 밑줄'],
  ['Ctrl + Z / Y', '실행 취소 / 다시 실행'],
  ['Ctrl + F', '현재 원고 내 찾기'],
  ['Ctrl + H', '현재 원고 내 찾기 및 바꾸기'],
  ['Ctrl + K', '빠른 전체 검색 (원고·캐릭터·세계관)'],
  ['Ctrl + Shift + F', '전체 통합 검색 열기'],
  ['Ctrl + /', '단축키 목록 보기'],
];

export const ShortcutsModal: React.FC<Props> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-4"
    style={{ backgroundColor: 'rgba(26, 26, 26, 0.35)' }}
    onClick={onClose}
  >
    <div
      className="w-full max-w-md border rounded-[2px] text-xs"
      style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-line)' }}>
        <span className="font-semibold text-sm">키보드 단축키</span>
        <button className="btn-white" onClick={onClose}>닫기</button>
      </div>
      <div className="p-4 divide-y" style={{ borderColor: 'var(--border-line)' }}>
        {SHORTCUTS.map(([key, desc]) => (
          <div key={key} className="py-2 flex items-center justify-between">
            <span>{desc}</span>
            <kbd
              className="px-2 py-0.5 border rounded-[2px] text-[11px] font-mono"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-sidebar)' }}
            >
              {key}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  </div>
);
