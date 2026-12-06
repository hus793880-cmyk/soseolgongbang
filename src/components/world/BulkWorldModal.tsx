import React, { useMemo, useRef, useState } from 'react';
import { db } from '../../db/database';
import type { AppSettings, WorldCategory, WorldEntry } from '../../types/models';
import { WORLD_CATEGORIES } from '../../utils/templates';
import { uid } from '../../utils/textUtils';
import { aiClassifyWorldBulk } from '../../services/aiService';

interface Props {
  workId: string;
  existingNames: string[];
  settings: AppSettings;
  onImported: (count: number) => void;
  onClose: () => void;
}

interface ParsedWorldItem {
  tempId: string;
  name: string;
  category: WorldCategory;
  description: string;
  tags: string[];
  timelineDate?: string;
  timelineOrder?: number;
  isDuplicate: boolean;
  selected: boolean;
}

const CATEGORY_KEYWORDS: Record<WorldCategory, string[]> = {
  '세계관 개요': [
    '개요', '중심 문장', '핵심 대립', '금지', '주의 사항', '규격', '스타일',
    '톤앤매너', '분량', '호흡', '기승전결', '문체', '원칙', '가이드', '마스터 설정집',
  ],
  '국가/세력': [
    '위원회', '세력', '국가', '제국', '왕국', '길드', '교단', '연합', '카르텔',
    '협회', '정부', '국정원', '위원', '회원', '패권', '조직', '파벌', '수확의 장',
  ],
  '지리/장소': [
    '지리', '장소', '지구', '행성', '대륙', '도시', '서울', '동해', '심해', '게이트',
    '폐광산', '하수도', '영향권', '궤도', '구역', '창고', '공방', '성지', '법정', '지역',
  ],
  '종족': [
    '종족', '토착신', '신격', '반신', '하위신', '중견신', '고신', '초고신', '인간',
    '몬스터', '트롤', '드래곤', '영수', '마족', '엘프', '용왕', '산군',
  ],
  '직업/클래스': [
    '직업', '클래스', '헌터', '짐꾼', '서기관', '검사', '마법사', '사서', '감사관',
    '장인', '오퍼레이터', '기록관', '후보자', '사도',
  ],
  '스킬/능력': [
    '스킬', '권능', '능력', '무기술', '궁술', '마법', '근접 전투', '원거리', '탐지',
    '은신', '기동', '저항', '지원', '회복', '버프', '디버프', '생활', '파밍', '400선', '200선',
  ],
  '아이템': [
    '아이템', '장비', '무기', '방어구', '장신구', '아티팩트', '영약', '소모품', '포션',
    '소재 개조', '105종', '건틀릿', '외투', '반지', '목걸이', '쐐기', '나침반', '코어', '강화',
  ],
  '마법/시스템': [
    '시스템', '아르카', '시경', 'sig', 'g-flix', '구독', '슬롯', '별점', '개념 오염',
    '각인', '영혼', '개념 에너지', '신성력', '단계적 적응', '개인 캐시', '우주 법칙',
    '상태창', 'ui', '현지화', '별점 체계', '카드 규격',
  ],
  '사건/연표': [
    '연표', '로드맵', '사건', '역사', '12권', '300화', '최종전', '대리전', '1권', '2권',
    '3권', '4권', '5권', '6권', '7권', '8권', '9권', '10권', '11권', '화)', '년',
  ],
  '용어사전': [
    '용어', '사전', '명칭', '표기 규칙', '정의', '약어', '개념 정리',
  ],
  '기타': ['캐릭터 데이터베이스', '인물', '조연', '기타', '메모'],
};

function classifyWorldCategory(title: string, body: string): WorldCategory {
  const t = title.toLowerCase();
  const b = body.toLowerCase().slice(0, 800);

  let bestCat: WorldCategory = '세계관 개요';
  let bestScore = 0;

  for (const cat of WORLD_CATEGORIES) {
    const keywords = CATEGORY_KEYWORDS[cat];
    let score = 0;
    for (const kw of keywords) {
      const k = kw.toLowerCase();
      if (t.includes(k)) score += 4;
      if (b.includes(k)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
    }
  }

  // Strong heuristics for explicit patterns
  if (/^\d+권\s*\(/.test(title) || /로드맵|연표/.test(title)) return '사건/연표';
  if (/스킬|권능/.test(title) && !/구독|시스템|카드 규격/.test(title)) return '스킬/능력';
  if (/아이템|장비/.test(title)) return '아이템';
  if (/캐릭터\s*데이터베이스|인물/.test(title)) return '기타';

  return bestScore > 0 ? bestCat : '세계관 개요';
}

function extractTimelineInfo(title: string): { date?: string; order?: number } {
  const volMatch = title.match(/(\d+)\s*권(?:\s*\(([^)]+)\))?/);
  if (volMatch) {
    const num = Number(volMatch[1]);
    return {
      date: volMatch[2] ? `${num}권 (${volMatch[2]})` : `${num}권`,
      order: num,
    };
  }
  const yearMatch = title.match(/([가-힣]*력\s*\d+년|\d{3,4}년)/);
  if (yearMatch) {
    const numMatch = yearMatch[1].match(/\d+/);
    return {
      date: yearMatch[1],
      order: numMatch ? Number(numMatch[0]) : undefined,
    };
  }
  return {};
}

function parseMasterWorldText(
  rawText: string,
  granularity: 'section' | 'detailed',
  existingSet: Set<string>
): ParsedWorldItem[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const results: ParsedWorldItem[] = [];
  const seen = new Set<string>();

  // Check if pipe-delimited simple table (이름 | 카테고리 | 설명)
  const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);
  if (
    nonEmptyLines.length >= 1 &&
    nonEmptyLines.every((l) => l.includes('|')) &&
    !nonEmptyLines[0].startsWith('제')
  ) {
    nonEmptyLines.forEach((line, idx) => {
      const cols = line.split('|').map((s) => s.trim());
      if (idx === 0 && (cols[0] === '이름' || cols[0] === '항목')) return;
      const name = cols[0];
      if (!name) return;
      const catCandidate = cols[1] as WorldCategory;
      const desc = cols[2] ?? '';
      const category = WORLD_CATEGORIES.includes(catCandidate)
        ? catCandidate
        : classifyWorldCategory(name, desc);
      const tags = (cols[3] ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const key = name.toLowerCase();
      const isDuplicate = existingSet.has(key) || seen.has(key);
      seen.add(key);
      const tl = extractTimelineInfo(name);
      results.push({
        tempId: `w_${idx}`,
        name,
        category,
        description: desc,
        tags,
        timelineDate: tl.date,
        timelineOrder: tl.order,
        isDuplicate,
        selected: !isDuplicate,
      });
    });
    return results;
  }

  // Document-style hierarchical parser (제N부, N-M., ##, 1권 (...), A. ...)
  let currentPartTag = '';
  let currentTitle = '';
  let currentBody: string[] = [];

  const flushCurrent = () => {
    const title = currentTitle.trim();
    const body = currentBody.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!title || (!body && results.length > 0)) {
      currentBody = [];
      return;
    }

    // In detailed mode, split volume roadmap items (1권 (1~25화) : ...) or A.~E. skill lists
    if (granularity === 'detailed' && /로드맵|12권|권별 핵심 장비/.test(title)) {
      const subLines = body.split('\n').map((l) => l.trim()).filter(Boolean);
      const volLines = subLines.filter((l) => /^\d+권\b/.test(l));
      if (volLines.length >= 3) {
        volLines.forEach((vl) => {
          const m = vl.match(/^(\d+권(?:\s*\([^)]+\))?)\s*[:：]\s*(.+)$/);
          if (m) {
            const subName = /장비/.test(title) ? `${m[1]} 핵심 장비` : `${m[1]} 로드맵`;
            const subBody = m[2].trim();
            pushItem(subName, subBody, [currentPartTag, title.slice(0, 14)].filter(Boolean));
          }
        });
        currentBody = [];
        return;
      }
    }

    if (granularity === 'detailed' && /스킬.*200선|권능.*200선/.test(title)) {
      const subLines = body.split('\n').map((l) => l.trim()).filter(Boolean);
      const catLines = subLines.filter((l) => /^([A-Z]\.\s*.+|.+\(\d+~\d+\))\s*[:：]/.test(l));
      if (catLines.length >= 2) {
        catLines.forEach((cl) => {
          const m = cl.match(/^([^:：]+)\s*[:：]\s*(.+)$/);
          if (m) {
            pushItem(m[1].trim(), m[2].trim(), [currentPartTag, '스킬·권능'].filter(Boolean));
          }
        });
        currentBody = [];
        return;
      }
    }

    pushItem(title, body, [currentPartTag].filter(Boolean));
    currentBody = [];
  };

  const pushItem = (name: string, description: string, rawTags: string[]) => {
    const cleanName = name.replace(/^#+\s*/, '').trim();
    if (!cleanName) return;
    const category = classifyWorldCategory(cleanName, description);
    const key = cleanName.toLowerCase();
    const isDuplicate = existingSet.has(key) || seen.has(key);
    seen.add(key);
    const tl = extractTimelineInfo(cleanName);
    const tags = Array.from(new Set(rawTags.filter(Boolean)));
    results.push({
      tempId: `w_${results.length}_${cleanName.slice(0, 6)}`,
      name: cleanName,
      category,
      description,
      tags,
      timelineDate: tl.date,
      timelineOrder: tl.order,
      isDuplicate,
      selected: !isDuplicate,
    });
  };

  // Detect headings
  const isPartHeading = (line: string) => /^제\s*\d+\s*부[\.\s]/.test(line);
  const isSubHeading = (line: string) =>
    /^\d+-\d+[\.\s]/.test(line) ||
    /^#{1,3}\s+/.test(line) ||
    /^\[[^\[\]]{2,30}\]$/.test(line);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (currentBody.length > 0) currentBody.push('');
      continue;
    }

    if (isPartHeading(line)) {
      flushCurrent();
      const partLabel = line.match(/^제\s*\d+\s*부/)?.[0] ?? '';
      currentPartTag = partLabel;
      currentTitle = line;
      currentBody = [];
      continue;
    }

    if (isSubHeading(line)) {
      // If previous title was a Part heading with no body yet, replace it cleanly
      if (currentTitle && isPartHeading(currentTitle) && currentBody.join('').trim().length < 40) {
        currentTitle = line;
        currentBody = [];
      } else {
        flushCurrent();
        currentTitle = line;
        currentBody = [];
      }
      continue;
    }

    // Intro header before first heading
    if (!currentTitle) {
      currentTitle = line.slice(0, 60);
      continue;
    }

    currentBody.push(line);
  }
  flushCurrent();

  return results;
}

export const BulkWorldModal: React.FC<Props> = ({
  workId,
  existingNames,
  settings,
  onImported,
  onClose,
}) => {
  const [rawText, setRawText] = useState('');
  const [granularity, setGranularity] = useState<'section' | 'detailed'>('section');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, WorldCategory>>({});
  const [selectionOverrides, setSelectionOverrides] = useState<Record<string, boolean>>({});
  const [aiItems, setAiItems] = useState<ParsedWorldItem[] | null>(null);
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingSet = useMemo(
    () => new Set(existingNames.map((n) => n.trim().toLowerCase())),
    [existingNames]
  );

  const parsedItems = useMemo(() => {
    const base = aiItems ?? parseMasterWorldText(rawText, granularity, existingSet);
    return base.map((item) => ({
      ...item,
      category: categoryOverrides[item.tempId] ?? item.category,
      selected:
        selectionOverrides[item.tempId] ?? (skipDuplicates ? !item.isDuplicate : true),
    }));
  }, [aiItems, rawText, granularity, existingSet, categoryOverrides, selectionOverrides, skipDuplicates]);

  const handleRunAiClassify = async () => {
    if (!rawText.trim()) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await aiClassifyWorldBulk({
        settings,
        rawText,
        customInstruction: aiInstruction,
      });
      const seen = new Set<string>();
      const mapped: ParsedWorldItem[] = res.map((r, idx) => {
        const key = r.name.toLowerCase();
        const isDuplicate = existingSet.has(key) || seen.has(key);
        seen.add(key);
        return {
          tempId: `ai_w_${idx}`,
          name: r.name,
          category: r.category,
          description: r.description,
          tags: r.tags,
          timelineDate: r.timelineDate,
          timelineOrder: r.timelineOrder,
          isDuplicate,
          selected: !isDuplicate,
        };
      });
      setAiItems(mapped);
      setCategoryOverrides({});
      setSelectionOverrides({});
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 분류 중 오류가 발생했습니다.');
    } finally {
      setAiLoading(false);
    }
  };

  const selectedItems = useMemo(
    () => parsedItems.filter((i) => i.selected),
    [parsedItems]
  );

  const categorySummary = useMemo(() => {
    const map = new Map<WorldCategory, number>();
    selectedItems.forEach((item) => {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    });
    return Array.from(map.entries());
  }, [selectedItems]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setCategoryOverrides({});
    setSelectionOverrides({});
    e.target.value = '';
  };

  const handleImport = async () => {
    if (selectedItems.length === 0) return;
    const now = Date.now();
    const entries: WorldEntry[] = selectedItems.map((item, idx) => ({
      id: uid('world'),
      workId,
      category: item.category,
      name: item.name,
      description: item.description,
      relatedCharacterIds: [],
      relatedPlaces: [],
      relatedChapterIds: [],
      tags: item.tags,
      timelineDate: item.timelineDate,
      timelineOrder: item.timelineOrder,
      createdAt: now + idx,
      updatedAt: now + idx,
    }));

    await db.worldEntries.bulkPut(entries);
    onImported(entries.length);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(26, 26, 26, 0.35)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col border rounded-[2px] text-xs"
        style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-2.5 border-b"
          style={{ borderColor: 'var(--border-line)' }}
        >
          <span className="font-semibold text-sm">세계관 일괄 등록 (자동 분할 · 카테고리 자동 분류)</span>
          <button className="btn-white" onClick={onClose}>
            닫기
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-start justify-between flex-wrap gap-2">
            <div className="text-[11.5px] space-y-1 flex-1 min-w-[260px]" style={{ color: 'var(--text-muted)' }}>
              <p>
                작성해 두신 <strong>마스터 설정집 전문(`제N부`, `1-1.`, `## 제목` 등)</strong>을 그대로 붙여넣으시면 항목별로 자동 분할하고 11개 카테고리로 알아서 분류합니다.
              </p>
              <p>
                간단한 표 형식(<code>항목명 | 카테고리 | 설명 | 태그</code>)이나 <code>.txt</code> / <code>.md</code> 파일 업로드도 지원합니다.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={granularity === 'section' ? 'btn-black' : 'btn-white'}
                onClick={() => {
                  setGranularity('section');
                  setCategoryOverrides({});
                  setSelectionOverrides({});
                }}
              >
                섹션 단위
              </button>
              <button
                type="button"
                className={granularity === 'detailed' ? 'btn-black' : 'btn-white'}
                onClick={() => {
                  setGranularity('detailed');
                  setCategoryOverrides({});
                  setSelectionOverrides({});
                }}
                title="1~12권 로드맵, 스킬 A~E 분류까지 세부 항목으로 분할"
              >
                세부 분할 (권·분류별)
              </button>
              <button
                type="button"
                className="btn-white"
                onClick={() => fileInputRef.current?.click()}
              >
                TXT / MD 불러오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>
          </div>

          <textarea
            rows={8}
            className="input-paper w-full leading-relaxed resize-y"
            placeholder="세계관 설정집 전문을 여기에 그대로 붙여넣으세요…"
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setAiItems(null);
              setCategoryOverrides({});
              setSelectionOverrides({});
            }}
          />

          {/* AI classification bar */}
          <div
            className="p-2.5 border rounded-[2px] flex flex-wrap items-center gap-2"
            style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
          >
            <input
              className="input-paper flex-1 min-w-[220px]"
              placeholder="AI 분류 추가 지시 (예: 12권 로드맵은 사건/연표로 권별 분할하고, 스킬은 영역별로 나눠줘)"
              value={aiInstruction}
              onChange={(e) => setAiInstruction(e.target.value)}
            />
            <button
              type="button"
              className="btn-black"
              disabled={aiLoading || !rawText.trim()}
              onClick={handleRunAiClassify}
            >
              {aiLoading ? 'AI가 분석·분류 중…' : 'AI로 정밀 자동 분류'}
            </button>
            {aiItems && (
              <button
                type="button"
                className="btn-white"
                onClick={() => setAiItems(null)}
              >
                로컬 규칙으로 되돌리기
              </button>
            )}
          </div>
          {aiError && (
            <div className="text-[11.5px]" style={{ color: 'var(--spell-spelling)' }}>
              {aiError}
            </div>
          )}

          {/* Summary & options */}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => {
                  setSkipDuplicates(e.target.checked);
                  setSelectionOverrides({});
                }}
              />
              <span>이미 등록된 이름(중복) 제외</span>
            </label>
            <div className="flex flex-wrap items-center gap-2" style={{ color: 'var(--text-muted)' }}>
              {categorySummary.map(([cat, cnt]) => (
                <span
                  key={cat}
                  className="px-1.5 py-0.5 border rounded-[2px] text-[10.5px]"
                  style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
                >
                  {cat} {cnt}
                </span>
              ))}
              <span>
                등록 예정 <strong style={{ color: 'var(--accent)' }}>{selectedItems.length}건</strong>
              </span>
            </div>
          </div>

          {/* Preview table with editable categories */}
          {parsedItems.length > 0 && (
            <div
              className="border rounded-[2px] overflow-x-auto max-h-64 overflow-y-auto"
              style={{ borderColor: 'var(--border-line)' }}
            >
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr
                    className="border-b whitespace-nowrap"
                    style={{
                      borderColor: 'var(--border-line)',
                      backgroundColor: 'var(--bg-sidebar)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="px-2 py-1.5 w-8">선택</th>
                    <th className="px-2 py-1.5 font-medium">자동 분류 카테고리 (수정 가능)</th>
                    <th className="px-2 py-1.5 font-medium">항목 제목</th>
                    <th className="px-2 py-1.5 font-medium">내용 미리보기</th>
                    <th className="px-2 py-1.5 font-medium">분량</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedItems.map((item) => (
                    <tr
                      key={item.tempId}
                      className="border-b last:border-b-0"
                      style={{
                        borderColor: 'var(--border-line)',
                        opacity: item.selected ? 1 : 0.45,
                      }}
                    >
                      <td className="px-2 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) =>
                            setSelectionOverrides((prev) => ({
                              ...prev,
                              [item.tempId]: e.target.checked,
                            }))
                          }
                        />
                      </td>
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        <select
                          className="input-paper"
                          style={{ padding: '2px 4px', fontSize: '11px' }}
                          value={item.category}
                          onChange={(e) =>
                            setCategoryOverrides((prev) => ({
                              ...prev,
                              [item.tempId]: e.target.value as WorldCategory,
                            }))
                          }
                        >
                          {WORLD_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 font-medium max-w-[200px] truncate">
                        {item.name}
                        {item.isDuplicate && (
                          <span className="ml-1 text-[10px]" style={{ color: 'var(--spell-spacing)' }}>
                            (중복)
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 max-w-[260px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {item.description.replace(/\n/g, ' ')}
                      </td>
                      <td className="px-2 py-1.5 whitespace-nowrap" style={{ color: 'var(--text-subtle)' }}>
                        {item.description.length.toLocaleString()}자
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 px-4 py-2.5 border-t"
          style={{ borderColor: 'var(--border-line)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          <button className="btn-white" onClick={onClose}>
            취소
          </button>
          <button
            className="btn-black"
            disabled={selectedItems.length === 0}
            onClick={handleImport}
          >
            {selectedItems.length}개 항목 일괄 등록
          </button>
        </div>
      </div>
    </div>
  );
};
