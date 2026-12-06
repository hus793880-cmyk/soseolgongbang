import { db } from '../db/database';
import type { SpellIssue } from '../types/models';

interface LocalRule {
  pattern: RegExp;
  type: 'spelling' | 'spacing' | 'particle';
  message: string;
  suggestions: (match: string) => string[];
}

const LOCAL_KOREAN_RULES: LocalRule[] = [
  // 자주 틀리는 맞춤법
  {
    pattern: /어떻해/g,
    type: 'spelling',
    message: "'어떻게 해'의 준말은 '어떡해'가 맞습니다.",
    suggestions: () => ['어떡해', '어떻게 해'],
  },
  {
    pattern: /몇일/g,
    type: 'spelling',
    message: "'며칠'이 표준어입니다.",
    suggestions: () => ['며칠'],
  },
  {
    pattern: /설레임/g,
    type: 'spelling',
    message: "'설렘'이 바른 표기입니다.",
    suggestions: () => ['설렘'],
  },
  {
    pattern: /설레였/g,
    type: 'spelling',
    message: "'설렜'이 바른 표기입니다.",
    suggestions: () => ['설렜'],
  },
  {
    pattern: /왠만하면/g,
    type: 'spelling',
    message: "'웬만하면'이 바른 표기입니다.",
    suggestions: () => ['웬만하면'],
  },
  {
    pattern: /왠일이/g,
    type: 'spelling',
    message: "'웬일이'가 바른 표기입니다.",
    suggestions: () => ['웬일이'],
  },
  {
    pattern: /금새/g,
    type: 'spelling',
    message: "'금세(금시에)'가 바른 표기입니다.",
    suggestions: () => ['금세'],
  },
  {
    pattern: /오랫만에/g,
    type: 'spelling',
    message: "'오랜만에'가 바른 표기입니다.",
    suggestions: () => ['오랜만에'],
  },
  {
    pattern: /역활/g,
    type: 'spelling',
    message: "'역할'이 바른 표기입니다.",
    suggestions: () => ['역할'],
  },
  {
    pattern: /어의없/g,
    type: 'spelling',
    message: "'어이없'이 바른 표기입니다.",
    suggestions: () => ['어이없'],
  },
  {
    pattern: /문안하/g,
    type: 'spelling',
    message: "'무난하-'가 바른 표기인지 확인해 보세요.",
    suggestions: () => ['무난하'],
  },
  {
    pattern: /않되/g,
    type: 'spelling',
    message: "'안 되-' 또는 '안 돼'가 바른 표기입니다.",
    suggestions: () => ['안 되', '안 돼'],
  },
  {
    pattern: /안되요/g,
    type: 'spelling',
    message: "'안 돼요'가 바른 표기입니다.",
    suggestions: () => ['안 돼요', '안 되어요'],
  },
  {
    pattern: /되요(?=[.,!?\s]|$)/g,
    type: 'spelling',
    message: "'돼요(되어요)'가 바른 표기입니다.",
    suggestions: () => ['돼요', '되어요'],
  },
  {
    pattern: /됬/g,
    type: 'spelling',
    message: "'됐(되었)'이 바른 표기입니다.",
    suggestions: () => ['됐', '되었'],
  },
  {
    pattern: /뵈요(?=[.,!?\s]|$)/g,
    type: 'spelling',
    message: "'봬요(뵈어요)'가 바른 표기입니다.",
    suggestions: () => ['봬요', '뵈어요'],
  },
  {
    pattern: /바래요/g,
    type: 'spelling',
    message: "'바라요'가 표준어입니다.",
    suggestions: () => ['바라요'],
  },
  {
    pattern: /틀리다/g,
    type: 'spelling',
    message: "차이를 뜻할 때는 '다르다'를 씁니다.",
    suggestions: () => ['다르다', '틀리다'],
  },
  {
    pattern: /할려고/g,
    type: 'spelling',
    message: "'하려고'가 바른 표기입니다.",
    suggestions: () => ['하려고'],
  },
  {
    pattern: /갈려고/g,
    type: 'spelling',
    message: "'가려고'가 바른 표기입니다.",
    suggestions: () => ['가려고'],
  },
  {
    pattern: /일부로/g,
    type: 'spelling',
    message: "'일부러'가 바른 표기입니다.",
    suggestions: () => ['일부러'],
  },
  {
    pattern: /깨끗히/g,
    type: 'spelling',
    message: "'깨끗이'가 바른 표기입니다.",
    suggestions: () => ['깨끗이'],
  },
  {
    pattern: /곰곰히/g,
    type: 'spelling',
    message: "'곰곰이'가 바른 표기입니다.",
    suggestions: () => ['곰곰이'],
  },
  {
    pattern: /솔직이/g,
    type: 'spelling',
    message: "'솔직히'가 바른 표기입니다.",
    suggestions: () => ['솔직히'],
  },
  {
    pattern: /빈털털이/g,
    type: 'spelling',
    message: "'빈털터리'가 바른 표기입니다.",
    suggestions: () => ['빈털터리'],
  },
  {
    pattern: /마추다|마춰/g,
    type: 'spelling',
    message: "'맞추다/맞춰'가 바른 표기입니다.",
    suggestions: (m) => (m.includes('춰') ? ['맞춰'] : ['맞추다']),
  },
  {
    pattern: /부딪히다|부딛히/g,
    type: 'spelling',
    message: "'부딪히-' 또는 '부딪치-'가 바른 표기입니다.",
    suggestions: () => ['부딪히', '부딪치'],
  },
  // 띄어쓰기
  {
    pattern: /할수있/g,
    type: 'spacing',
    message: "의존명사 '수'는 앞뒤를 띄어 씁니다.",
    suggestions: () => ['할 수 있'],
  },
  {
    pattern: /할수없/g,
    type: 'spacing',
    message: "의존명사 '수'는 앞뒤를 띄어 씁니다.",
    suggestions: () => ['할 수 없'],
  },
  {
    pattern: /할것이다/g,
    type: 'spacing',
    message: "의존명사 '것'은 띄어 씁니다.",
    suggestions: () => ['할 것이다'],
  },
  {
    pattern: /할것같/g,
    type: 'spacing',
    message: "의존명사 '것'은 띄어 씁니다.",
    suggestions: () => ['할 것 같'],
  },
  {
    pattern: /그럴수/g,
    type: 'spacing',
    message: "의존명사 '수'는 띄어 씁니다.",
    suggestions: () => ['그럴 수'],
  },
  {
    pattern: /알수없/g,
    type: 'spacing',
    message: "의존명사 '수'는 띄어 씁니다.",
    suggestions: () => ['알 수 없'],
  },
  {
    pattern: /볼수있/g,
    type: 'spacing',
    message: "의존명사 '수'는 띄어 씁니다.",
    suggestions: () => ['볼 수 있'],
  },
  {
    pattern: /뿐만아니라/g,
    type: 'spacing',
    message: "'뿐만 아니라'로 띄어 씁니다.",
    suggestions: () => ['뿐만 아니라'],
  },
  {
    pattern: /한번도/g,
    type: 'spacing',
    message: "'한 번도'로 띄어 씁니다.",
    suggestions: () => ['한 번도'],
  },
  {
    pattern: /어느새가/g,
    type: 'spacing',
    message: "'어느새'로 써야 자연스럽습니다.",
    suggestions: () => ['어느새'],
  },
  {
    pattern: /그렇기때문에/g,
    type: 'spacing',
    message: "'그렇기 때문에'로 띄어 씁니다.",
    suggestions: () => ['그렇기 때문에'],
  },
];

function hasBatchim(char: string): boolean | null {
  const code = char.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return null;
  return (code - 0xac00) % 28 !== 0;
}

/** Detect simple Korean particle mismatches (은/는, 이/가, 을/를, 과/와) on clear noun+particle tokens */
function detectParticleIssues(text: string): Omit<SpellIssue, 'from' | 'to'>[] {
  const issues: Omit<SpellIssue, 'from' | 'to'>[] = [];
  // Common clear nouns where particle mismatch is obvious
  const nounList = [
    '서고', '검', '책', '사서', '황제', '교단', '시계', '마법', '잉크',
    '사람', '마음', '세상', '시간', '목소리', '그림자', '비밀', '기록',
    '이름', '손', '눈', '칼', '밤', '빛', '어둠', '불길', '바람', '소리',
  ];
  const nounPattern = new RegExp(`(?<![가-힣])(${nounList.join('|')})(은|는|을|를|과|와)(?=[\\s.,!?"'”’]|$)`, 'g');
  let m: RegExpExecArray | null;
  while ((m = nounPattern.exec(text)) !== null) {
    const noun = m[1];
    const particle = m[2];
    const lastChar = noun[noun.length - 1];
    const batchim = hasBatchim(lastChar);
    if (batchim === null) continue;

    let expected: string | null = null;
    if (particle === '은' && !batchim) expected = '는';
    if (particle === '는' && batchim) expected = '은';
    if (particle === '을' && !batchim) expected = '를';
    if (particle === '를' && batchim) expected = '을';
    if (particle === '과' && !batchim) expected = '와';
    if (particle === '와' && batchim) expected = '과';

    if (expected) {
      issues.push({
        id: `local_p_${m.index}_${m[0]}`,
        textOffset: m.index,
        textLength: m[0].length,
        wrongText: m[0],
        type: 'particle',
        message: `받침에 맞는 조사 '${expected}' 사용을 권장합니다.`,
        suggestions: [`${noun}${expected}`],
        source: 'local',
      });
    }
  }
  return issues;
}

export function runLocalSpellcheck(text: string, ignoredWords: Set<string>): Omit<SpellIssue, 'from' | 'to'>[] {
  const issues: Omit<SpellIssue, 'from' | 'to'>[] = [];

  for (const rule of LOCAL_KOREAN_RULES) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const wrongText = m[0];
      if (ignoredWords.has(wrongText)) continue;
      issues.push({
        id: `local_${m.index}_${wrongText}`,
        textOffset: m.index,
        textLength: wrongText.length,
        wrongText,
        type: rule.type,
        message: rule.message,
        suggestions: rule.suggestions(wrongText).slice(0, 3),
        source: 'local',
      });
    }
  }

  for (const pIssue of detectParticleIssues(text)) {
    if (!ignoredWords.has(pIssue.wrongText)) {
      issues.push(pIssue);
    }
  }

  return issues;
}

async function runLanguageToolApi(
  text: string,
  ignoredWords: Set<string>
): Promise<Omit<SpellIssue, 'from' | 'to'>[]> {
  if (!text.trim() || text.length > 18000) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const params = new URLSearchParams();
    params.append('text', text);
    params.append('language', 'ko-KR');

    const res = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return [];

    const data = await res.json();
    if (!Array.isArray(data.matches)) return [];

    const results: Omit<SpellIssue, 'from' | 'to'>[] = [];
    for (const match of data.matches) {
      const wrongText = text.slice(match.offset, match.offset + match.length);
      if (!wrongText.trim() || ignoredWords.has(wrongText)) continue;
      const catId = String(match.rule?.category?.id ?? '').toLowerCase();
      let type: SpellIssue['type'] = 'spelling';
      if (catId.includes('whitespace') || catId.includes('spacing')) {
        type = 'spacing';
      } else if (catId.includes('grammar')) {
        type = 'particle';
      }
      const suggestions = (match.replacements ?? [])
        .map((r: { value: string }) => r.value)
        .filter(Boolean)
        .slice(0, 3);

      results.push({
        id: `lt_${match.offset}_${wrongText}`,
        textOffset: match.offset,
        textLength: match.length,
        wrongText,
        type,
        message: match.message || '맞춤법을 확인해 주세요.',
        suggestions,
        source: 'languagetool',
      });
    }
    return results;
  } catch {
    clearTimeout(timeout);
    return [];
  }
}

export async function checkKoreanSpelling(
  text: string,
  useApi: boolean
): Promise<Omit<SpellIssue, 'from' | 'to'>[]> {
  if (!text.trim()) return [];
  const dictEntries = await db.userDictionary.toArray();
  const ignoredWords = new Set(dictEntries.map((d) => d.word));

  const localIssues = runLocalSpellcheck(text, ignoredWords);
  let apiIssues: Omit<SpellIssue, 'from' | 'to'>[] = [];

  if (useApi && typeof navigator !== 'undefined' && navigator.onLine) {
    apiIssues = await runLanguageToolApi(text, ignoredWords);
  }

  // Merge and deduplicate overlapping spans (prefer local Korean rules on overlap)
  const merged = [...localIssues];
  for (const item of apiIssues) {
    const overlaps = merged.some(
      (m) =>
        item.textOffset < m.textOffset + m.textLength &&
        item.textOffset + item.textLength > m.textOffset
    );
    if (!overlaps) {
      merged.push(item);
    }
  }

  return merged.sort((a, b) => a.textOffset - b.textOffset);
}

export async function addWordToUserDictionary(word: string): Promise<void> {
  const trimmed = word.trim();
  if (!trimmed) return;
  await db.userDictionary.put({ word: trimmed, addedAt: Date.now() });
}
