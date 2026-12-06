import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, getTodayKey } from './db/database';
import { seedInitialDataIfEmpty } from './db/seedData';
import { runDailyAutoBackupIfNeeded } from './services/exportImportService';
import type { AppSettings, SpellIssue, Work } from './types/models';
import { TopBar, type MainView } from './components/layout/TopBar';
import { LeftSidebar } from './components/sidebar/LeftSidebar';
import { RightPanel, type RightTab } from './components/sidebar/RightPanel';
import { ManuscriptEditor } from './components/editor/ManuscriptEditor';
import { CharacterManager } from './components/characters/CharacterManager';
import { WorldManager } from './components/world/WorldManager';
import { PlotManager } from './components/plot/PlotManager';
import { StatsDashboard } from './components/stats/StatsDashboard';
import { WorkModal } from './components/sidebar/WorkModal';
import { GlobalSearchModal } from './components/search/GlobalSearchModal';
import { ExportModal } from './components/modals/ExportModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { ShortcutsModal } from './components/modals/ShortcutsModal';

export default function App() {
  const [ready, setReady] = useState(false);
  const [selectedWorkId, setSelectedWorkId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [mainView, setMainView] = useState<MainView>('editor');

  // Panels & focus mode
  const [leftOpen, setLeftOpen] = useState(() => window.innerWidth >= 1024);
  const [rightOpen, setRightOpen] = useState(() => window.innerWidth >= 1280);
  const [rightTab, setRightTab] = useState<RightTab>('characters');
  const [focusMode, setFocusMode] = useState(false);

  // Modals
  const [workModalTarget, setWorkModalTarget] = useState<Work | null | undefined>(undefined);
  const [searchOpen, setSearchOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Deep-link selections
  const [focusCharId, setFocusCharId] = useState<string | null>(null);
  const [focusWorldId, setFocusWorldId] = useState<string | null>(null);

  // Editor bridges
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [spellIssues, setSpellIssues] = useState<SpellIssue[]>([]);
  const [jumpToOffset, setJumpToOffset] = useState<{ offset: number; length: number; ts: number } | null>(null);
  const [insertTextRequest, setInsertTextRequest] = useState<{ text: string; ts: number } | null>(null);
  const [selectedText, setSelectedText] = useState('');

  // Initialize DB + seed sample data + daily auto backup
  useEffect(() => {
    (async () => {
      await seedInitialDataIfEmpty();
      await runDailyAutoBackupIfNeeded(getTodayKey());
      setReady(true);
    })();
  }, []);

  // Live queries from IndexedDB
  const settings = useLiveQuery(() => db.settings.get('default'), []) ?? DEFAULT_SETTINGS;
  const works = useLiveQuery(() => db.works.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allChapters = useLiveQuery(() => db.chapters.toArray(), []) ?? [];
  const dailyStats = useLiveQuery(() => db.dailyStats.toArray(), []) ?? [];

  const activeWorkId = selectedWorkId ?? works[0]?.id ?? null;

  const workChapters = useMemo(
    () =>
      allChapters
        .filter((c) => c.workId === activeWorkId)
        .sort((a, b) => a.order - b.order),
    [allChapters, activeWorkId]
  );

  const activeChapterId = useMemo(() => {
    if (selectedChapterId && workChapters.some((c) => c.id === selectedChapterId)) {
      return selectedChapterId;
    }
    return workChapters[0]?.id ?? null;
  }, [selectedChapterId, workChapters]);

  const currentWork = useMemo(
    () => works.find((w) => w.id === activeWorkId) ?? null,
    [works, activeWorkId]
  );
  const currentChapter = useMemo(
    () => workChapters.find((c) => c.id === activeChapterId) ?? null,
    [workChapters, activeChapterId]
  );

  const characters =
    useLiveQuery(
      () => (activeWorkId ? db.characters.where('workId').equals(activeWorkId).toArray() : []),
      [activeWorkId]
    ) ?? [];
  const relations =
    useLiveQuery(
      () => (activeWorkId ? db.relations.where('workId').equals(activeWorkId).toArray() : []),
      [activeWorkId]
    ) ?? [];
  const worldEntries =
    useLiveQuery(
      () => (activeWorkId ? db.worldEntries.where('workId').equals(activeWorkId).toArray() : []),
      [activeWorkId]
    ) ?? [];
  const plotCards =
    useLiveQuery(
      () => (activeWorkId ? db.plotCards.where('workId').equals(activeWorkId).toArray() : []),
      [activeWorkId]
    ) ?? [];
  const foreshadows =
    useLiveQuery(
      () => (activeWorkId ? db.foreshadows.where('workId').equals(activeWorkId).toArray() : []),
      [activeWorkId]
    ) ?? [];
  const ideas =
    useLiveQuery(
      () => (activeWorkId ? db.ideas.where('workId').equals(activeWorkId).toArray() : []),
      [activeWorkId]
    ) ?? [];

  const todayKey = getTodayKey();
  const todayChars = dailyStats.find((d) => d.date === todayKey)?.charsWritten ?? 0;

  // Apply theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  // Global keyboard shortcuts: Ctrl+K, Ctrl+Shift+F, Ctrl+/
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const current = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
    await db.settings.put({ ...current, ...patch });
  };

  const handleToggleFocusMode = () => {
    setFocusMode((prev) => {
      const next = !prev;
      if (next) {
        setLeftOpen(false);
        setRightOpen(false);
      } else if (window.innerWidth >= 1024) {
        setLeftOpen(true);
      }
      return next;
    });
  };

  const jumpToChapter = (chapterId: string) => {
    setSelectedChapterId(chapterId);
    setMainView('editor');
  };

  if (!ready) {
    return (
      <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
        소설공방을 준비하는 중…
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-paper)' }}>
      <TopBar
        work={currentWork}
        chapter={currentChapter}
        mainView={mainView}
        onChangeView={setMainView}
        saveState={saveState}
        todayChars={todayChars}
        dailyGoal={settings.dailyGoalChars}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <div className="flex-1 flex min-h-0 relative">
        {/* Left Sidebar */}
        {leftOpen && (
          <LeftSidebar
            works={works}
            selectedWorkId={activeWorkId}
            chapters={workChapters}
            selectedChapterId={activeChapterId}
            onSelectWork={(wid) => {
              setSelectedWorkId(wid);
              setSelectedChapterId(null);
            }}
            onSelectChapter={(cid) => {
              setSelectedChapterId(cid);
              setMainView('editor');
            }}
            onNewWork={() => setWorkModalTarget(null)}
            onEditWork={(w) => setWorkModalTarget(w)}
          />
        )}

        {/* Center Main Area */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {mainView === 'editor' && (
            currentChapter ? (
              <ManuscriptEditor
                chapter={currentChapter}
                characters={characters}
                worldEntries={worldEntries}
                settings={settings}
                focusMode={focusMode}
                onToggleFocusMode={handleToggleFocusMode}
                onUpdateSettings={updateSettings}
                onSaveStateChange={setSaveState}
                onSpellIssuesChange={setSpellIssues}
                onOpenSpellPanel={() => {
                  setRightOpen(true);
                  setRightTab('spell');
                }}
                jumpToOffset={jumpToOffset}
                insertTextRequest={insertTextRequest}
                onSelectedTextChange={setSelectedText}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                <p>선택된 회차가 없습니다. 왼쪽 목록에서 새 작품이나 회차를 만들어 주세요.</p>
                <button className="btn-black" onClick={() => setWorkModalTarget(null)}>
                  + 새 작품 만들기
                </button>
              </div>
            )
          )}

          {mainView === 'characters' && activeWorkId && (
            <CharacterManager
              workId={activeWorkId}
              characters={characters}
              relations={relations}
              chapters={workChapters}
              settings={settings}
              initialSelectedId={focusCharId}
              onJumpToChapter={jumpToChapter}
            />
          )}

          {mainView === 'world' && activeWorkId && (
            <WorldManager
              workId={activeWorkId}
              entries={worldEntries}
              characters={characters}
              chapters={workChapters}
              settings={settings}
              initialSelectedId={focusWorldId}
              onJumpToChapter={jumpToChapter}
            />
          )}

          {mainView === 'plot' && currentWork && (
            <PlotManager
              work={currentWork}
              chapters={workChapters}
              plotCards={plotCards}
              foreshadows={foreshadows}
              ideas={ideas}
              settings={settings}
              onJumpToChapter={jumpToChapter}
            />
          )}

          {mainView === 'stats' && (
            <StatsDashboard
              works={works}
              allChapters={allChapters}
              currentWorkChapters={workChapters}
              dailyStats={dailyStats}
              dailyGoal={settings.dailyGoalChars}
            />
          )}
        </main>

        {/* Right Reference Panel */}
        {rightOpen && (
          <RightPanel
            activeTab={rightTab}
            onChangeTab={setRightTab}
            chapter={currentChapter}
            characters={characters}
            worldEntries={worldEntries}
            foreshadows={foreshadows}
            spellIssues={spellIssues}
            settings={settings}
            selectedText={selectedText}
            onJumpToSpellOffset={(offset, length) => {
              setMainView('editor');
              setJumpToOffset({ offset, length, ts: Date.now() });
            }}
            onUpdateSpellIssues={setSpellIssues}
            onInsertAiText={(text) => {
              setMainView('editor');
              setInsertTextRequest({ text, ts: Date.now() });
            }}
            onOpenCharacterDetail={(cid) => {
              setFocusCharId(cid);
              setMainView('characters');
            }}
            onOpenWorldDetail={(wid) => {
              setFocusWorldId(wid);
              setMainView('world');
            }}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
      </div>

      {/* Modals */}
      {workModalTarget !== undefined && (
        <WorkModal
          work={workModalTarget}
          onSaved={(wid) => {
            if (wid) setSelectedWorkId(wid);
            else setSelectedWorkId(null);
          }}
          onClose={() => setWorkModalTarget(undefined)}
        />
      )}

      {searchOpen && (
        <GlobalSearchModal
          chapters={workChapters}
          characters={characters}
          worldEntries={worldEntries}
          onSelectChapter={jumpToChapter}
          onSelectCharacter={(cid) => {
            setFocusCharId(cid);
            setMainView('characters');
          }}
          onSelectWorld={(wid) => {
            setFocusWorldId(wid);
            setMainView('world');
          }}
          onClose={() => setSearchOpen(false)}
        />
      )}

      {exportOpen && (
        <ExportModal
          work={currentWork}
          chapter={currentChapter}
          chapters={workChapters}
          onClose={() => setExportOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdate={updateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}
