export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function htmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const blocks: string[] = [];
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        blocks.push(node.textContent ?? '');
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        if (tag === 'br') {
          blocks.push('\n');
          return;
        }
        const isBlock = ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'li', 'blockquote'].includes(tag);
        el.childNodes.forEach(walk);
        if (isBlock) blocks.push('\n');
      }
    };
    walk(doc.body);
    return blocks.join('').replace(/\n{3,}/g, '\n\n').trimEnd();
  }
  return html
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trimEnd();
}

export function countChars(text: string): {
  withSpace: number;
  noSpace: number;
  manuscriptPages: number;
  serialRatio: number;
} {
  const normalized = text.replace(/\r\n/g, '\n');
  const withSpace = normalized.replace(/\n/g, '').length;
  const noSpace = normalized.replace(/\s+/g, '').length;
  const manuscriptPages = Number((withSpace / 200).toFixed(1));
  // 웹소설 1화 평균 5,000자 기준
  const serialRatio = Number((withSpace / 5000).toFixed(2));
  return { withSpace, noSpace, manuscriptPages, serialRatio };
}

/** Extract [[Name]] wiki links from text */
export function extractWikiLinks(text: string): string[] {
  const matches = new Set<string>();
  const re = /\[\[([^\[\]\n]{1,40})\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const name = m[1].trim();
    if (name) matches.add(name);
  }
  return Array.from(matches);
}

/** Check if a character is mentioned via @Name or [[Name]] or direct name mention */
export function isCharacterMentioned(text: string, charName: string): boolean {
  if (!text || !charName) return false;
  const escaped = charName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const explicit = new RegExp(`(@${escaped}|\\[\\[${escaped}\\]\\])`);
  if (explicit.test(text)) return true;
  return text.includes(charName);
}

export function formatDateShort(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}.${day} ${hh}:${mm}`;
}

export function formatDateYMD(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function plainTextToHtml(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return lines
    .map((line) => {
      const escaped = line
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return escaped ? `<p>${escaped}</p>` : '<p></p>';
    })
    .join('');
}
