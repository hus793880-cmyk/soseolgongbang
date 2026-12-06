import React, { useMemo, useState } from 'react';
import type { Chapter, Character, WorldEntry } from '../../types/models';

interface Props {
  chapters: Chapter[];
  characters: Character[];
  worldEntries: WorldEntry[];
  onSelectChapter: (chapterId: string) => void;
  onSelectCharacter: (charId: string) => void;
  onSelectWorld: (worldId: string) => void;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<Props> = ({
  chapters,
  characters,
  worldEntries,
  onSelectChapter,
  onSelectCharacter,
  onSelectWorld,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { chapters: [], characters: [], world: [] };

    const chapMatches = chapters
      .filter((c) => c.title.toLowerCase().includes(q) || c.plainText.toLowerCase().includes(q))
      .map((c) => {
        const idx = c.plainText.toLowerCase().indexOf(q);
        const snippet =
          idx >= 0
            ? c.plainText.slice(Math.max(0, idx - 30), Math.min(c.plainText.length, idx + q.length + 50))
            : c.plainText.slice(0, 80);
        return { item: c, snippet };
      });

    const charMatches = characters.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.alias.toLowerCase().includes(q) ||
        c.backstory.toLowerCase().includes(q) ||
        c.secret.toLowerCase().includes(q)
    );

    const worldMatches = worldEntries.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.tags.some((t) => t.toLowerCase().includes(q))
    );

    return { chapters: chapMatches, characters: charMatches, world: worldMatches };
  }, [query, chapters, characters, worldEntries]);

  const highlight = (text: string) => {
    const q = query.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((p, i) =>
      p.toLowerCase() === q.toLowerCase() ? (
        <mark key={i} style={{ backgroundColor: 'var(--search-match)', color: 'var(--text-main)' }}>
          {p}
        </mark>
      ) : (
        <React.Fragment key={i}>{p}</React.Fragment>
      )
    );
  };

  const totalCount =
    results.chapters.length + results.characters.length + results.world.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 p-4"
      style={{ backgroundColor: 'rgba(26, 26, 26, 0.35)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl border rounded-[2px] flex flex-col max-h-[75vh]"
        style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3 border-b flex items-center gap-2" style={{ borderColor: 'var(--border-line)' }}>
          <input
            autoFocus
            className="flex-1 bg-transparent outline-none text-sm"
            placeholder="원고, 캐릭터, 세계관을 한 번에 검색… (ESC로 닫기)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && onClose()}
          />
          <button className="btn-white" onClick={onClose}>닫기</button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
          {!query.trim() ? (
            <div className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
              검색어를 입력하면 원고 본문, 캐릭터 프로필, 세계관 노트를 한 번에 찾아드립니다.
            </div>
          ) : totalCount === 0 ? (
            <div className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
              ‘{query}’에 대한 검색 결과가 없습니다.
            </div>
          ) : (
            <>
              {results.chapters.length > 0 && (
                <div>
                  <div className="font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    원고 ({results.chapters.length})
                  </div>
                  <div className="space-y-1">
                    {results.chapters.map(({ item, snippet }) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          onSelectChapter(item.id);
                          onClose();
                        }}
                        className="p-2 border rounded-[2px] cursor-pointer hover:opacity-85"
                        style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
                      >
                        <div className="font-medium">{highlight(item.title)}</div>
                        <div className="text-[11px] mt-0.5 line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                          …{highlight(snippet)}…
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {results.characters.length > 0 && (
                <div>
                  <div className="font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    캐릭터 ({results.characters.length})
                  </div>
                  <div className="space-y-1">
                    {results.characters.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => {
                          onSelectCharacter(c.id);
                          onClose();
                        }}
                        className="p-2 border rounded-[2px] cursor-pointer"
                        style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
                      >
                        <div className="font-medium">
                          {highlight(c.name)} {c.alias && <span style={{ color: 'var(--text-muted)' }}>({highlight(c.alias)})</span>}
                        </div>
                        <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                          {highlight(c.backstory || c.personality)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {results.world.length > 0 && (
                <div>
                  <div className="font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    세계관 ({results.world.length})
                  </div>
                  <div className="space-y-1">
                    {results.world.map((w) => (
                      <div
                        key={w.id}
                        onClick={() => {
                          onSelectWorld(w.id);
                          onClose();
                        }}
                        className="p-2 border rounded-[2px] cursor-pointer"
                        style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
                      >
                        <div className="font-medium">
                          [{w.category}] {highlight(w.name)}
                        </div>
                        <div className="text-[11px] mt-0.5 line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                          {highlight(w.description)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
