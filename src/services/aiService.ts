import type {
  AppSettings,
  Chapter,
  Character,
  Foreshadow,
  RelationType,
  Work,
  WorldCategory,
  WorldEntry,
} from '../types/models';
import { RELATION_TYPES, WORLD_CATEGORIES } from '../utils/templates';

export type AiTaskType = 'continue' | 'polish' | 'tone_check' | 'foreshadow_summary';

async function fetchGeminiGenerate(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<Response> {
  const cleanModel = model.replace(/^models\//, '').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature },
    }),
  });
}

async function resolveAvailableGeminiModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const models: { name: string; supportedGenerationMethods?: string[] }[] = data?.models ?? [];
    const usable = models
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));

    // Strictly exclude preview/exp/omni/tts/image/audio/deprecated models first
    const stableFlash = usable.filter(
      (n) =>
        /^gemini-\d/.test(n) &&
        n.includes('flash') &&
        !n.includes('preview') &&
        !n.includes('exp') &&
        !n.includes('omni') &&
        !n.includes('tts') &&
        !n.includes('image') &&
        !n.includes('audio') &&
        !n.includes('2.0') &&
        !n.includes('1.5')
    );

    // Sort by numeric version descending, preferring standard flash & flash-lite
    stableFlash.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    return stableFlash;
  } catch {
    return [];
  }
}

export async function callAiRaw(
  settings: AppSettings,
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.65
): Promise<string> {
  if (!settings.aiEnabled) {
    throw new Error('상단 [설정]에서 AI 집필 보조를 먼저 켜고 API 키를 입력해 주세요.');
  }

  if (settings.aiProvider === 'gemini') {
    const apiKey = settings.geminiApiKey.trim();
    if (!apiKey) {
      throw new Error('상단 [설정]에서 Gemini API 키를 입력해 주세요.');
    }
    const primaryModel =
      !settings.geminiModel || settings.geminiModel === 'gemini-2.0-flash'
        ? 'gemini-3.8-flash'
        : settings.geminiModel.trim();

    let model = primaryModel;
    let res = await fetchGeminiGenerate(apiKey, model, systemPrompt, userPrompt, temperature);

    // On 404 or 429, try stable fallback models automatically
    if (res.status === 404 || res.status === 429) {
      const discovered = await resolveAvailableGeminiModels(apiKey);
      const candidates = Array.from(
        new Set([
          ...discovered,
          'gemini-2.5-flash',
          'gemini-2.5-flash-lite',
        ])
      ).filter((m) => m !== model);

      for (const candidate of candidates.slice(0, 3)) {
        const retryRes = await fetchGeminiGenerate(
          apiKey,
          candidate,
          systemPrompt,
          userPrompt,
          temperature
        );
        if (retryRes.ok) {
          model = candidate;
          res = retryRes;
          break;
        }
        // Keep latest non-404 response for clearer diagnostics
        if (retryRes.status !== 404) {
          model = candidate;
          res = retryRes;
        }
      }
    }

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 429) {
        throw new Error(
          `Gemini API 할당량 초과 (429, 모델: ${model}). 무료 API 키의 분당/일일 한도가 초과되었거나 Google AI Studio에서 결제 설정이 필요합니다. 1분 후 다시 시도하거나 설정에서 OpenRouter API를 이용해 주세요.`
        );
      }
      throw new Error(`Gemini API 오류 (${res.status}, 모델: ${model}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    const out = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!out) throw new Error('AI 응답이 비어 있습니다.');
    return out.trim();
  } else {
    if (!settings.openRouterApiKey.trim()) {
      throw new Error('상단 [설정]에서 OpenRouter API 키를 입력해 주세요.');
    }
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.openRouterApiKey.trim()}`,
      },
      body: JSON.stringify({
        model: settings.openRouterModel || 'google/gemini-2.0-flash-001',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenRouter API 오류 (${res.status}): ${errText.slice(0, 180)}`);
    }
    const data = await res.json();
    const out = data?.choices?.[0]?.message?.content;
    if (!out) throw new Error('AI 응답이 비어 있습니다.');
    return out.trim();
  }
}

function extractJsonArray<T>(raw: string): T[] {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const start = candidate.indexOf('[');
  const end = candidate.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI가 JSON 배열 형식으로 응답하지 못했습니다. 다시 시도해 주세요.');
  }
  return JSON.parse(candidate.slice(start, end + 1)) as T[];
}

export async function runAiAssist(params: {
  task: AiTaskType;
  settings: AppSettings;
  chapterText: string;
  selectedText?: string;
  characters: Character[];
  foreshadows: Foreshadow[];
}): Promise<string> {
  const { task, settings, chapterText, selectedText, characters, foreshadows } = params;

  const charSummary = characters
    .map(
      (c) =>
        `- ${c.name}: 말투(${c.speechStyle}), 말버릇(${c.catchphrase}), 예시 대사(${c.sampleDialogues
          .filter(Boolean)
          .join(' / ')})`
    )
    .join('\n');

  const foreSummary = foreshadows
    .map((f) => `- [${f.resolved ? '회수됨' : '미회수'}] ${f.title}: ${f.description}`)
    .join('\n');

  const systemPrompt =
    '당신은 한국 웹소설 편집자이자 집필 보조자입니다. 원작자의 문체와 분위기를 해치지 않고 간결하고 실용적인 한국어 제안을 제공합니다.';
  let userPrompt = '';
  const tailContext = chapterText.slice(-2200);

  switch (task) {
    case 'continue':
      userPrompt = `다음 웹소설 원고의 마지막 부분을 자연스럽게 이어서 3~5문단 분량으로 작성해 주세요. 기존 문체와 호흡을 그대로 유지하고, 불필요한 설명 없이 본문만 출력하세요.\n\n[원고]\n${tailContext}`;
      break;
    case 'polish':
      userPrompt = `다음 문장을 웹소설에 어울리게 더 매끄럽고 생동감 있게 다듬어 주세요. 원문의 의미는 유지하고, 다듬은 문장만 출력하세요.\n\n[대상 문장]\n${selectedText || chapterText.slice(-700)}`;
      break;
    case 'tone_check':
      userPrompt = `아래 캐릭터 말투 설정과 현재 원고의 대사를 비교하여, 캐릭터 말투 일관성이 어긋난 부분이 있는지 검토하고 구체적인 수정 제안을 항목별로 정리해 주세요.\n\n[캐릭터 설정]\n${charSummary || '(등록된 캐릭터 없음)'}\n\n[현재 원고]\n${tailContext}`;
      break;
    case 'foreshadow_summary':
      userPrompt = `아래 복선 목록과 현재 원고를 바탕으로, 현재 회차에서 회수하거나 이어갈 수 있는 복선 포인트를 간결하게 요약해 주세요.\n\n[복선 목록]\n${foreSummary || '(등록된 복선 없음)'}\n\n[현재 원고]\n${tailContext}`;
      break;
  }

  return callAiRaw(params.settings, systemPrompt, userPrompt, 0.7);
}

/** Free-form custom AI prompt with selectable work context */
export async function runAiCustomPrompt(params: {
  settings: AppSettings;
  prompt: string;
  includeChapter: boolean;
  includeCharacters: boolean;
  includeWorld: boolean;
  includeForeshadows: boolean;
  chapterText: string;
  selectedText?: string;
  characters: Character[];
  worldEntries: WorldEntry[];
  foreshadows: Foreshadow[];
}): Promise<string> {
  const blocks: string[] = [];
  if (params.selectedText?.trim()) {
    blocks.push(`[사용자가 선택한 본문]\n${params.selectedText.trim()}`);
  }
  if (params.includeChapter && params.chapterText.trim()) {
    blocks.push(`[현재 회차 원고]\n${params.chapterText.slice(-3000)}`);
  }
  if (params.includeCharacters && params.characters.length > 0) {
    const text = params.characters
      .slice(0, 25)
      .map(
        (c) =>
          `- ${c.name}(${c.alias || c.raceOrJob}): 성격=${c.personality}, 말투=${c.speechStyle}, 목표=${c.goal}`
      )
      .join('\n');
    blocks.push(`[캐릭터 설정]\n${text}`);
  }
  if (params.includeWorld && params.worldEntries.length > 0) {
    const text = params.worldEntries
      .slice(0, 25)
      .map((w) => `- [${w.category}] ${w.name}: ${w.description.slice(0, 180)}`)
      .join('\n');
    blocks.push(`[세계관 설정]\n${text}`);
  }
  if (params.includeForeshadows && params.foreshadows.length > 0) {
    const text = params.foreshadows
      .map((f) => `- [${f.resolved ? '회수' : '미회수'}] ${f.title}: ${f.description}`)
      .join('\n');
    blocks.push(`[복선 목록]\n${text}`);
  }

  const systemPrompt =
    '당신은 한국 웹소설 전문 기획·집필 AI 어시스턴트입니다. 제공된 작품 컨텍스트를 정확히 반영하여 사용자의 지시에 한국어로 답하세요.';
  const userPrompt = `${blocks.join('\n\n')}\n\n[사용자 요청]\n${params.prompt}`;
  return callAiRaw(params.settings, systemPrompt, userPrompt, 0.7);
}

export interface AiWorldBulkItem {
  name: string;
  category: WorldCategory;
  description: string;
  tags: string[];
  timelineDate?: string;
  timelineOrder?: number;
}

/** AI-powered master world-building splitter & categorizer */
export async function aiClassifyWorldBulk(params: {
  settings: AppSettings;
  rawText: string;
  customInstruction?: string;
}): Promise<AiWorldBulkItem[]> {
  const systemPrompt = `당신은 웹소설 세계관 위키 편집자입니다.
사용자가 제공한 설정집 텍스트를 의미 있는 위키 항목들로 분할하고, 반드시 아래 11개 카테고리 중 정확히 하나를 배정하세요:
${WORLD_CATEGORIES.join(', ')}

반드시 JSON 배열만 출력하세요. 다른 설명이나 마크다운 텍스트를 붙이지 마세요.
각 원소 스키마:
{
  "name": "항목 제목",
  "category": "11개 카테고리 중 정확히 하나",
  "description": "원문의 핵심 설정과 수치를 빠뜨리지 않고 정리한 본문",
  "tags": ["태그1", "태그2"],
  "timelineDate": "사건/연표인 경우 날짜 또는 권수(예: 1권 (1~25화)), 아니면 빈 문자열",
  "timelineOrder": 사건/연표 정렬용 숫자(없으면 null)
}`;

  const userPrompt = `${
    params.customInstruction?.trim()
      ? `[사용자 추가 지시]\n${params.customInstruction.trim()}\n\n`
      : ''
  }[세계관 설정집 원문]\n${params.rawText.slice(0, 22000)}`;

  const raw = await callAiRaw(params.settings, systemPrompt, userPrompt, 0.3);
  const parsed = extractJsonArray<Partial<AiWorldBulkItem>>(raw);

  return parsed
    .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
    .map((item) => ({
      name: String(item.name).trim(),
      category: WORLD_CATEGORIES.includes(item.category as WorldCategory)
        ? (item.category as WorldCategory)
        : '세계관 개요',
      description: String(item.description ?? '').trim(),
      tags: Array.isArray(item.tags) ? item.tags.map(String).filter(Boolean) : [],
      timelineDate: item.timelineDate ? String(item.timelineDate).trim() : undefined,
      timelineOrder:
        typeof item.timelineOrder === 'number' && !Number.isNaN(item.timelineOrder)
          ? item.timelineOrder
          : undefined,
    }));
}

export interface AiRelationSuggestion {
  sourceName: string;
  targetName: string;
  type: RelationType;
  label: string;
}

/** AI-powered character relationship graph analyzer */
export async function aiAnalyzeCharacterRelations(params: {
  settings: AppSettings;
  characters: Character[];
  customInstruction?: string;
}): Promise<AiRelationSuggestion[]> {
  const charList = params.characters
    .map(
      (c) =>
        `이름: ${c.name} | 별명: ${c.alias} | 직업/소속: ${c.raceOrJob} | 성격: ${c.personality} | 배경: ${c.backstory} | 목표: ${c.goal} | 비밀: ${c.secret}`
    )
    .join('\n');

  const systemPrompt = `당신은 웹소설 캐릭터 관계도 설계자입니다.
주어진 캐릭터들의 성격, 배경, 목표, 비밀을 분석하여 인물 간 핵심 관계를 도출하세요.
관계 유형(type)은 반드시 아래 목록 중 정확히 하나만 사용하세요:
${RELATION_TYPES.join(', ')}

반드시 JSON 배열만 출력하세요.
스키마:
[
  { "sourceName": "정확한 캐릭터 이름 A", "targetName": "정확한 캐릭터 이름 B", "type": "관계유형", "label": "짧은 관계 설명(15자 이내)" }
]`;

  const userPrompt = `${
    params.customInstruction?.trim()
      ? `[사용자 추가 지시]\n${params.customInstruction.trim()}\n\n`
      : ''
  }[등록된 캐릭터 목록]\n${charList}`;

  const raw = await callAiRaw(params.settings, systemPrompt, userPrompt, 0.4);
  const parsed = extractJsonArray<Partial<AiRelationSuggestion>>(raw);

  return parsed
    .filter((r) => r && r.sourceName && r.targetName && r.sourceName !== r.targetName)
    .map((r) => ({
      sourceName: String(r.sourceName).trim(),
      targetName: String(r.targetName).trim(),
      type: RELATION_TYPES.includes(r.type as RelationType)
        ? (r.type as RelationType)
        : '기타',
      label: String(r.label ?? r.type ?? '관계').trim(),
    }));
}

/** AI-powered character profile enrichment / custom prompt */
export async function aiAssistCharacter(params: {
  settings: AppSettings;
  character: Character;
  prompt: string;
}): Promise<string> {
  const c = params.character;
  const profile = `이름: ${c.name}
별명: ${c.alias}
나이/성별/종족·직업: ${c.age} / ${c.gender} / ${c.raceOrJob}
외모: ${c.appearance}
성격: ${c.personality}
말투: ${c.speechStyle}
말버릇: ${c.catchphrase}
배경: ${c.backstory}
능력: ${c.abilities}
약점: ${c.weaknesses}
목표: ${c.goal}
비밀: ${c.secret}
예시 대사: ${c.sampleDialogues.filter(Boolean).join(' / ')}`;

  const systemPrompt =
    '당신은 웹소설 캐릭터 설정 전문가입니다. 캐릭터의 입체감과 일관된 말투를 살려 간결하고 바로 활용 가능한 한국어 제안을 작성하세요.';
  const userPrompt = `[대상 캐릭터 프로필]\n${profile}\n\n[사용자 요청]\n${params.prompt}`;
  return callAiRaw(params.settings, systemPrompt, userPrompt, 0.75);
}

/** AI-powered plot & foreshadowing assistant */
export async function aiAssistPlot(params: {
  settings: AppSettings;
  work: Work;
  chapters: Chapter[];
  foreshadows: Foreshadow[];
  prompt: string;
}): Promise<string> {
  const chapList = params.chapters
    .slice(0, 30)
    .map((c) => `- ${c.title} (${c.status}): ${c.memo || c.plainText.slice(0, 80)}`)
    .join('\n');
  const foreList = params.foreshadows
    .map((f) => `- [${f.resolved ? '회수' : '미회수'}] ${f.title}: ${f.description}`)
    .join('\n');

  const systemPrompt =
    '당신은 웹소설 플롯·복선 설계 전문가입니다. 기승전결과 회차 엔딩 훅, 복선 회수 타이밍을 구체적으로 제안하세요.';
  const userPrompt = `[작품] ${params.work.title} (${params.work.genre})
[시놉시스] ${params.work.synopsis}
[전체 줄거리] ${params.work.overallPlot}

[회차 목록]
${chapList || '(없음)'}

[복선 목록]
${foreList || '(없음)'}

[사용자 요청]
${params.prompt}`;

  return callAiRaw(params.settings, systemPrompt, userPrompt, 0.7);
}
