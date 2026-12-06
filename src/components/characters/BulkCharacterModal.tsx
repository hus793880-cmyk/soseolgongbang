import React, { useMemo, useRef, useState } from 'react';
import { saveAs } from 'file-saver';
import { db } from '../../db/database';
import type { Character, CharacterStatus } from '../../types/models';
import { CHARACTER_STATUSES, MUTED_COLOR_TAGS } from '../../utils/templates';
import { uid } from '../../utils/textUtils';

interface Props {
  workId: string;
  existingNames: string[];
  onImported: (count: number) => void;
  onClose: () => void;
}

interface ParsedRow {
  name: string;
  alias: string;
  age: string;
  gender: string;
  raceOrJob: string;
  appearance: string;
  personality: string;
  speechStyle: string;
  catchphrase: string;
  backstory: string;
  abilities: string;
  weaknesses: string;
  goal: string;
  status: CharacterStatus;
  secret: string;
  sampleDialogues: string[];
  isDuplicate: boolean;
  filledCount: number;
}

type FieldKey =
  | 'name'
  | 'alias'
  | 'age'
  | 'gender'
  | 'raceOrJob'
  | 'appearance'
  | 'personality'
  | 'speechStyle'
  | 'catchphrase'
  | 'backstory'
  | 'abilities'
  | 'weaknesses'
  | 'goal'
  | 'status'
  | 'secret'
  | 'sampleDialogues';

const DEFAULT_FIELD_ORDER: FieldKey[] = [
  'name',
  'alias',
  'age',
  'gender',
  'raceOrJob',
  'appearance',
  'personality',
  'speechStyle',
  'catchphrase',
  'backstory',
  'abilities',
  'weaknesses',
  'goal',
  'status',
  'secret',
  'sampleDialogues',
];

const HEADER_LABELS = [
  '이름',
  '별명',
  '나이',
  '성별',
  '종족/직업',
  '외모',
  '성격',
  '말투',
  '말버릇',
  '배경 스토리',
  '능력/스킬',
  '약점',
  '목표',
  '상태',
  '비밀 설정',
  '예시 대사(;구분)',
];

const HEADER_ALIAS_MAP: Record<string, FieldKey> = {
  이름: 'name',
  성명: 'name',
  name: 'name',
  별명: 'alias',
  이명: 'alias',
  '별명/이명': 'alias',
  alias: 'alias',
  나이: 'age',
  연령: 'age',
  age: 'age',
  성별: 'gender',
  gender: 'gender',
  종족: 'raceOrJob',
  직업: 'raceOrJob',
  '종족/직업': 'raceOrJob',
  '종족 / 직업': 'raceOrJob',
  소속: 'raceOrJob',
  외모: 'appearance',
  생김새: 'appearance',
  성격: 'personality',
  말투: 'speechStyle',
  어조: 'speechStyle',
  말버릇: 'catchphrase',
  배경: 'backstory',
  '배경 스토리': 'backstory',
  배경스토리: 'backstory',
  과거: 'backstory',
  능력: 'abilities',
  스킬: 'abilities',
  '능력/스킬': 'abilities',
  '능력 / 스킬': 'abilities',
  약점: 'weaknesses',
  목표: 'goal',
  목적: 'goal',
  상태: 'status',
  '현재 상태': 'status',
  현재상태: 'status',
  비밀: 'secret',
  '비밀 설정': 'secret',
  비밀설정: 'secret',
  대사: 'sampleDialogues',
  '예시 대사': 'sampleDialogues',
  예시대사: 'sampleDialogues',
  '예시 대사(;구분)': 'sampleDialogues',
  '말투 예시 대사': 'sampleDialogues',
};

const SAMPLE_TABLE_TEXT = `${HEADER_LABELS.join(' | ')}
윤하진 | 그림자 서기 | 24세 | 남성 | 인간/황실 서기관 | 창백한 안색과 단정한 검은 안경 | 치밀하고 과묵하며 기록에 집착함 | 건조하고 짧은 존댓말 | 문서에 없는 건 믿지 않습니다. | 몰락한 서기관 가문의 마지막 후손 | 속기, 암호 해독, 암기력 | 체력이 약하고 근접전에 취약 | 조작된 황실 연대기의 원본 복원 | 생존 | 사실 검은 잉크 교단의 전직 필경사였다 | 문서에 없는 건 믿지 않습니다.; 기록을 지운 자는 반드시 흔적을 남깁니다.; 이번 건은 장부에 올리지 않겠습니다.
서연화 | 백매화 | 22세 | 여성 | 인간/약초사 | 은빛 비녀를 꽂은 긴 흑발, 늘 약초 향기 | 다정하지만 환자 앞에서는 단호함 | 부드러운 하오체 | 약은 제때 드셔야 합니다. | 북부 변경의 의원에서 자라 황도로 상경 | 해독술, 약초 감별, 응급 침술 | 피를 보면 잠시 굳는 트라우마 | 잿빛 늪 독기의 해독제 완성 | 생존 | 실종된 북부 의원의 유일한 제자 | 약은 제때 드셔야 합니다.; 독이 퍼지기 전에 말씀하셨어야지요.; 살릴 수 있는 목숨은 끝까지 붙잡습니다.
발터 | 철벽의 기사 | 41세 | 남성 | 인간/황실 근위대장 | 넓은 어깨와 왼쪽 뺨의 흉터 | 우직하고 충직하며 부하를 아낌 | 굵직한 반말과 군인 어조 | 검을 들었으면 물러서지 마라. | 20년간 북부 전선을 지킨 노장 | 방패술, 대형 진형 지휘, 오러 방벽 | 정치적 암투에 둔감함 | 황도와 시민을 끝까지 수호하는 것 | 생존 | 황실 내부 내통자의 정체를 이미 짐작하고 있음 | 검을 들었으면 물러서지 마라.; 내 등 뒤는 내가 지킨다.; 문관 나리들 말장난은 질색이야.`;

const SAMPLE_BLOCK_TEXT = `이름: 윤하진
별명: 그림자 서기
나이: 24세
성별: 남성
종족/직업: 인간/황실 서기관
외모: 창백한 안색과 단정한 검은 안경
성격: 치밀하고 과묵함
말투: 건조하고 짧은 존댓말
말버릇: 문서에 없는 건 믿지 않습니다.
배경 스토리: 몰락한 서기관 가문의 마지막 후손
능력/스킬: 속기, 암호 해독
약점: 체력이 약함
목표: 조작된 황실 연대기의 원본 복원
상태: 생존
비밀 설정: 검은 잉크 교단의 전직 필경사
예시 대사: 문서에 없는 건 믿지 않습니다.; 기록을 지운 자는 반드시 흔적을 남깁니다.; 이번 건은 장부에 올리지 않겠습니다.
---
이름: 서연화
별명: 백매화
나이: 22세
성별: 여성
종족/직업: 인간/약초사
외모: 은빛 비녀를 꽂은 긴 흑발
성격: 다정하지만 단호함
말투: 부드러운 하오체
말버릇: 약은 제때 드셔야 합니다.
배경 스토리: 북부 변경의 의원에서 자라 황도로 상경
능력/스킬: 해독술, 약초 감별
약점: 피를 보면 잠시 굳음
목표: 잿빛 늪 독기의 해독제 완성
상태: 생존
비밀 설정: 실종된 북부 의원의 유일한 제자
예시 대사: 약은 제때 드셔야 합니다.; 독이 퍼지기 전에 말씀하셨어야지요.; 살릴 수 있는 목숨은 끝까지 붙잡습니다.`;

function normalizeStatus(raw: string): CharacterStatus {
  const trimmed = raw.trim();
  if (CHARACTER_STATUSES.includes(trimmed as CharacterStatus)) {
    return trimmed as CharacterStatus;
  }
  return '생존';
}

function parseDialogues(raw: string): string[] {
  const list = raw
    .split(/[;/\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  while (list.length < 3) list.push('');
  return list;
}

function parseDelimitedLine(line: string, delimiter: '\t' | '|' | ','): string[] {
  if (delimiter !== ',') {
    return line.split(delimiter).map((s) => s.trim());
  }
  // CSV quote-aware parser
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function detectDelimiter(line: string): '\t' | '|' | ',' | null {
  if (line.includes('\t')) return '\t';
  if (line.includes('|')) return '|';
  if (line.includes(',')) return ',';
  return null;
}

function buildRow(
  data: Partial<Record<FieldKey, string>>,
  existingSet: Set<string>,
  seen: Set<string>
): ParsedRow | null {
  const name = (data.name ?? '').trim();
  if (!name) return null;

  const key = name.toLowerCase();
  const isDuplicate = existingSet.has(key) || seen.has(key);
  seen.add(key);

  const sampleDialogues = parseDialogues(data.sampleDialogues ?? '');
  const row: ParsedRow = {
    name,
    alias: (data.alias ?? '').trim(),
    age: (data.age ?? '').trim(),
    gender: (data.gender ?? '').trim(),
    raceOrJob: (data.raceOrJob ?? '').trim(),
    appearance: (data.appearance ?? '').trim(),
    personality: (data.personality ?? '').trim(),
    speechStyle: (data.speechStyle ?? '').trim(),
    catchphrase: (data.catchphrase ?? '').trim(),
    backstory: (data.backstory ?? '').trim(),
    abilities: (data.abilities ?? '').trim(),
    weaknesses: (data.weaknesses ?? '').trim(),
    goal: (data.goal ?? '').trim(),
    status: normalizeStatus(data.status ?? '생존'),
    secret: (data.secret ?? '').trim(),
    sampleDialogues,
    isDuplicate,
    filledCount: 0,
  };

  const countFields = [
    row.name,
    row.alias,
    row.age,
    row.gender,
    row.raceOrJob,
    row.appearance,
    row.personality,
    row.speechStyle,
    row.catchphrase,
    row.backstory,
    row.abilities,
    row.weaknesses,
    row.goal,
    row.status,
    row.secret,
    row.sampleDialogues.some(Boolean) ? 'y' : '',
  ];
  row.filledCount = countFields.filter(Boolean).length;
  return row;
}

function parseInputText(rawText: string, existingSet: Set<string>): ParsedRow[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const seen = new Set<string>();
  const rows: ParsedRow[] = [];

  // Mode 1: Block key:value format (detected if lines start with '이름:' or '이름 :')
  if (/^\s*이름\s*[:：]/m.test(normalized)) {
    const blocks = normalized
      .split(/\n\s*(?:---+|\n+)\s*(?=\s*이름\s*[:：])/g)
      .map((b) => b.trim())
      .filter(Boolean);

    for (const block of blocks) {
      const data: Partial<Record<FieldKey, string>> = {};
      for (const rawLine of block.split('\n')) {
        const line = rawLine.trim();
        if (!line || line === '---') continue;
        const m = line.match(/^([^:：]+)\s*[:：]\s*(.*)$/);
        if (!m) continue;
        const rawKey = m[1].trim();
        const val = m[2].trim();
        const fieldKey = HEADER_ALIAS_MAP[rawKey] ?? HEADER_ALIAS_MAP[rawKey.toLowerCase()];
        if (fieldKey) {
          data[fieldKey] = data[fieldKey] ? `${data[fieldKey]}; ${val}` : val;
        }
      }
      const row = buildRow(data, existingSet, seen);
      if (row) rows.push(row);
    }
    return rows;
  }

  // Mode 2: Delimited table (TSV / Pipe / CSV) or plain name-per-line
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  let fieldOrder: FieldKey[] = DEFAULT_FIELD_ORDER;
  let startIdx = 0;

  const firstDelim = detectDelimiter(lines[0]);
  if (firstDelim) {
    const firstCols = parseDelimitedLine(lines[0], firstDelim);
    const mappedHeaders = firstCols.map(
      (col) => HEADER_ALIAS_MAP[col] ?? HEADER_ALIAS_MAP[col.toLowerCase()] ?? null
    );
    const recognizedCount = mappedHeaders.filter(Boolean).length;
    // Treat line 0 as header if at least 2 recognized column names or first col is '이름'/'name'
    if (recognizedCount >= 2 || mappedHeaders[0] === 'name') {
      fieldOrder = mappedHeaders.map((k, idx) => k ?? DEFAULT_FIELD_ORDER[idx] ?? 'secret');
      startIdx = 1;
    }
  }

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    const delim = detectDelimiter(line);
    const cols = delim ? parseDelimitedLine(line, delim) : [line];
    const data: Partial<Record<FieldKey, string>> = {};
    cols.forEach((val, colIdx) => {
      const key = fieldOrder[colIdx];
      if (key) data[key] = val;
    });
    const row = buildRow(data, existingSet, seen);
    if (row) rows.push(row);
  }

  return rows;
}

export const BulkCharacterModal: React.FC<Props> = ({
  workId,
  existingNames,
  onImported,
  onClose,
}) => {
  const [rawText, setRawText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingSet = useMemo(
    () => new Set(existingNames.map((n) => n.trim().toLowerCase())),
    [existingNames]
  );

  const parsedRows = useMemo(
    () => parseInputText(rawText, existingSet),
    [rawText, existingSet]
  );

  const targetRows = useMemo(
    () => (skipDuplicates ? parsedRows.filter((r) => !r.isDuplicate) : parsedRows),
    [parsedRows, skipDuplicates]
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    const bom = '\uFEFF';
    const header = HEADER_LABELS.join(',');
    const sampleRow = [
      '홍길동',
      '활빈당주',
      '23세',
      '남성',
      '인간/도적',
      '날렵한 체격에 짙은 눈썹',
      '의협심이 강하고 자유분방함',
      '호탕한 반말',
      '형님이라 부르거라.',
      '서자로 태어나 가문을 떠나 의적이 됨',
      '축지법, 분신술, 검술',
      '가족 이야기에 약함',
      '탐관오리를 벌하고 새 세상을 여는 것',
      '생존',
      '사실 대감댁의 친아들',
      '아버지를 아버지라 부르지 못하고; 오늘 밤 창고를 열겠다.; 백성의 눈물은 내가 닦는다.',
    ]
      .map((v) => `"${v.replace(/"/g, '""')}"`)
      .join(',');
    const blob = new Blob([`${bom}${header}\n${sampleRow}\n`], {
      type: 'text/csv;charset=utf-8',
    });
    saveAs(blob, '소설공방_캐릭터_일괄등록_양식.csv');
  };

  const handleSubmit = async () => {
    if (targetRows.length === 0) return;
    const now = Date.now();
    const newChars: Character[] = targetRows.map((row, idx) => ({
      id: uid('char'),
      workId,
      name: row.name,
      alias: row.alias,
      age: row.age,
      gender: row.gender,
      raceOrJob: row.raceOrJob,
      appearance: row.appearance,
      personality: row.personality,
      speechStyle: row.speechStyle,
      catchphrase: row.catchphrase,
      backstory: row.backstory,
      abilities: row.abilities,
      weaknesses: row.weaknesses,
      goal: row.goal,
      status: row.status,
      secret: row.secret,
      colorTag: MUTED_COLOR_TAGS[idx % MUTED_COLOR_TAGS.length].value,
      sampleDialogues: row.sampleDialogues,
      createdAt: now + idx,
      updatedAt: now + idx,
    }));

    await db.characters.bulkPut(newChars);
    onImported(newChars.length);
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
          <div>
            <span className="font-semibold text-sm">캐릭터 일괄 등록 (전체 16개 항목 지원)</span>
          </div>
          <button className="btn-white" onClick={onClose}>
            닫기
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-start justify-between flex-wrap gap-2">
            <div className="text-[11.5px] space-y-1 flex-1 min-w-[260px]" style={{ color: 'var(--text-muted)' }}>
              <p>
                <strong>방식 1 (표/CSV/엑셀)</strong>: 첫 줄에 항목명을 적으면 순서와 상관없이 자동 매핑됩니다. (구분자 <code>|</code>, <code>,</code>, 탭 자동 인식)
              </p>
              <p>
                <strong>방식 2 (블록 시트)</strong>: <code>이름: ...</code> / <code>외모: ...</code> / <code>능력: ...</code> 형식으로 적고 <code>---</code>로 캐릭터를 구분해 붙여넣기
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="btn-gray"
                onClick={() => setRawText(SAMPLE_TABLE_TEXT)}
              >
                표 예시 (16항목)
              </button>
              <button
                type="button"
                className="btn-gray"
                onClick={() => setRawText(SAMPLE_BLOCK_TEXT)}
              >
                시트 예시 (항목:값)
              </button>
              <button
                type="button"
                className="btn-white"
                onClick={handleDownloadCsvTemplate}
              >
                CSV 양식 받기
              </button>
              <button
                type="button"
                className="btn-white"
                onClick={() => fileInputRef.current?.click()}
              >
                CSV / TXT 불러오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,.tsv"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>
          </div>

          <textarea
            rows={8}
            className="input-paper w-full font-mono leading-relaxed resize-y"
            placeholder={`지원 항목 (16개 전체):\n이름 | 별명 | 나이 | 성별 | 종족/직업 | 외모 | 성격 | 말투 | 말버릇 | 배경 스토리 | 능력/스킬 | 약점 | 목표 | 상태 | 비밀 설정 | 예시 대사(;구분)\n\n또는 '항목: 값' 형식으로 여러 명을 --- 로 구분해 붙여넣으세요.`}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />

          {/* Options & Preview */}
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
              />
              <span>이미 등록된 이름(중복) 건너뛰기</span>
            </label>
            <span style={{ color: 'var(--text-muted)' }}>
              인식됨 {parsedRows.length}명 · 등록 예정{' '}
              <strong style={{ color: 'var(--accent)' }}>{targetRows.length}명</strong>
            </span>
          </div>

          {parsedRows.length > 0 && (
            <div
              className="border rounded-[2px] overflow-x-auto max-h-56 overflow-y-auto"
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
                    <th className="px-2 py-1.5 font-medium">이름 (별명)</th>
                    <th className="px-2 py-1.5 font-medium">나이/성별/직업</th>
                    <th className="px-2 py-1.5 font-medium">외모·성격</th>
                    <th className="px-2 py-1.5 font-medium">말투·말버릇</th>
                    <th className="px-2 py-1.5 font-medium">능력·약점</th>
                    <th className="px-2 py-1.5 font-medium">채워진 항목</th>
                    <th className="px-2 py-1.5 font-medium">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.map((r, i) => (
                    <tr
                      key={i}
                      className="border-b last:border-b-0"
                      style={{
                        borderColor: 'var(--border-line)',
                        opacity: r.isDuplicate && skipDuplicates ? 0.45 : 1,
                      }}
                    >
                      <td className="px-2 py-1.5 font-medium whitespace-nowrap">
                        {r.name} {r.alias && <span style={{ color: 'var(--text-muted)' }}>({r.alias})</span>}
                      </td>
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        {[r.age, r.gender, r.raceOrJob].filter(Boolean).join(' · ') || '-'}
                      </td>
                      <td className="px-2 py-1.5 max-w-[160px] truncate">
                        {[r.appearance, r.personality].filter(Boolean).join(' / ') || '-'}
                      </td>
                      <td className="px-2 py-1.5 max-w-[160px] truncate">
                        {[r.speechStyle, r.catchphrase].filter(Boolean).join(' / ') || '-'}
                      </td>
                      <td className="px-2 py-1.5 max-w-[160px] truncate">
                        {[r.abilities, r.weaknesses].filter(Boolean).join(' / ') || '-'}
                      </td>
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        <strong style={{ color: 'var(--accent)' }}>{r.filledCount}/16</strong>
                      </td>
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        {r.isDuplicate ? (
                          <span style={{ color: 'var(--spell-spacing)' }}>중복</span>
                        ) : (
                          <span style={{ color: 'var(--accent)' }}>신규</span>
                        )}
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
            disabled={targetRows.length === 0}
            onClick={handleSubmit}
          >
            {targetRows.length}명 일괄 등록
          </button>
        </div>
      </div>
    </div>
  );
};
