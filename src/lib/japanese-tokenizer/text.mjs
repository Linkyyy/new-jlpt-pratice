// Shared with RichContent so build-time offsets refer to the same decoded text as the browser.
const allowedTags = new Set(["p", "div", "span", "u", "b", "strong", "em", "br", "ul", "ol", "li", "table", "thead", "tbody", "tr", "td", "th", "h3", "h4", "h5", "ruby", "rt", "sup", "sub"]);
const blockTags = new Set(["p", "div", "ul", "ol", "table", "h3", "h4", "h5"]);

function decodeEntities(value) {
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ensp: "\u2002", emsp: "\u2003" };
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity.startsWith("#")) {
      const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
    }
    return entities[entity.toLowerCase()] ?? match;
  });
}

export function parseContent(html) {
  const root = { type: "element", tag: "root", children: [] };
  const stack = [root];
  // 不注入原始 HTML；仅生成白名单 React 元素，丢弃事件、样式、链接等外部属性。
  const safeInput = html.replace(/<!--[^]*?-->/g, "").replace(/<(script|style|iframe|object)\b[^>]*>[^]*?<\/\1\s*>/gi, "").replace(/<\/[a-z][a-z0-9]*\s*$/i, "");
  for (const token of safeInput.match(/<\/?[a-z][^>]*>|[^<]+|</gi) ?? []) {
    const tagMatch = token.match(/^<(\/?)([a-z0-9]+)/i);
    if (!tagMatch) { stack[stack.length - 1].children.push({ type: "text", value: decodeEntities(token) }); continue; }
    const tag = tagMatch[2].toLowerCase();
    if (!allowedTags.has(tag)) {
      if (/^<https?:\/\//i.test(token)) stack[stack.length - 1].children.push({ type: "text", value: token });
      continue;
    }
    if (tagMatch[1]) {
      let index = -1;
      for (let position = stack.length - 1; position > 0; position--) { if (stack[position].tag === tag) { index = position; break; } }
      if (index > 0) stack.splice(index);
      continue;
    }
    if (blockTags.has(tag)) {
      const paragraph = stack.findIndex((node) => node.tag === "p");
      if (paragraph > 0) stack.splice(paragraph);
    }
    const element = { type: "element", tag, children: [] };
    for (const [attribute, key] of [["colspan", "colSpan"], ["rowspan", "rowSpan"]]) {
      const match = token.match(new RegExp(`\\b${attribute}\\s*=\\s*["']?(\\d+)`, "i"));
      if (match) element[key] = Math.min(20, Math.max(1, Number(match[1])));
    }
    stack[stack.length - 1].children.push(element);
    if (tag !== "br" && !/\/\s*>$/.test(token)) stack.push(element);
  }
  return root.children;
}

export function childrenInRenderOrder(node) {
  const rows = node.tag === "table" ? node.children.filter((child) => child.type === "element" && child.tag === "tr") : [];
  return rows.length ? [...node.children.filter((child) => !rows.includes(child)), { type: "element", tag: "tbody", children: rows }] : node.children;
}

// A verb can start under an underline or inside a ruby and end in the
// following node. Keep inline text together, but never join paragraphs or cells.
function blocks(nodes) {
  const result = [];
  let parts = [];
  function flush() {
    if (parts.length) result.push(parts);
    parts = [];
  }
  function visit(node) {
    if (node.type === "text") {
      if (node.value) parts.push(node);
      return;
    }
    if (node.tag === "rt") return;
    const separate = blockTags.has(node.tag) || ["br", "tr", "td", "th", "li"].includes(node.tag);
    if (separate) flush();
    childrenInRenderOrder(node).forEach(visit);
    if (separate) flush();
  }
  nodes.forEach(visit);
  flush();
  return result;
}

const blockText = parts => parts.map(node => node.value).join("");

export function lookupContexts(nodes) {
  const contexts = new Map();
  for (const parts of blocks(nodes)) {
    const text = blockText(parts);
    let start = 0;
    for (const node of parts) {
      contexts.set(node, { text, start });
      start += node.value.length;
    }
  }
  return contexts;
}

export function lookupBlocks(text, html = false) {
  return html ? blocks(parseContent(text)).map(blockText) : [text];
}
