import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import mammoth from 'mammoth';
import { db } from '../db/database';
import type { Chapter, Work } from '../types/models';
import { countChars, htmlToPlainText, plainTextToHtml, uid } from '../utils/textUtils';

function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'untitled';
}

export function exportChapterTxt(work: Work, chapter: Chapter): void {
  const content = `${work.title}\n${chapter.title}\n${'='.repeat(30)}\n\n${chapter.plainText}\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  saveAs(blob, `${sanitizeFilename(work.title)}_${sanitizeFilename(chapter.title)}.txt`);
}

export async function exportChapterDocx(work: Work, chapter: Chapter): Promise<void> {
  const lines = chapter.plainText.split('\n');
  const paragraphs: Paragraph[] = [
    new Paragraph({
      text: work.title,
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 120 },
    }),
    new Paragraph({
      text: chapter.title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 320 },
    }),
    ...lines.map(
      (line) =>
        new Paragraph({
          children: [
            new TextRun({
              text: line,
              font: 'Batang',
              size: 22, // 11pt
            }),
          ],
          spacing: { after: 180, line: 360 },
        })
    ),
  ];

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${sanitizeFilename(work.title)}_${sanitizeFilename(chapter.title)}.docx`);
}

export function exportChapterPdf(work: Work, chapter: Chapter): void {
  const win = window.open('', '_blank', 'width=840,height=960');
  if (!win) {
    alert('팝업이 차단되어 있습니다. 팝업 허용 후 다시 시도해 주세요.');
    return;
  }
  const safeTitle = work.title.replace(/</g, '&lt;');
  const safeChap = chapter.title.replace(/</g, '&lt;');
  win.document.write(`<!doctype html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle} - ${safeChap}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700&display=swap" rel="stylesheet">
  <style>
    @page { margin: 25mm 22mm; }
    body {
      font-family: 'Noto Serif KR', Georgia, serif;
      color: #1A1A1A;
      line-height: 1.85;
      font-size: 11.5pt;
      max-width: 680px;
      margin: 0 auto;
    }
    .work-title { font-size: 10pt; color: #666; margin-bottom: 6px; }
    .chap-title { font-size: 18pt; font-weight: 700; margin: 0 0 28px; padding-bottom: 12px; border-bottom: 1px solid #DDD; }
    p { margin: 0 0 0.9em; word-break: keep-all; }
    blockquote { border-left: 2px solid #999; padding-left: 12px; color: #555; margin: 1em 0; }
    hr { border: none; border-top: 1px solid #CCC; margin: 1.5em 0; }
  </style>
</head>
<body>
  <div class="work-title">${safeTitle}</div>
  <h1 class="chap-title">${safeChap}</h1>
  <div>${chapter.contentHtml}</div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 350); };</script>
</body>
</html>`);
  win.document.close();
}

export async function exportWorkEpub(work: Work, chapters: Chapter[]): Promise<void> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const sorted = [...chapters].sort((a, b) => a.order - b.order);
  const manifestItems = sorted
    .map(
      (_, i) =>
        `    <item id="chap${i + 1}" href="chap${i + 1}.xhtml" media-type="application/xhtml+xml"/>`
    )
    .join('\n');
  const spineItems = sorted.map((_, i) => `    <itemref idref="chap${i + 1}"/>`).join('\n');
  const navPoints = sorted
    .map(
      (c, i) => `    <navPoint id="nav${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${escapeXml(c.title)}</text></navLabel>
      <content src="chap${i + 1}.xhtml"/>
    </navPoint>`
    )
    .join('\n');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="BookId">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${escapeXml(work.title)}</dc:title>
    <dc:language>ko</dc:language>
    <dc:identifier id="BookId">urn:uuid:${work.id}</dc:identifier>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
${manifestItems}
  </manifest>
  <spine toc="ncx">
${spineItems}
  </spine>
</package>`
  );

  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="urn:uuid:${work.id}"/></head>
  <docTitle><text>${escapeXml(work.title)}</text></docTitle>
  <navMap>
${navPoints}
  </navMap>
</ncx>`
  );

  sorted.forEach((chap, i) => {
    const bodyParagraphs = chap.plainText
      .split('\n')
      .map((line) => `<p>${escapeXml(line) || '&#160;'}</p>`)
      .join('\n');
    zip.file(
      `OEBPS/chap${i + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="ko">
<head><title>${escapeXml(chap.title)}</title></head>
<body>
  <h1>${escapeXml(chap.title)}</h1>
  ${bodyParagraphs}
</body>
</html>`
    );
  });

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  saveAs(blob, `${sanitizeFilename(work.title)}.epub`);
}

export async function exportWorkZip(work: Work, chapters: Chapter[]): Promise<void> {
  const zip = new JSZip();
  const sorted = [...chapters].sort((a, b) => a.order - b.order);
  const folder = zip.folder(sanitizeFilename(work.title))!;

  sorted.forEach((chap, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    folder.file(
      `${num}_${sanitizeFilename(chap.title)}.txt`,
      `${chap.title}\n${'='.repeat(30)}\n\n${chap.plainText}\n`
    );
  });

  const [characters, worldEntries, plotCards, foreshadows] = await Promise.all([
    db.characters.where('workId').equals(work.id).toArray(),
    db.worldEntries.where('workId').equals(work.id).toArray(),
    db.plotCards.where('workId').equals(work.id).toArray(),
    db.foreshadows.where('workId').equals(work.id).toArray(),
  ]);

  folder.file(
    'work_metadata.json',
    JSON.stringify({ work, characters, worldEntries, plotCards, foreshadows }, null, 2)
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  saveAs(blob, `${sanitizeFilename(work.title)}_전체.zip`);
}

export async function importFileAsChapter(
  file: File,
  workId: string,
  nextOrder: number
): Promise<{ chapter?: Chapter; warning?: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const baseTitle = file.name.replace(/\.[^.]+$/, '');

  if (ext === 'hwp' || ext === 'hwpx') {
    return {
      warning:
        'HWP/HWPX 파일은 한글 프로그램에서 TXT 또는 DOCX로 변환한 뒤 가져오시면 서식과 텍스트가 정확하게 불러와집니다.',
    };
  }

  let plainText = '';
  if (ext === 'txt') {
    plainText = await file.text();
  } else if (ext === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer });
    plainText = res.value;
  } else {
    return { warning: '지원하지 않는 파일 형식입니다. TXT 또는 DOCX 파일을 선택해 주세요.' };
  }

  const contentHtml = plainTextToHtml(plainText);
  const cleanPlain = htmlToPlainText(contentHtml);
  const counts = countChars(cleanPlain);
  const now = Date.now();

  const chapter: Chapter = {
    id: uid('chap'),
    workId,
    order: nextOrder,
    title: baseTitle,
    contentHtml,
    plainText: cleanPlain,
    charCountWithSpace: counts.withSpace,
    charCountNoSpace: counts.noSpace,
    memo: `${file.name}에서 가져온 회차`,
    status: '초안',
    createdAt: now,
    updatedAt: now,
  };

  await db.chapters.put(chapter);
  return { chapter };
}

export async function exportFullBackupJson(): Promise<string> {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: '소설공방',
    works: await db.works.toArray(),
    chapters: await db.chapters.toArray(),
    snapshots: await db.snapshots.toArray(),
    characters: await db.characters.toArray(),
    relations: await db.relations.toArray(),
    worldEntries: await db.worldEntries.toArray(),
    plotCards: await db.plotCards.toArray(),
    foreshadows: await db.foreshadows.toArray(),
    ideas: await db.ideas.toArray(),
    dailyStats: await db.dailyStats.toArray(),
    userDictionary: await db.userDictionary.toArray(),
    settings: await db.settings.toArray(),
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const dateStr = new Date().toISOString().slice(0, 10);
  saveAs(blob, `소설공방_전체백업_${dateStr}.json`);
  return json;
}

export async function importFullBackupJson(file: File): Promise<void> {
  const text = await file.text();
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.works)) {
    throw new Error('올바른 소설공방 백업 JSON 파일이 아닙니다.');
  }

  await db.transaction(
    'rw',
    [
      db.works,
      db.chapters,
      db.snapshots,
      db.characters,
      db.relations,
      db.worldEntries,
      db.plotCards,
      db.foreshadows,
      db.ideas,
      db.dailyStats,
      db.userDictionary,
    ],
    async () => {
      if (data.works?.length) await db.works.bulkPut(data.works);
      if (data.chapters?.length) await db.chapters.bulkPut(data.chapters);
      if (data.snapshots?.length) await db.snapshots.bulkPut(data.snapshots);
      if (data.characters?.length) await db.characters.bulkPut(data.characters);
      if (data.relations?.length) await db.relations.bulkPut(data.relations);
      if (data.worldEntries?.length) await db.worldEntries.bulkPut(data.worldEntries);
      if (data.plotCards?.length) await db.plotCards.bulkPut(data.plotCards);
      if (data.foreshadows?.length) await db.foreshadows.bulkPut(data.foreshadows);
      if (data.ideas?.length) await db.ideas.bulkPut(data.ideas);
      if (data.dailyStats?.length) await db.dailyStats.bulkPut(data.dailyStats);
      if (data.userDictionary?.length) await db.userDictionary.bulkPut(data.userDictionary);
    }
  );
}

/** Daily automatic local backup snapshot saved to localStorage */
export async function runDailyAutoBackupIfNeeded(todayKey: string): Promise<void> {
  const settings = await db.settings.get('default');
  if (!settings || settings.lastAutoBackupDate === todayKey) return;

  try {
    const snapshot = {
      date: todayKey,
      works: await db.works.toArray(),
      chapters: await db.chapters.toArray(),
      characters: await db.characters.toArray(),
      worldEntries: await db.worldEntries.toArray(),
      foreshadows: await db.foreshadows.toArray(),
    };
    const serialized = JSON.stringify(snapshot);
    // Keep safely within localStorage quota (~3MB limit)
    if (serialized.length < 3_000_000) {
      localStorage.setItem('soseolgongbang_daily_backup', serialized);
      localStorage.setItem('soseolgongbang_daily_backup_date', todayKey);
    }
    await db.settings.update('default', { lastAutoBackupDate: todayKey });
  } catch {
    // Ignore storage quota errors silently
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
