import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Character, CharacterRelation, RelationType } from '../../types/models';
import { RELATION_TYPES } from '../../utils/templates';

interface Props {
  characters: Character[];
  relations: CharacterRelation[];
  onOpenProfile: (charId: string) => void;
}

interface PositionedNode {
  char: Character;
  x: number;
  y: number;
  ring: 0 | 1 | 2;
  radius: number;
}

export const RelationGraphView: React.FC<Props> = ({
  characters,
  relations,
  onOpenProfile,
}) => {
  // Default center character: character with the highest number of relations (usually protagonist)
  const defaultCenterId = useMemo(() => {
    if (characters.length === 0) return '';
    const degree = new Map<string, number>();
    for (const r of relations) {
      degree.set(r.sourceId, (degree.get(r.sourceId) ?? 0) + 1);
      degree.set(r.targetId, (degree.get(r.targetId) ?? 0) + 1);
    }
    let bestId = characters[0].id;
    let bestDeg = -1;
    for (const c of characters) {
      const d = degree.get(c.id) ?? 0;
      if (d > bestDeg) {
        bestDeg = d;
        bestId = c.id;
      }
    }
    return bestId;
  }, [characters, relations]);

  const [centerId, setCenterId] = useState<string>(defaultCenterId);
  const [centerSearch, setCenterSearch] = useState('');
  const [depthMode, setDepthMode] = useState<'1hop' | '2hop'>('1hop');
  const [typeFilter, setTypeFilter] = useState<RelationType | '전체'>('전체');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Pan & Zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    if (!centerId || !characters.some((c) => c.id === centerId)) {
      setCenterId(defaultCenterId);
    }
  }, [centerId, characters, defaultCenterId]);

  const charMap = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters]);

  // Sorted character list for center selector (most connected first)
  const sortedForSelect = useMemo(() => {
    const degree = new Map<string, number>();
    for (const r of relations) {
      degree.set(r.sourceId, (degree.get(r.sourceId) ?? 0) + 1);
      degree.set(r.targetId, (degree.get(r.targetId) ?? 0) + 1);
    }
    const q = centerSearch.trim().toLowerCase();
    return [...characters]
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.alias.toLowerCase().includes(q))
      .sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  }, [characters, relations, centerSearch]);

  // Filter relations by type
  const filteredRelations = useMemo(() => {
    if (typeFilter === '전체') return relations;
    return relations.filter((r) => r.type === typeFilter);
  }, [relations, typeFilter]);

  // Compute ego-centric 1-hop & 2-hop graph around centerId
  const { nodes, visibleEdges } = useMemo(() => {
    const centerChar = charMap.get(centerId);
    if (!centerChar) return { nodes: [] as PositionedNode[], visibleEdges: [] as CharacterRelation[] };

    const hop1Set = new Set<string>();
    for (const r of filteredRelations) {
      if (r.sourceId === centerId && charMap.has(r.targetId)) hop1Set.add(r.targetId);
      if (r.targetId === centerId && charMap.has(r.sourceId)) hop1Set.add(r.sourceId);
    }
    hop1Set.delete(centerId);

    const hop2Set = new Set<string>();
    if (depthMode === '2hop') {
      for (const r of filteredRelations) {
        if (hop1Set.has(r.sourceId) && !hop1Set.has(r.targetId) && r.targetId !== centerId && charMap.has(r.targetId)) {
          hop2Set.add(r.targetId);
        }
        if (hop1Set.has(r.targetId) && !hop1Set.has(r.sourceId) && r.sourceId !== centerId && charMap.has(r.sourceId)) {
          hop2Set.add(r.sourceId);
        }
      }
    }

    const visibleIds = new Set<string>([centerId, ...hop1Set, ...hop2Set]);
    const visibleEdges = filteredRelations.filter(
      (r) => visibleIds.has(r.sourceId) && visibleIds.has(r.targetId)
    );

    const cx = 480;
    const cy = 320;
    const positioned: PositionedNode[] = [
      { char: centerChar, x: cx, y: cy, ring: 0, radius: 36 },
    ];

    const hop1List = Array.from(hop1Set)
      .map((id) => charMap.get(id)!)
      .filter(Boolean);

    // If many 1-hop nodes, spread across outer sub-ring so nodes never overlap
    const maxPerInnerRing = 12;
    if (hop1List.length <= maxPerInnerRing) {
      const r1 = Math.max(175, Math.min(245, hop1List.length * 22));
      hop1List.forEach((c, i) => {
        const angle = (i / Math.max(1, hop1List.length)) * Math.PI * 2 - Math.PI / 2;
        positioned.push({
          char: c,
          x: cx + r1 * Math.cos(angle),
          y: cy + r1 * Math.sin(angle),
          ring: 1,
          radius: 27,
        });
      });
    } else {
      const innerCount = Math.ceil(hop1List.length / 2);
      const outerCount = hop1List.length - innerCount;
      const rInner = 175;
      const rOuter = 275;
      hop1List.slice(0, innerCount).forEach((c, i) => {
        const angle = (i / innerCount) * Math.PI * 2 - Math.PI / 2;
        positioned.push({
          char: c,
          x: cx + rInner * Math.cos(angle),
          y: cy + rInner * Math.sin(angle),
          ring: 1,
          radius: 25,
        });
      });
      hop1List.slice(innerCount).forEach((c, i) => {
        const angle = ((i + 0.5) / outerCount) * Math.PI * 2 - Math.PI / 2;
        positioned.push({
          char: c,
          x: cx + rOuter * Math.cos(angle),
          y: cy + rOuter * Math.sin(angle),
          ring: 1,
          radius: 24,
        });
      });
    }

    const hop2List = Array.from(hop2Set)
      .map((id) => charMap.get(id)!)
      .filter(Boolean)
      .slice(0, 24);
    if (hop2List.length > 0) {
      const r2 = hop1List.length > maxPerInnerRing ? 360 : 310;
      hop2List.forEach((c, i) => {
        const angle = ((i + 0.35) / hop2List.length) * Math.PI * 2 - Math.PI / 2;
        positioned.push({
          char: c,
          x: cx + r2 * Math.cos(angle),
          y: cy + r2 * Math.sin(angle),
          ring: 2,
          radius: 22,
        });
      });
    }

    return { nodes: positioned, visibleEdges };
  }, [centerId, charMap, filteredRelations, depthMode]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.char.id, n])), [nodes]);
  const centerChar = charMap.get(centerId);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.max(0.45, Math.min(2.4, Number((z * factor).toFixed(2)))));
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-node="true"]')) return;
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = (e.clientX - dragRef.current.startX) / zoom;
    const dy = (e.clientY - dragRef.current.startY) / zoom;
    setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
  };

  const handleMouseUp = () => {
    dragRef.current.dragging = false;
  };

  if (characters.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
        캐릭터를 먼저 등록해 주세요.
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      {/* Top control bar for center character, depth, relation type filter, zoom */}
      <div
        className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">중심 인물</span>
          <input
            className="input-paper w-28"
            style={{ padding: '2px 6px', fontSize: '11.5px' }}
            placeholder="이름 필터…"
            value={centerSearch}
            onChange={(e) => setCenterSearch(e.target.value)}
          />
          <select
            className="input-paper max-w-[180px]"
            style={{ padding: '2px 6px', fontSize: '11.5px' }}
            value={centerId}
            onChange={(e) => {
              setCenterId(e.target.value);
              resetView();
            }}
          >
            {sortedForSelect.map((c) => {
              const cnt = relations.filter((r) => r.sourceId === c.id || r.targetId === c.id).length;
              return (
                <option key={c.id} value={c.id}>
                  {c.name} {cnt > 0 ? `(관계 ${cnt})` : ''}
                </option>
              );
            })}
          </select>

          {centerChar && (
            <button
              type="button"
              className="btn-white"
              style={{ padding: '2px 8px', fontSize: '11px' }}
              onClick={() => onOpenProfile(centerChar.id)}
            >
              ‘{centerChar.name}’ 프로필 열기
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            className="input-paper"
            style={{ padding: '2px 6px', fontSize: '11px' }}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as RelationType | '전체')}
          >
            <option value="전체">관계: 전체</option>
            {RELATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={depthMode === '1hop' ? 'btn-black' : 'btn-white'}
            style={{ padding: '2px 7px', fontSize: '11px' }}
            onClick={() => setDepthMode('1hop')}
          >
            1촌 중심
          </button>
          <button
            type="button"
            className={depthMode === '2hop' ? 'btn-black' : 'btn-white'}
            style={{ padding: '2px 7px', fontSize: '11px' }}
            onClick={() => setDepthMode('2hop')}
          >
            2촌 확장
          </button>

          <span className="mx-1" style={{ color: 'var(--border-strong)' }}>|</span>

          <button
            type="button"
            className="btn-white"
            style={{ padding: '2px 6px', fontSize: '11px' }}
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
          >
            −
          </button>
          <span className="text-[11px] w-10 text-center" style={{ color: 'var(--text-muted)' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="btn-white"
            style={{ padding: '2px 6px', fontSize: '11px' }}
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
          >
            +
          </button>
          <button
            type="button"
            className="btn-gray"
            style={{ padding: '2px 7px', fontSize: '11px' }}
            onClick={resetView}
          >
            맞춤
          </button>
        </div>
      </div>

      {/* Main full-bleed SVG canvas */}
      <div className="flex-1 relative min-h-[460px] overflow-hidden" style={{ backgroundColor: 'var(--bg-paper)' }}>
        <svg
          viewBox="0 0 960 640"
          className="w-full h-full select-none cursor-grab active:cursor-grabbing"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <g transform={`translate(${480 + pan.x * zoom}, ${320 + pan.y * zoom}) scale(${zoom}) translate(-480, -320)`}>
            {/* Subtle guide rings */}
            <circle cx={480} cy={320} r={175} fill="none" stroke="var(--border-line)" strokeDasharray="2 4" strokeWidth={1} />
            {depthMode === '2hop' && (
              <circle cx={480} cy={320} r={310} fill="none" stroke="var(--border-line)" strokeDasharray="2 4" strokeWidth={1} />
            )}

            {/* Edges */}
            {visibleEdges.map((rel) => {
              const s = nodeMap.get(rel.sourceId);
              const t = nodeMap.get(rel.targetId);
              if (!s || !t) return null;

              const isCenterEdge = rel.sourceId === centerId || rel.targetId === centerId;
              const isHighlighted =
                !hoveredId ||
                rel.sourceId === hoveredId ||
                rel.targetId === hoveredId;

              const isHostile = rel.type === '적대' || rel.type === '라이벌';
              const isAlly = rel.type === '우호' || rel.type === '동료' || rel.type === '스승/제자';

              // Place label slightly closer to the outer node so labels don't bunch up at center
              const ratio = rel.sourceId === centerId ? 0.58 : rel.targetId === centerId ? 0.42 : 0.5;
              const lx = s.x + (t.x - s.x) * ratio;
              const ly = s.y + (t.y - s.y) * ratio;

              const displayText =
                rel.label && rel.label !== rel.type && isCenterEdge
                  ? `${rel.type} · ${rel.label.slice(0, 10)}`
                  : rel.type;
              const pillWidth = Math.max(44, Math.min(130, displayText.length * 7.5 + 14));

              return (
                <g key={rel.id} opacity={isHighlighted ? 1 : 0.16}>
                  <line
                    x1={s.x}
                    y1={s.y}
                    x2={t.x}
                    y2={t.y}
                    stroke={isHostile ? '#7A3E36' : isAlly ? '#2D5A3D' : '#8C8880'}
                    strokeWidth={isCenterEdge ? 1.5 : 1}
                    strokeDasharray={isHostile ? '5 3' : undefined}
                  />
                  {(isCenterEdge || hoveredId === rel.sourceId || hoveredId === rel.targetId) && (
                    <>
                      <rect
                        x={lx - pillWidth / 2}
                        y={ly - 9}
                        width={pillWidth}
                        height={18}
                        rx={2}
                        fill="var(--bg-paper)"
                        stroke="var(--border-line)"
                      />
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fill={isHostile ? '#7A3E36' : isAlly ? '#2D5A3D' : 'var(--text-muted)'}
                      >
                        {displayText}
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {/* Nodes */}
            {nodes.map(({ char, x, y, ring, radius }) => {
              const isCenter = ring === 0;
              const isHovered = hoveredId === char.id;
              const connectedToHover =
                !hoveredId ||
                isHovered ||
                visibleEdges.some(
                  (r) =>
                    (r.sourceId === hoveredId && r.targetId === char.id) ||
                    (r.targetId === hoveredId && r.sourceId === char.id)
                );

              return (
                <g
                  key={char.id}
                  data-node="true"
                  className="cursor-pointer"
                  opacity={connectedToHover ? 1 : 0.28}
                  onMouseEnter={() => setHoveredId(char.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => {
                    if (isCenter) {
                      onOpenProfile(char.id);
                    } else {
                      setCenterId(char.id);
                      resetView();
                    }
                  }}
                  onDoubleClick={() => onOpenProfile(char.id)}
                >
                  {isCenter && (
                    <circle
                      cx={x}
                      cy={y}
                      r={radius + 5}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth={1}
                      strokeDasharray="3 2"
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={radius}
                    fill={isCenter ? 'var(--accent-bg)' : 'var(--bg-sidebar)'}
                    stroke={isCenter ? 'var(--accent)' : char.colorTag || '#1A1A1A'}
                    strokeWidth={isCenter || isHovered ? 2.2 : 1.5}
                  />
                  <text
                    x={x}
                    y={y + (isCenter ? -1 : 1)}
                    textAnchor="middle"
                    fontSize={isCenter ? '13' : '11.5'}
                    fontWeight={isCenter ? '700' : '600'}
                    fill="var(--text-main)"
                  >
                    {char.name.slice(0, 5)}
                  </text>
                  <text
                    x={x}
                    y={y + (isCenter ? 14 : 13)}
                    textAnchor="middle"
                    fontSize="9"
                    fill="var(--text-muted)"
                  >
                    {(char.alias || char.status).slice(0, 6)}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Empty relation hint for selected center */}
        {nodes.length <= 1 && (
          <div
            className="absolute bottom-12 left-1/2 -translate-x-1/2 px-3 py-1.5 border rounded-[2px] text-xs"
            style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-line)', color: 'var(--text-muted)' }}
          >
            ‘{centerChar?.name}’ 인물과 연결된 관계가 아직 없습니다. 오른쪽 패널에서 관계를 추가하거나 AI 자동 분석을 실행해 보세요.
          </div>
        )}

        {/* Bottom legend / usage guide */}
        <div
          className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] pointer-events-none"
          style={{ color: 'var(--text-muted)' }}
        >
          <span>
            표시 중: {nodes.length}명 / 전체 {characters.length}명 · 관계선 {visibleEdges.length}건
          </span>
          <span>
            주변 인물 클릭 = 중심으로 이동 · 중심 클릭(또는 더블클릭) = 프로필 · 휠 = 확대/축소 · 드래그 = 이동
          </span>
        </div>
      </div>
    </div>
  );
};
