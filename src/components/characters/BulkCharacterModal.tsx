import React, { useMemo, useRef, useState } from 'react';
import { db } from '../../db/database';
import type { Character } from '../../types/models';
import { MUTED_COLOR_TAGS } from '../../utils/templates';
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
  personality: string;
  speechStyle: string;
  isDuplicate: boolean;
}

const SAMPLE_TEXT = `윤하진 | 그림자 서기 | 24세 | 남성 | 인간/황실 서기관 | 치밀하고 과묵함 | 건조한 존댓말
서연화 | 백매화 | 22세 | 여성 | 인간/약초사 | 다정하지만 단호함 | 부드러운 하오체
발터 | 철벽의 기사 | 41세 | 남성 | 인간/근위대장 | 우직하고 충직함 | 굵직한 반말`;

function splitLine(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((s) => s.trim());
  if (line.includes('|')) return line.split('|').map((s) => s.trim());
  if (line.includes(',')) return line.split(',').map((s) => s.trim());
  return [line.trim()];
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

  const parsedRows = useMemo<ParsedRow[]>(() => {
    const lines = rawText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const seen = new Set<string>();
    const rows: ParsedRow[] = [];

    for (const line of lines) {
      const cols = splitLine(line);
      const name = cols[0] ?? '';
      if (!name) continue;
      // Skip common header row if pasted from spreadsheet
      if (rows.length === 0 && (name === '이름' || name.toLowerCase() === 'name')) {
        continue;
      }
      const key = name.toLowerCase();
      const isDuplicate = existingSet.has(key) || seen.has(key);
      seen.add(key);

      rows.push({
        name,
        alias: cols[1] ?? '',
        age: cols[2] ?? '',
        gender: cols[3] ?? '',
        raceOrJob: cols[4] ?? '',
        personality: cols[5] ?? '',
        speechStyle: cols[6] ?? '',
        isDuplicate,
      });
    }
    return rows;
  }, [rawText, existingSet]);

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
      appearance: '',
      personality: row.personality,
      speechStyle: row.speechStyle,
      catchphrase: '',
      backstory: '',
      abilities: '',
      weaknesses: '',
      goal: '',
      status: '생존',
      secret: '',
      colorTag: MUTED_COLOR_TAGS[idx % MUTED_COLOR_TAGS.length].value,
      sampleDialogues: ['', '', ''],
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
        className="w-full max-w-3xl max-h-[85vh] flex flex-col border rounded-[2px] text-xs"
        style={{ backgroundColor: 'var(--bg-paper)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-2.5 border-b"
          style={{ borderColor: 'var(--border-line)' }}
        >
          <span className="font-semibold text-sm">캐릭터 일괄 등록</span>
          <button className="btn-white" onClick={onClose}>
            닫기
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              한 줄에 한 명씩 입력하세요. 이름만 적거나 <code>이름 | 별명 | 나이 | 성별 | 종족/직업 | 성격 | 말투</code> 형식을 지원합니다. (엑셀·구글시트 복사 붙여넣기 및 CSV/TXT 업로드 가능)
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="btn-gray"
                onClick={() => setRawText(SAMPLE_TEXT)}
              >
                예시 채우기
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
            rows={7}
            className="input-paper w-full font-mono leading-relaxed resize-y"
            placeholder={`예시:\n한서진 | 잿빛 사서 | 20세 | 남성 | 인간/사서 | 차분함 | 정중한 존댓말\n이세린 | 철의 감찰관 | 26세 | 여성 | 인간/감찰관 | 원칙주의 | 간결한 어조\n강무혁`}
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
              className="border rounded-[2px] overflow-x-auto max-h-52 overflow-y-auto"
              style={{ borderColor: 'var(--border-line)' }}
            >
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      borderColor: 'var(--border-line)',
                      backgroundColor: 'var(--bg-sidebar)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="px-2 py-1.5 font-medium">이름</th>
                    <th className="px-2 py-1.5 font-medium">별명</th>
                    <th className="px-2 py-1.5 font-medium">나이/성별</th>
                    <th className="px-2 py-1.5 font-medium">종족/직업</th>
                    <th className="px-2 py-1.5 font-medium">성격·말투</th>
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
                      <td className="px-2 py-1.5 font-medium">{r.name}</td>
                      <td className="px-2 py-1.5">{r.alias || '-'}</td>
                      <td className="px-2 py-1.5">
                        {[r.age, r.gender].filter(Boolean).join(' / ') || '-'}
                      </td>
                      <td className="px-2 py-1.5">{r.raceOrJob || '-'}</td>
                      <td className="px-2 py-1.5 truncate max-w-[180px]">
                        {[r.personality, r.speechStyle].filter(Boolean).join(' · ') || '-'}
                      </td>
                      <td className="px-2 py-1.5">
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
