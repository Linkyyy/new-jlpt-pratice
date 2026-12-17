export interface TextNode { type: "text"; value: string }
export interface ElementNode { type: "element"; tag: string; children: ContentNode[]; colSpan?: number; rowSpan?: number }
export type ContentNode = TextNode | ElementNode;
export interface TextContext { text: string; start: number }
export function parseContent(html: string): ContentNode[];
export function childrenInRenderOrder(node: ElementNode): readonly ContentNode[];
export function lookupContexts(nodes: readonly ContentNode[]): Map<TextNode, TextContext>;
export function lookupBlocks(text: string, html?: boolean): string[];
