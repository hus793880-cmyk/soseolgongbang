import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { db, recordDailyChars } from '../../db/database';
import type {
  AppSettings,
  Chapter,
  ChapterSnapshot,
  ChapterStatus,
  Character,
  SpellIssue,
  WorldEntry,
} from '../../types/models';
import { CHAPTER_STATUSES, EDITOR_FONTS } from '../../utils/templates';
import { countChars, htmlToPlainText, uid } from '../../utils/textUtils';
import { addWordToUserDictionary, checkKoreanSpelling } from '../../services/spellcheckService';
import {
  highlightPluginKey,
  mapTextOffsetsToDocPositions,
  ParagraphIndentExtension,
  SpellAndSearchExtension,
} from './editorExtensions';
import { VersionHistoryModal } from './VersionHistoryModal';

interface Props {
  chapter: Chapter;
  characters: Character[];
  worldEntries: WorldEntry[];
  settings: AppSettings;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSaveStateChange: (state: 'saved' | 'saving') => void;
  onSpellIssuesChange: (issues: SpellIssue[]) => void;
  onOpenSpellPanel: () => void;
  jumpToOffset?: { offset: number; length: number; ts: number } | null;
  insertTextRequest?: { text: string; ts: number } | null;
  onSelectedTextChange?: (text: string) => void;
  triggerFindMode?: { mode: 'find' | 'replace'; ts: number } | null;
}

export const ManuscriptEditor: React.FC<Props> = ({
  chapter,
  characters,
  worldEntries,
  settings,
  focusMode,
  onToggleFocusMode,
  onUpdateSettings,
  onSaveStateChange,
  onSpellIssuesChange,
  onOpenSpellPanel,
  jumpToOffset,
  insertTextRequest,
  onSelectedTextChange,
  triggerFindMode,
}) => {
  const [title, setTitle] = useState(chapter.title);
  const [status, setStatus] = useState<ChapterStatus>(chapter.status);
  const [memo, setMemo] = useState(chapter.memo);
  const [showMemo, setShowMemo] = useState(false);
  const [typewriterMode, setTypewriterMode] = useState(false);
  const [showTypography, setShowTypography] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  // Find & Replace
  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [matchCount, setMatchCount] = useState(0);

  // Spellcheck popover
  const [spellIssues, setSpellIssues] = useState<SpellIssue[]>([]);
  const [activeSpell, setActiveSpell] = useState<{
    issue: SpellIssue;
    x: number;
    y: number;
  } | null>(null);
  const [isCheckingSpell, setIsCheckingSpell] = useState(false);

  // @Character / [[World]] Autocomplete popup
  const [mentionPopup, setMentionPopup] = useState<{
    kind: 'character' | 'world';
    query: string;
    from: number;
    to: number;
    x: number;
    y: number;
  } | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);

  // Live char counts
  const [counts, setCounts] = useState(() => countChars(chapter.plainText));

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const spellTimerRef = useRef<number | null>(null);
  const lastSavedCharCountRef = useRef<number>(chapter.charCountWithSpace);
  const chapterIdRef = useRef<string>(chapter.id);

  const mentionItems = React.useMemo(() => {
    if (!mentionPopup) return [];
    const q = mentionPopup.query.trim().toLowerCase();
    if (mentionPopup.kind === 'character') {
      return characters
        .filter((c) => !q || c.name.toLowerCase().includes(q) || c.alias.toLowerCase().includes(q))
        .slice(0, 8)
        .map((c) => ({
          id: c.id,
          label: c.name,
          sub: c.alias || c.raceOrJob || c.status,
          color: c.colorTag,
          insertText: `@${c.name} `,
        }));
    }
    return worldEntries
      .filter((w) => !q || w.name.toLowerCase().includes(q) || w.category.toLowerCase().includes(q))
      .slice(0, 8)
      .map((w) => ({
        id: w.id,
        label: w.name,
        sub: w.category,
        color: undefined,
        insertText: `[[${w.name}]]`,
      }));
  }, [mentionPopup, characters, worldEntries]);

  const mentionStateRef = useRef({ popup: mentionPopup, items: mentionItems, idx: mentionIdx });
  mentionStateRef.current = { popup: mentionPopup, items: mentionItems, idx: mentionIdx };

  const fontCss =
    EDITOR_FONTS.find((f) => f.value === settings.editorFont)?.css ?? "'Noto Serif KR', serif";

  const saveChapterNow = useCallback(
    async (nextHtml: string, nextTitle: string, nextStatus: ChapterStatus, nextMemo: string) => {
      onSaveStateChange('saving');
      const plain = htmlToPlainText(nextHtml);
      const c = countChars(plain);
      setCounts(c);

      const delta = c.withSpace - lastSavedCharCountRef.current;
      if (delta > 0) {
        await recordDailyChars(delta);
      }
      lastSavedCharCountRef.current = c.withSpace;

      const now = Date.now();
      await db.chapters.update(chapterIdRef.current, {
        title: nextTitle,
        status: nextStatus,
        memo: nextMemo,
        contentHtml: nextHtml,
        plainText: plain,
        charCountWithSpace: c.withSpace,
        charCountNoSpace: c.noSpace,
        updatedAt: now,
      });
      await db.works.update(chapter.workId, { updatedAt: now });
      onSaveStateChange('saved');
    },
    [chapter.workId, onSaveStateChange]
  );

  const runSpellcheckOnDoc = useCallback(
    async (ed: ReturnType<typeof useEditor>, forceApi?: boolean) => {
      if (!ed || !settings.spellcheckEnabled) {
        setSpellIssues([]);
        onSpellIssuesChange([]);
        return;
      }
      setIsCheckingSpell(true);
      try {
        const { plainText, mapOffset } = mapTextOffsetsToDocPositions(ed.state.doc);
        const rawIssues = await checkKoreanSpelling(
          plainText,
          forceApi ?? settings.spellcheckUseApi
        );
        const mapped: SpellIssue[] = rawIssues.map((item) => ({
          ...item,
          from: mapOffset(item.textOffset),
          to: mapOffset(item.textOffset + item.textLength),
        }));
        setSpellIssues(mapped);
        onSpellIssuesChange(mapped);
        const tr = ed.state.tr.setMeta(highlightPluginKey, { spellIssues: mapped });
        ed.view.dispatch(tr);
      } finally {
        setIsCheckingSpell(false);
      }
    },
    [settings.spellcheckEnabled, settings.spellcheckUseApi, onSpellIssuesChange]
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Placeholder.configure({
        placeholder: '이곳에 이야기를 시작하세요… (@캐릭터이름 또는 [[설정명]]으로 자동 연결됩니다)',
      }),
      SpellAndSearchExtension,
      ParagraphIndentExtension,
    ],
    content: chapter.contentHtml,
    editorProps: {
      attributes: {
        spellcheck: settings.spellcheckEnabled ? 'true' : 'false',
      },
      handleKeyDown: (view, event) => {
        const { popup, items, idx } = mentionStateRef.current;
        if (!popup || items.length === 0) return false;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setMentionIdx((prev) => (prev + 1) % items.length);
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setMentionIdx((prev) => (prev - 1 + items.length) % items.length);
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault();
          const chosen = items[idx] ?? items[0];
          if (chosen) {
            const tr = view.state.tr.insertText(chosen.insertText, popup.from, popup.to);
            view.dispatch(tr);
            setMentionPopup(null);
          }
          return true;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setMentionPopup(null);
          return true;
        }
        return false;
      },
      handleClick: (view, _pos, event) => {
        const target = event.target as HTMLElement | null;
        const spellId = target?.getAttribute?.('data-spell-id');
        if (spellId && target) {
          const pluginState = highlightPluginKey.getState(view.state);
          const found = pluginState?.spellIssues.find((s: SpellIssue) => s.id === spellId);
          if (found) {
            const rect = target.getBoundingClientRect();
            setActiveSpell({
              issue: found,
              x: Math.min(rect.left, window.innerWidth - 270),
              y: rect.bottom + 6,
            });
            return true;
          }
        }
        setActiveSpell(null);
    setMentionPopup(null);
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const plain = htmlToPlainText(html);
      setCounts(countChars(plain));
      onSaveStateChange('saving');

      // Detect @character or [[world]] mention trigger
      const { from, empty } = ed.state.selection;
      if (empty && from > 0) {
        const $pos = ed.state.doc.resolve(from);
        const textBefore = $pos.parent.textBetween(0, $pos.parentOffset, '\n');
        const charMatch = textBefore.match(/@([가-힣a-zA-Z0-9_]{0,20})$/);
        const worldMatch = textBefore.match(/\[\[([^\[\]\n]{0,24})$/);
        if (charMatch) {
          const coords = ed.view.coordsAtPos(from);
          setMentionPopup({
            kind: 'character',
            query: charMatch[1],
            from: from - charMatch[0].length,
            to: from,
            x: Math.min(coords.left, window.innerWidth - 260),
            y: coords.bottom + 6,
          });
          setMentionIdx(0);
        } else if (worldMatch) {
          const coords = ed.view.coordsAtPos(from);
          setMentionPopup({
            kind: 'world',
            query: worldMatch[1],
            from: from - worldMatch[0].length,
            to: from,
            x: Math.min(coords.left, window.innerWidth - 260),
            y: coords.bottom + 6,
          });
          setMentionIdx(0);
        } else {
          setMentionPopup(null);
        }
      } else {
        setMentionPopup(null);
      }

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveChapterNow(html, titleRef.current, statusRef.current, memoRef.current);
      }, settings.autoSaveMs || 2000);

      // 800ms debounced spellcheck
      if (settings.spellcheckEnabled) {
        if (spellTimerRef.current) window.clearTimeout(spellTimerRef.current);
        spellTimerRef.current = window.setTimeout(() => {
          runSpellcheckOnDoc(ed);
        }, 800);
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      if (onSelectedTextChange) {
        const { from, to } = ed.state.selection;
        onSelectedTextChange(from < to ? ed.state.doc.textBetween(from, to, '\n') : '');
      }
      if (typewriterMode && scrollContainerRef.current) {
        const coords = ed.view.coordsAtPos(ed.state.selection.head);
        const container = scrollContainerRef.current;
        const rect = container.getBoundingClientRect();
        const targetY = rect.top + rect.height * 0.45;
        const diff = coords.top - targetY;
        if (Math.abs(diff) > 18) {
          container.scrollBy({ top: diff, behavior: 'smooth' });
        }
      }
    },
  });

  // Keep refs fresh for debounced auto-save
  const titleRef = useRef(title);
  const statusRef = useRef(status);
  const memoRef = useRef(memo);
  titleRef.current = title;
  statusRef.current = status;
  memoRef.current = memo;

  // Sync when switching chapters
  useEffect(() => {
    chapterIdRef.current = chapter.id;
    setTitle(chapter.title);
    setStatus(chapter.status);
    setMemo(chapter.memo);
    setCounts(countChars(chapter.plainText));
    lastSavedCharCountRef.current = chapter.charCountWithSpace;
    setActiveSpell(null);
    setMentionPopup(null);
    if (editor && editor.getHTML() !== chapter.contentHtml) {
      editor.commands.setContent(chapter.contentHtml, false);
    }
    if (editor && settings.spellcheckEnabled) {
      const t = window.setTimeout(() => runSpellcheckOnDoc(editor), 400);
      return () => window.clearTimeout(t);
    }
  }, [chapter.id, editor]);

  // 30-minute auto snapshot
  useEffect(() => {
    const interval = window.setInterval(async () => {
      if (!editor) return;
      const html = editor.getHTML();
      const plain = htmlToPlainText(html);
      const c = countChars(plain);
      const latest = await db.snapshots
        .where('chapterId')
        .equals(chapterIdRef.current)
        .reverse()
        .sortBy('createdAt');
      if (latest[0] && latest[0].plainText === plain) return;
      await db.snapshots.put({
        id: uid('snap'),
        chapterId: chapterIdRef.current,
        workId: chapter.workId,
        title: titleRef.current,
        contentHtml: html,
        plainText: plain,
        charCountWithSpace: c.withSpace,
        note: '자동 스냅샷',
        isAuto: true,
        createdAt: Date.now(),
      });
    }, 30 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [editor, chapter.workId]);

  // Keyboard shortcuts: Ctrl+S, Ctrl+F, Ctrl+H
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (editor) {
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveChapterNow(editor.getHTML(), titleRef.current, statusRef.current, memoRef.current);
        }
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setFindOpen(true);
        setReplaceOpen(true);
      } else if (e.key === 'Escape' && findOpen) {
        setFindOpen(false);
        setSearchQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor, saveChapterNow, findOpen]);

  // External triggers for Find/Replace
  useEffect(() => {
    if (!triggerFindMode) return;
    setFindOpen(true);
    if (triggerFindMode.mode === 'replace') setReplaceOpen(true);
  }, [triggerFindMode]);

  // Update search decorations
  useEffect(() => {
    if (!editor) return;
    const tr = editor.state.tr.setMeta(highlightPluginKey, {
      searchQuery: findOpen ? searchQuery : '',
      activeMatchIndex: activeMatchIdx,
    });
    editor.view.dispatch(tr);
    const st = highlightPluginKey.getState(editor.state);
    setMatchCount(st?.searchMatchCount ?? 0);
  }, [editor, searchQuery, activeMatchIdx, findOpen]);

  // Jump to offset (from spell panel or search)
  useEffect(() => {
    if (!editor || !jumpToOffset) return;
    const { mapOffset } = mapTextOffsetsToDocPositions(editor.state.doc);
    const from = mapOffset(jumpToOffset.offset);
    const to = mapOffset(jumpToOffset.offset + jumpToOffset.length);
    if (from >= 1 && to <= editor.state.doc.content.size) {
      editor.chain().focus().setTextSelection({ from, to }).scrollIntoView().run();
    }
  }, [editor, jumpToOffset]);

  // Insert text from AI suggestion
  useEffect(() => {
    if (!editor || !insertTextRequest?.text) return;
    const paragraphs = insertTextRequest.text
      .split('\n')
      .filter((l) => l.trim().length > 0)
      .map((l) => `<p>${l.replace(/</g, '&lt;')}</p>`)
      .join('');
    editor.chain().focus().insertContent(paragraphs).run();
  }, [editor, insertTextRequest]);

  const navigateMatch = (dir: 1 | -1) => {
    if (!editor || matchCount === 0) return;
    const nextIdx = (activeMatchIdx + dir + matchCount) % matchCount;
    setActiveMatchIdx(nextIdx);
    const st = highlightPluginKey.getState(editor.state);
    const match = st?.searchMatches[nextIdx];
    if (match) {
      editor.chain().focus().setTextSelection(match).scrollIntoView().run();
    }
  };

  const replaceOne = () => {
    if (!editor || !searchQuery) return;
    const st = highlightPluginKey.getState(editor.state);
    const match = st?.searchMatches[activeMatchIdx];
    if (!match) return;
    editor
      .chain()
      .focus()
      .insertContentAt({ from: match.from, to: match.to }, replaceQuery)
      .run();
  };

  const replaceAll = () => {
    if (!editor || !searchQuery) return;
    const st = highlightPluginKey.getState(editor.state);
    const matches: { from: number; to: number }[] = st?.searchMatches ?? [];
    if (matches.length === 0) return;
    const tr = editor.state.tr;
    // Apply from end to start so positions stay valid
    for (let i = matches.length - 1; i >= 0; i--) {
      tr.insertText(replaceQuery, matches[i].from, matches[i].to);
    }
    editor.view.dispatch(tr);
  };

  const applySpellSuggestion = (issue: SpellIssue, replacement: string) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContentAt({ from: issue.from, to: issue.to }, replacement)
      .run();
    setActiveSpell(null);
    setMentionPopup(null);
    window.setTimeout(() => runSpellcheckOnDoc(editor), 200);
  };

  const ignoreSpellWord = async (word: string) => {
    await addWordToUserDictionary(word);
    setActiveSpell(null);
    setMentionPopup(null);
    if (editor) runSpellcheckOnDoc(editor);
  };

  const toggleIndent = (delta: 1 | -1) => {
    if (!editor) return;
    const attrs = editor.getAttributes('paragraph');
    const next = Math.max(0, Math.min(4, (Number(attrs.indent) || 0) + delta));
    editor.chain().focus().updateAttributes('paragraph', { indent: next }).run();
  };

  const handleMetaUpdate = (
    nextTitle: string,
    nextStatus: ChapterStatus,
    nextMemo: string
  ) => {
    setTitle(nextTitle);
    setStatus(nextStatus);
    setMemo(nextMemo);
    if (editor) {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveChapterNow(editor.getHTML(), nextTitle, nextStatus, nextMemo);
      }, 600);
    }
  };

  const handleRestoreSnapshot = (snap: ChapterSnapshot) => {
    if (!editor) return;
    editor.commands.setContent(snap.contentHtml, false);
    saveChapterNow(snap.contentHtml, title, status, memo);
  };

  if (!editor) return null;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 relative" style={{ backgroundColor: 'var(--bg-paper)' }}>
      {/* Quiet text-based formatting bar */}
      <div
        className="flex items-center justify-between flex-wrap gap-1 px-4 py-1.5 border-b text-xs select-none"
        style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-paper)' }}
      >
        <div className="flex items-center flex-wrap gap-0.5">
          <ToolbarBtn active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} title="굵게 (Ctrl+B)">
            <strong>B</strong>
          </ToolbarBtn>
          <ToolbarBtn active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} title="기울임 (Ctrl+I)">
            <em>I</em>
          </ToolbarBtn>
          <ToolbarBtn active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} title="밑줄 (Ctrl+U)">
            <span className="underline">U</span>
          </ToolbarBtn>
          <ToolbarBtn active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} title="취소선">
            <span className="line-through">S</span>
          </ToolbarBtn>

          <Divider />

          <ToolbarBtn active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
            H1
          </ToolbarBtn>
          <ToolbarBtn active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
            H2
          </ToolbarBtn>
          <ToolbarBtn active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
            H3
          </ToolbarBtn>

          <Divider />

          <ToolbarBtn active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
            인용
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().setHorizontalRule().run()}>
            구분선
          </ToolbarBtn>
          <ToolbarBtn active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            목록
          </ToolbarBtn>
          <ToolbarBtn onClick={() => toggleIndent(1)} title="들여쓰기">
            들여쓰기
          </ToolbarBtn>
          <ToolbarBtn onClick={() => toggleIndent(-1)} title="내어쓰기">
            내어쓰기
          </ToolbarBtn>

          <Divider />

          <ToolbarBtn onClick={() => editor.chain().focus().undo().run()} title="실행 취소 (Ctrl+Z)">
            실행취소
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().redo().run()} title="다시 실행 (Ctrl+Y)">
            다시실행
          </ToolbarBtn>
        </div>

        <div className="flex items-center gap-1 relative">
          <ToolbarBtn
            active={findOpen}
            onClick={() => {
              setFindOpen((v) => !v);
              setReplaceOpen(false);
            }}
          >
            찾기
          </ToolbarBtn>
          <ToolbarBtn
            active={typewriterMode}
            onClick={() => setTypewriterMode((v) => !v)}
            title="현재 커서 줄을 화면 중앙에 고정"
          >
            타자기
          </ToolbarBtn>
          <ToolbarBtn active={focusMode} onClick={onToggleFocusMode}>
            집중
          </ToolbarBtn>
          <ToolbarBtn
            onClick={async () => {
              await runSpellcheckOnDoc(editor, settings.spellcheckUseApi);
              onOpenSpellPanel();
            }}
          >
            {isCheckingSpell ? '검사 중…' : `맞춤법${spellIssues.length > 0 ? `(${spellIssues.length})` : ''}`}
          </ToolbarBtn>
          <ToolbarBtn onClick={() => setShowVersions(true)}>버전</ToolbarBtn>
          <ToolbarBtn active={showTypography} onClick={() => setShowTypography((v) => !v)}>
            서식
          </ToolbarBtn>

          {/* Typography Popover */}
          {showTypography && (
            <div
              className="absolute right-0 top-8 z-30 w-64 p-3 border rounded-[2px] space-y-2.5"
              style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
            >
              <div>
                <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>글꼴</div>
                <select
                  className="input-paper w-full"
                  value={settings.editorFont}
                  onChange={(e) => onUpdateSettings({ editorFont: e.target.value as AppSettings['editorFont'] })}
                >
                  {EDITOR_FONTS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  <span>글자 크기</span>
                  <span>{settings.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={22}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                  className="w-full accent-[#1A1A1A]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  <span>줄간격</span>
                  <span>{settings.lineHeight.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={2.0}
                  step={0.1}
                  value={settings.lineHeight}
                  onChange={(e) => onUpdateSettings({ lineHeight: Number(e.target.value) })}
                  className="w-full accent-[#1A1A1A]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  <span>문단 간격</span>
                  <span>{settings.paragraphSpacing.toFixed(1)}em</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.6}
                  step={0.1}
                  value={settings.paragraphSpacing}
                  onChange={(e) => onUpdateSettings({ paragraphSpacing: Number(e.target.value) })}
                  className="w-full accent-[#1A1A1A]"
                />
              </div>
              <div className="pt-1 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-line)' }}>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>화면 테마</span>
                <div className="flex gap-1">
                  {(['paper', 'light', 'dark'] as const).map((t) => (
                    <button
                      key={t}
                      className={settings.theme === t ? 'btn-black' : 'btn-white'}
                      style={{ padding: '2px 7px', fontSize: '11px' }}
                      onClick={() => onUpdateSettings({ theme: t })}
                    >
                      {t === 'paper' ? '종이' : t === 'light' ? '라이트' : '다크'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Find & Replace bar */}
      {findOpen && (
        <div
          className="flex flex-wrap items-center gap-2 px-4 py-2 border-b text-xs"
          style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          <input
            autoFocus
            className="input-paper w-48"
            placeholder="찾을 내용"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setActiveMatchIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') navigateMatch(e.shiftKey ? -1 : 1);
            }}
          />
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {matchCount > 0 ? `${activeMatchIdx + 1}/${matchCount}` : '0건'}
          </span>
          <button className="btn-white" onClick={() => navigateMatch(-1)}>이전</button>
          <button className="btn-white" onClick={() => navigateMatch(1)}>다음</button>
          <button className="btn-gray" onClick={() => setReplaceOpen((v) => !v)}>
            바꾸기 {replaceOpen ? '접기' : '열기'}
          </button>
          {replaceOpen && (
            <>
              <input
                className="input-paper w-44"
                placeholder="바꿀 내용"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
              />
              <button className="btn-white" onClick={replaceOne}>바꾸기</button>
              <button className="btn-black" onClick={replaceAll}>모두 바꾸기</button>
            </>
          )}
          <button
            className="ml-auto text-xs underline"
            style={{ color: 'var(--text-muted)' }}
            onClick={() => {
              setFindOpen(false);
              setSearchQuery('');
            }}
          >
            닫기
          </button>
        </div>
      )}

      {/* Seamless paper manuscript area */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto"
        onClick={() => {
          if (showTypography) setShowTypography(false);
        }}
      >
        <div
          className="mx-auto px-6 sm:px-14 pt-10 pb-28"
          style={{ maxWidth: focusMode ? '780px' : '740px' }}
        >
          {/* Chapter title & status inline */}
          <div className="flex items-center justify-between gap-3 pb-4 mb-6 border-b" style={{ borderColor: 'var(--border-line)' }}>
            <input
              className="flex-1 bg-transparent outline-none font-bold text-xl sm:text-2xl"
              style={{ fontFamily: fontCss, color: 'var(--text-main)' }}
              value={title}
              onChange={(e) => handleMetaUpdate(e.target.value, status, memo)}
              placeholder="회차 제목을 입력하세요"
            />
            <select
              className="input-paper text-xs"
              value={status}
              onChange={(e) => handleMetaUpdate(title, e.target.value as ChapterStatus, memo)}
              aria-label="회차 상태"
            >
              {CHAPTER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Tiptap content directly on paper background */}
          <div
            className="manuscript-editor"
            style={
              {
                fontFamily: fontCss,
                fontSize: `${settings.fontSize}px`,
                lineHeight: settings.lineHeight,
                '--editor-paragraph-spacing': `${settings.paragraphSpacing}em`,
              } as React.CSSProperties
            }
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* @Character / [[World]] Autocomplete popover */}
      {mentionPopup && (
        <div
          className="fixed z-40 w-60 border rounded-[2px] text-xs overflow-hidden"
          style={{
            left: Math.max(12, mentionPopup.x),
            top: Math.min(mentionPopup.y, window.innerHeight - 240),
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div
            className="px-2.5 py-1.5 border-b flex items-center justify-between text-[11px]"
            style={{
              borderColor: 'var(--border-line)',
              backgroundColor: 'var(--bg-sidebar)',
              color: 'var(--text-muted)',
            }}
          >
            <span>
              {mentionPopup.kind === 'character' ? '캐릭터 삽입 (@)' : '세계관 연결 ([[ ]])'}
            </span>
            <span>↑↓ · Enter</span>
          </div>
          {mentionItems.length === 0 ? (
            <div className="px-2.5 py-2 text-[11px]" style={{ color: 'var(--text-subtle)' }}>
              일치하는 항목이 없습니다.
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto">
              {mentionItems.map((item, idx) => {
                const active = idx === mentionIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editor
                        .chain()
                        .focus()
                        .insertContentAt(
                          { from: mentionPopup.from, to: mentionPopup.to },
                          item.insertText
                        )
                        .run();
                      setMentionPopup(null);
                    }}
                    onMouseEnter={() => setMentionIdx(idx)}
                    className="w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer border-b last:border-b-0"
                    style={{
                      borderColor: 'var(--border-line)',
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {item.color && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                      )}
                      <span className="font-medium truncate">{item.label}</span>
                    </div>
                    <span className="text-[10.5px] truncate shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {item.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Inline spellcheck correction popover */}
      {activeSpell && (
        <div
          className="fixed z-40 w-64 p-2.5 border rounded-[2px] text-xs"
          style={{
            left: Math.max(12, activeSpell.x),
            top: Math.min(activeSpell.y, window.innerHeight - 170),
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-semibold">
              {activeSpell.issue.type === 'spacing'
                ? '띄어쓰기'
                : activeSpell.issue.type === 'particle'
                ? '조사'
                : '맞춤법'}
            </span>
            <button
              className="text-[11px]"
              style={{ color: 'var(--text-muted)' }}
              onClick={() => setActiveSpell(null)}
            >
              닫기
            </button>
          </div>
          <p className="text-[11.5px] mb-2" style={{ color: 'var(--text-muted)' }}>
            {activeSpell.issue.message}
          </p>
          <div className="flex flex-wrap gap-1 mb-2">
            {activeSpell.issue.suggestions.length > 0 ? (
              activeSpell.issue.suggestions.map((sug) => (
                <button
                  key={sug}
                  className="btn-black"
                  style={{ padding: '2px 8px', fontSize: '11.5px' }}
                  onClick={() => applySpellSuggestion(activeSpell.issue, sug)}
                >
                  {sug}
                </button>
              ))
            ) : (
              <span className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>
                교정 후보 없음
              </span>
            )}
          </div>
          <button
            className="btn-white w-full"
            style={{ padding: '2px 6px', fontSize: '11px' }}
            onClick={() => ignoreSpellWord(activeSpell.issue.wrongText)}
          >
            ‘{activeSpell.issue.wrongText}’ 사용자 사전에 추가
          </button>
        </div>
      )}

      {/* Collapsible Chapter Memo drawer */}
      {showMemo && (
        <div
          className="border-t px-4 py-2.5"
          style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium">회차 메모</span>
            <button className="text-xs underline" style={{ color: 'var(--text-muted)' }} onClick={() => setShowMemo(false)}>
              접기
            </button>
          </div>
          <textarea
            rows={2}
            className="input-paper w-full resize-y"
            placeholder="이 회차의 핵심 전개, 수정할 점, 작가 메모를 남겨두세요."
            value={memo}
            onChange={(e) => handleMetaUpdate(title, status, e.target.value)}
          />
        </div>
      )}

      {/* Quiet bottom status bar */}
      <div
        className="flex items-center justify-between flex-wrap gap-2 px-4 py-1.5 border-t text-[11.5px]"
        style={{ borderColor: 'var(--border-line)', color: 'var(--text-muted)', backgroundColor: 'var(--bg-paper)' }}
      >
        <div className="flex items-center flex-wrap gap-3">
          <span>공백 포함 <strong style={{ color: 'var(--text-main)' }}>{counts.withSpace.toLocaleString()}</strong>자</span>
          <span>공백 제외 <strong style={{ color: 'var(--text-main)' }}>{counts.noSpace.toLocaleString()}</strong>자</span>
          <span>원고지 <strong style={{ color: 'var(--text-main)' }}>{counts.manuscriptPages}</strong>매</span>
          <span>연재 분량 <strong style={{ color: 'var(--text-main)' }}>{counts.serialRatio}</strong>화</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="underline cursor-pointer"
            style={{ color: memo ? 'var(--accent)' : 'var(--text-muted)' }}
            onClick={() => setShowMemo((v) => !v)}
          >
            회차 메모{memo ? ' 있음' : ''}
          </button>
        </div>
      </div>

      {showVersions && (
        <VersionHistoryModal
          chapter={chapter}
          onRestore={handleRestoreSnapshot}
          onClose={() => setShowVersions(false)}
        />
      )}
    </div>
  );
};

const ToolbarBtn: React.FC<{
  active?: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}> = ({ active, onClick, title, children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className="px-2 py-1 rounded-[2px] text-[12px] cursor-pointer transition-colors"
    style={{
      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
      color: active ? 'var(--text-main)' : 'var(--text-muted)',
      fontWeight: active ? 600 : 400,
    }}
  >
    {children}
  </button>
);

const Divider = () => (
  <span className="inline-block w-[1px] h-3.5 mx-1" style={{ backgroundColor: 'var(--border-line)' }} />
);
