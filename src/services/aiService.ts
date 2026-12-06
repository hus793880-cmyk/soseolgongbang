import type { AppSettings, Character, Foreshadow } from '../types/models';

export type AiTaskType = 'continue' | 'polish' | 'tone_check' | 'foreshadow_summary';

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
    .map((c) => `- ${c.name}: 말투(${c.speechStyle}), 말버릇(${c.catchphrase}), 예시 대사(${c.sampleDialogues.join(' / ')})`)
    .join('\n');

  const foreSummary = foreshadows
    .map((f) => `- [${f.resolved ? '회수됨' : '미회수'}] ${f.title}: ${f.description}`)
    .join('\n');

  let systemPrompt =
    '당신은 한국 웹소설 편집자이자 집필 보조자입니다. 원작자의 문체와 분위기를 해치지 않고 간결하고 실용적인 한국어 제안을 제공합니다.';
  let userPrompt = '';

  const tailContext = chapterText.slice(-1800);

  switch (task) {
    case 'continue':
      userPrompt = `다음 웹소설 원고의 마지막 부분을 자연스럽게 이어서 3~5문단 분량으로 작성해 주세요. 기존 문체와 호흡을 그대로 유지하고, 불필요한 설명 없이 본문만 출력하세요.\n\n[원고]\n${tailContext}`;
      break;
    case 'polish':
      userPrompt = `다음 문장을 웹소설에 어울리게 더 매끄럽고 생동감 있게 다듬어 주세요. 원문의 의미는 유지하고, 다듬은 문장만 출력하세요.\n\n[대상 문장]\n${selectedText || chapterText.slice(-600)}`;
      break;
    case 'tone_check':
      userPrompt = `아래 캐릭터 말투 설정과 현재 원고의 대사를 비교하여, 캐릭터 말투 일관성이 어긋난 부분이 있는지 검토하고 구체적인 수정 제안을 항목별로 정리해 주세요.\n\n[캐릭터 설정]\n${charSummary || '(등록된 캐릭터 없음)'}\n\n[현재 원고]\n${tailContext}`;
      break;
    case 'foreshadow_summary':
      userPrompt = `아래 복선 목록과 현재 원고를 바탕으로, 현재 회차에서 회수하거나 이어갈 수 있는 복선 포인트를 간결하게 요약해 주세요.\n\n[복선 목록]\n${foreSummary || '(등록된 복선 없음)'}\n\n[현재 원고]\n${tailContext}`;
      break;
  }

  if (settings.aiProvider === 'gemini') {
    if (!settings.geminiApiKey.trim()) {
      throw new Error('설정에서 Gemini API 키를 입력해 주세요.');
    }
    const model = settings.geminiModel || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.7 },
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API 오류 (${res.status}): ${errText.slice(0, 160)}`);
    }
    const data = await res.json();
    const out = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!out) throw new Error('응답 텍스트가 비어 있습니다.');
    return out.trim();
  } else {
    if (!settings.openRouterApiKey.trim()) {
      throw new Error('설정에서 OpenRouter API 키를 입력해 주세요.');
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
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenRouter API 오류 (${res.status}): ${errText.slice(0, 160)}`);
    }
    const data = await res.json();
    const out = data?.choices?.[0]?.message?.content;
    if (!out) throw new Error('응답 텍스트가 비어 있습니다.');
    return out.trim();
  }
}
