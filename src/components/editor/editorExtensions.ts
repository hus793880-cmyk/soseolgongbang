import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import type { SpellIssue } from '../../types/models';

export const highlightPluginKey = new PluginKey('soseolHighlight');

export interface HighlightState {
  spellIssues: SpellIssue[];
  searchQuery: string;
  activeMatchIndex: number;
  decorations: DecorationSet;
  searchMatchCount: number;
  searchMatches: { from: number; to: number }[];
}

/** Map plain text character offsets (from doc.textBetween('\n')) to ProseMirror positions */
export function mapTextOffsetsToDocPositions(
  doc: PMNode
): { plainText: string; mapOffset: (offset: number) => number } {
  const segments: { textOffset: number; pmPos: number; length: number }[] = [];
  let plainText = '';
  let firstBlock = true;

  doc.descendants((node, pos) => {
    if (node.isBlock && node.type.name !== 'doc') {
      if (!firstBlock && node.isTextblock) {
        plainText += '\n';
      }
      if (node.isTextblock) {
        firstBlock = false;
      }
    }
    if (node.isText && node.text) {
      segments.push({
        textOffset: plainText.length,
        pmPos: pos,
        length: node.text.length,
      });
      plainText += node.text;
    }
  });

  const mapOffset = (offset: number): number => {
    for (const seg of segments) {
      if (offset >= seg.textOffset && offset <= seg.textOffset + seg.length) {
        return seg.pmPos + (offset - seg.textOffset);
      }
    }
    return 1;
  };

  return { plainText, mapOffset };
}

function buildDecorations(
  doc: PMNode,
  spellIssues: SpellIssue[],
  searchQuery: string,
  activeMatchIndex: number
): { decorations: DecorationSet; searchMatches: { from: number; to: number }[] } {
  const decos: Decoration[] = [];
  const { plainText, mapOffset } = mapTextOffsetsToDocPositions(doc);

  // Spellcheck decorations
  for (const issue of spellIssues) {
    const from = mapOffset(issue.textOffset);
    const to = mapOffset(issue.textOffset + issue.textLength);
    if (from < to && to <= doc.content.size) {
      const cls =
        issue.type === 'spacing'
          ? 'spell-error-spacing'
          : issue.type === 'particle'
          ? 'spell-error-particle'
          : 'spell-error-spelling';
      decos.push(
        Decoration.inline(from, to, {
          class: cls,
          'data-spell-id': issue.id,
        })
      );
    }
  }

  // Search highlight decorations
  const searchMatches: { from: number; to: number }[] = [];
  if (searchQuery.trim().length > 0) {
    const q = searchQuery.toLowerCase();
    const lowerText = plainText.toLowerCase();
    let idx = 0;
    let matchCounter = 0;
    while ((idx = lowerText.indexOf(q, idx)) !== -1) {
      const from = mapOffset(idx);
      const to = mapOffset(idx + q.length);
      if (from < to && to <= doc.content.size) {
        searchMatches.push({ from, to });
        decos.push(
          Decoration.inline(from, to, {
            class: matchCounter === activeMatchIndex ? 'search-match-active' : 'search-match',
          })
        );
        matchCounter++;
      }
      idx += q.length;
    }
  }

  return {
    decorations: DecorationSet.create(doc, decos),
    searchMatches,
  };
}

export const SpellAndSearchExtension = Extension.create({
  name: 'spellAndSearchHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin<HighlightState>({
        key: highlightPluginKey,
        state: {
          init(_, state) {
            return {
              spellIssues: [],
              searchQuery: '',
              activeMatchIndex: 0,
              decorations: DecorationSet.empty,
              searchMatchCount: 0,
              searchMatches: [],
            };
          },
          apply(tr, prev, _oldState, newState) {
            const meta = tr.getMeta(highlightPluginKey) as
              | Partial<Pick<HighlightState, 'spellIssues' | 'searchQuery' | 'activeMatchIndex'>>
              | undefined;

            if (!meta && !tr.docChanged) {
              return prev;
            }

            const spellIssues = meta?.spellIssues ?? (tr.docChanged ? [] : prev.spellIssues);
            const searchQuery = meta?.searchQuery ?? prev.searchQuery;
            const activeMatchIndex = meta?.activeMatchIndex ?? prev.activeMatchIndex;

            const { decorations, searchMatches } = buildDecorations(
              newState.doc,
              spellIssues,
              searchQuery,
              activeMatchIndex
            );

            return {
              spellIssues,
              searchQuery,
              activeMatchIndex,
              decorations,
              searchMatchCount: searchMatches.length,
              searchMatches,
            };
          },
        },
        props: {
          decorations(state) {
            return highlightPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

/** Paragraph first-line indentation support */
export const ParagraphIndentExtension = Extension.create({
  name: 'paragraphIndent',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => Number(el.getAttribute('data-indent') || 0),
            renderHTML: (attrs) => {
              if (!attrs.indent) return {};
              return {
                'data-indent': String(attrs.indent),
                style: `padding-left: ${attrs.indent * 1.5}em;`,
              };
            },
          },
        },
      },
    ];
  },
});
