import { createElement, Fragment, type ReactNode } from "react";
import { JapaneseWordText } from "./japanese-dictionary";
import { childrenInRenderOrder, lookupContexts, parseContent, type ContentNode, type TextNode, type TextContext } from "@/lib/japanese-tokenizer/text.mjs";

interface TextInsert { original: string; content: ReactNode }
interface NodeInsert { at: number; content: ReactNode }
type InsertPlan = Map<TextNode, { sourceIndex: number; inserts: NodeInsert[] }>;
function collectText(nodes: readonly ContentNode[]): TextNode[] {
  return nodes.flatMap(node => node.type === "element" ? collectText(childrenInRenderOrder(node)) : node.value ? [node] : []);
}

export function richContentText(html: string): string {
  return collectText(parseContent(html)).map(node => node.value).join("");
}

function planInserts(textNodes: readonly TextNode[], inserts: readonly TextInsert[]): InsertPlan | undefined {
  const compact = (text: string) => text.replace(/\s/gu, "");
  const parts = inserts.map(part => compact(part.original));
  if (parts.some(part => !part) || compact(textNodes.map(node => node.value).join("")) !== parts.join("")) return undefined;

  const result: InsertPlan = new Map();
  let next = 0, end = parts[0].length, offset = 0;
  textNodes.forEach((node, sourceIndex) => {
    const additions: NodeInsert[] = [];
    for (const char of node.value.matchAll(/\S/gu)) {
      offset += char[0].length;
      if (offset !== end) continue;
      additions.push({ at: char.index + char[0].length, content: inserts[next].content });
      next++;
      end += parts[next]?.length ?? 0;
    }
    if (additions.length) result.set(node, { sourceIndex, inserts: additions });
  });
  return result;
}

function renderNodes(nodes: readonly ContentNode[], plan?: InsertPlan, lookupNodes?: ReadonlyMap<TextNode, TextContext & { index: number }>): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === "text") {
      const entry = plan?.get(node);
      const context = lookupNodes?.get(node);
      const sourceNode = context?.index;
      if (!entry) return sourceNode === undefined ? node.value : <JapaneseWordText key={index} text={node.value} context={context} sourceNode={sourceNode} />;
      let start = 0;
      const fragment = (from: number, to: number) => <span data-passage-node={entry.sourceIndex} data-passage-offset={from}>
        {sourceNode === undefined ? node.value.slice(from, to) : <JapaneseWordText text={node.value.slice(from, to)} context={context} sourceNode={sourceNode} sourceOffset={from} />}
      </span>;
      const parts = entry.inserts.map(({ at, content }) => {
        const piece = <Fragment key={at}>{fragment(start, at)}{content}</Fragment>;
        start = at;
        return piece;
      });
      return <Fragment key={index}>{parts}{start < node.value.length && fragment(start, node.value.length)}</Fragment>;
    }
    const content = createElement(node.tag, { key: index, ...(node.colSpan ? { colSpan: node.colSpan } : {}), ...(node.rowSpan ? { rowSpan: node.rowSpan } : {}) }, ...renderNodes(childrenInRenderOrder(node), plan, node.tag === "rt" ? undefined : lookupNodes));
    return node.tag === "table" ? <div key={index} className="my-3 max-w-full overflow-x-auto">{content}</div> : content;
  });
}

export default function RichContent({ text, html = false, className = "", lang, insertAfter, inkPart, lookup }: { text: string; html?: boolean; className?: string; lang?: string; insertAfter?: readonly TextInsert[]; inkPart?: string; lookup?: boolean | "selection" }) {
  const nodes = html ? parseContent(text) : [{ type: "text", value: text } satisfies TextNode];
  const textNodes = lookup === true || insertAfter?.length ? collectText(nodes) : [];
  const plan = insertAfter?.length ? planInserts(textNodes, insertAfter) : undefined;
  // Word spans keep the same source coordinates as inline translations and saved ink.
  const contexts = lookup === true ? lookupContexts(nodes) : undefined;
  const lookupNodes = contexts && new Map<TextNode, TextContext & { index: number }>();
  if (contexts && lookupNodes) textNodes.forEach((node, index) => {
    const context = contexts.get(node);
    if (context) lookupNodes.set(node, { ...context, index });
  });
  return <div lang={lang} data-ink-part={inkPart} data-ja-lookup={lookup ? "" : undefined} className={`min-w-0 max-w-full break-words [&_p]:my-2 [&_u]:underline [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:p-2 [&_ul]:list-inside [&_ul]:list-disc ${className}`}>{renderNodes(nodes, plan, lookupNodes)}</div>;
}
