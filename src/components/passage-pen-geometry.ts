// Ink follows the character or image under the start of a stroke when the page reflows.
export type InkAnchor = { kind: "text"; node: number; offset: number; part?: string }
  | { kind: "image"; index: number; reference?: string }
  | { kind: "surface" };
export type InkStroke = { anchor: InkAnchor; points: string };
export type InkScope = "passage" | "question";

interface InkTextPart { text: Text; node: number; offset: number; part?: string }

export function inkTextNodes(content: HTMLElement, scope: InkScope): InkTextPart[] {
  const regions = scope === "passage"
    ? [content.querySelector<HTMLElement>(".question-passage")]
    : content.querySelectorAll<HTMLElement>("[data-ink-part]");
  const nodes: InkTextPart[] = [];
  for (const region of regions) {
    if (!region) continue;
    const walker = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
    let nextNode = 0;
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      if (text.parentElement?.closest("[data-passage-insert]")) continue;
      const original = text.parentElement?.closest<HTMLElement>("[data-passage-node]");
      // Translations split an existing text node without changing stored ink anchors.
      const node = original ? Number(original.dataset.passageNode) : nextNode;
      nodes.push({ text, node, offset: Number(original?.dataset.passageOffset ?? 0), part: region.dataset.inkPart });
      nextNode = node + 1;
    }
  }
  return nodes;
}

export function findInkAnchor(content: HTMLElement, nodes: InkTextPart[], target: EventTarget, x: number, y: number, scope: InkScope): InkAnchor {
  if (target instanceof HTMLImageElement) {
    const images = Array.from(content.querySelectorAll("img"));
    return { kind: "image", index: images.indexOf(target), reference: scope === "question" ? target.dataset.inkImage : undefined };
  }
  const caret = document.caretPositionFromPoint?.(x, y);
  const range = caret ? null : document.caretRangeFromPoint?.(x, y);
  const node = caret?.offsetNode ?? range?.startContainer;
  const part = nodes.find(candidate => candidate.text === node);
  if (!part) return { kind: "surface" };
  return { kind: "text", node: part.node, offset: part.offset + Math.min(caret?.offset ?? range?.startOffset ?? 0, part.text.length - 1), part: part.part };
}

export function inkFrame(content: HTMLElement, nodes: InkTextPart[], anchor: InkAnchor) {
  const bounds = content.getBoundingClientRect();
  if (anchor.kind === "text") {
    const part = nodes.find(candidate => candidate.part === anchor.part && candidate.node === anchor.node && candidate.offset <= anchor.offset && anchor.offset < candidate.offset + candidate.text.length);
    if (part) {
      const offset = anchor.offset - part.offset;
      const range = document.createRange();
      range.setStart(part.text, offset);
      range.setEnd(part.text, offset + 1);
      const glyph = range.getBoundingClientRect();
      if (glyph.height > 0) return { x: glyph.left - bounds.left, y: glyph.top - bounds.top, width: glyph.height, height: glyph.height };
    }
    if (anchor.part !== undefined) return null;
  }
  if (anchor.kind === "image") {
    const images = content.querySelectorAll("img");
    const image = anchor.reference === undefined ? images[anchor.index] : Array.from(images).find(image => image.dataset.inkImage === anchor.reference);
    if (image?.naturalWidth && image.naturalHeight) {
      const rect = image.getBoundingClientRect();
      // Question images use object-fit: contain and can have space on either side.
      const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      if (scale > 0) return { x: rect.left - bounds.left + (rect.width - width) / 2, y: rect.top - bounds.top + (rect.height - height) / 2, width, height };
    }
    if (anchor.reference !== undefined) return null;
  }
  return { x: 0, y: 0, width: bounds.width || 1, height: bounds.height || 1 };
}
