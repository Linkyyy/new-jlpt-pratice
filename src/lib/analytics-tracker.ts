import { type Feature, features, type Page } from "./analytics-features";

// Classify known routes only. Never record paths, search terms, text or form values.
export function pageKey(pathname: string, params: URLSearchParams): Page | null {
  if (pathname === "/old" || pathname === "/old/") return "classic";
  const path = pathname.replace(/^\/old\//, "/");
  switch (path) {
    case "/": case "/v1": return "home";
    case "/history": return "history";
    case "/history/reports": return "reports";
    case "/settings": return "settings";
    case "/settings/tools": return "tools";
    case "/settings/help": return "help";
    case "/audio-test": return "audio";
    case "/favorites": return "favorites";
    case "/favorites/practice": return "collection";
    case "/frequency": return "frequency";
    case "/practice": return params.get("mode") === "exam" ? "exam" : "practice";
    default: return /^\/history\/[^/]+$/.test(path) ? "detail" : null;
  }
}

function linkKey(link: HTMLAnchorElement): Feature | null {
  if (link.closest(".jl-notices")) return "home.schedule";
  if (link.protocol === "mailto:") return "tools.contact";
  if (link.origin !== window.location.origin) {
    switch (link.hostname) {
      case "wohi.applicat.cloud": return "tools.wohi";
      case "pasteboard-plus.applicat.cloud": return "tools.pasteboard";
      case "tekaku-website.applicat.cloud": return "tools.tekaku";
      case "pastepin.applicat.cloud": return "tools.pastepin";
      case "github.com": return "tools.github";
      case "zh.wiktionary.org": return "tools.dictionary";
      default: return null;
    }
  }
  const params = new URLSearchParams(link.search);
  switch (pageKey(link.pathname, params)) {
    case "home": return "nav.home";
    case "classic": return link.closest(".jl11") ? "nav.classic" : "nav.home";
    case "history": return "nav.history";
    case "detail": return "history.detail";
    case "reports": return "history.reports";
    case "favorites":
      if (params.get("view") === "mistakes") return "collection.mistakes";
      if (params.get("view") === "due") return "collection.due";
      return "nav.favorites";
    case "collection": return params.get("view") === "due" ? "collection.review" : "collection.start";
    case "settings": return "nav.settings";
    case "help": return "tools.help";
    case "tools": return "tools.tools";
    case "frequency": return "tools.frequency";
    case "practice": case "exam": return params.has("attempt") ? "home.continue" : "paper.start";
    default: return null;
  }
}

const selectors: [string, Feature][] = [
  [".mobile-nav-trigger", "nav.menu"], [".jl-theme, input[name$='-mode'], input[name$='-theme']", "settings.mode"],
  [".jl-appearance-toggle", "settings.appearance"], [".jl-pref-toggle", "settings.preferences"],
  ["input[name$='-locale']", "settings.locale"], ["input[name$='-design']", "settings.design"],
  [".jl-flight", "home.flight"], [".jl-practice .jl-levels button", "home.level"],
  [".jl-drills [data-kind='vocabulary']", "home.vocabulary"], [".jl-drills [data-kind='grammar']", "home.grammar"],
  [".jl-drills [data-kind='listening']", "home.listening"], [".jl-drills [data-kind='reading']", "home.reading"],
  [".jl-mode button, input[name=mode]", "paper.mode"], [".jl-picker .jl-levels button, select[name=level]", "paper.level"],
  [".jl-banks button, select[name=source]", "paper.source"], [".jl-types button, select[name=type]", "paper.type"],
  [".jl-period-grid button, .jl-date-button, select[name=year]", "paper.period"], ["input[name=timing]", "paper.timing"],
  [".jl-trails summary", "paper.trail"], [".jl-go button[type=button]", "paper.restart"],
  [".jl-go button[type=submit], form[action='/old/practice'] button[type=submit]", "paper.start"],
  [".jl-previous", "practice.previous"], [".jl-skip", "practice.skip"], ["input[name=answer]", "practice.option"],
  [".answer-actions button[type=submit]", "practice.submit"], [".answer-actions button", "practice.next"],
  [".panel-trigger, .panel-overview", "practice.sheet"], ["[data-question-overview] button", "practice.jump"],
  [".jl-sheet-jumps button", "practice.status"], [".instruction-toggle", "practice.instruction"],
  [".answer-card-panel .floating-settings > button", "practice.settings"],
  [".listening-heading", "audio.transcript"], [".listening-actions button", "audio.mode"],
  [".listening-transcript button", "audio.play"], [".listening-bar select", "audio.speed"], [".listening-bar input[type=range]", "audio.seek"],
  [".listening-bar [role=alert] button", "audio.retry"], ["input[name=instant-feedback]", "settings.instant"],
  ["input[name=swipe-navigation]", "settings.swipe"], ["input[name=button-navigation]", "settings.buttons"],
  ["input[name=keyboard-shortcuts]", "settings.keyboard"], ["input[name=dictionary-lookup]", "settings.lookup"],
  ["select[name=dictionary-lookup-level]", "settings.lookupLevel"], ["input[name=passage-pen]", "settings.pen"],
  [".jl-appearance input[type=range]", "settings.color"], ["input[type=range]", "settings.font"],
  [".jl-result-save", "result.save"], [".jl-result-filters button", "result.filter"],
  [".jl-category-filter button", "collection.category"], [".favorite-preview", "collection.detail"],
  [".collection-filter-trigger, .collection-filter-fields select", "collection.filter"],
  [".collection-toolbar-actions .floating-settings > button", "collection.start"],
  ["[data-open-panel=organize]", "collection.organize"], ["[data-open-panel=folders]", "collection.folders"],
  ["input[name=favorite-view]", "collection.mode"], [".collection-icon-action[aria-haspopup]", "collection.settings"],
  [".jl-history-toolbar select, .jl-clear-filter", "history.filter"], ["button[data-period=week]", "history.week"],
  ["button[data-period=month]", "history.month"], [".jl-preferences input[role=switch]", "settings.home"],
];

export function featureKey(event: Event, page: Page): Feature | null {
  if (!(event.target instanceof Element) || !event.isTrusted) return null;
  // Use change on selects/sliders; count the input click generated by a label only once.
  const selector = event.type === "change" ? "select,input[type=range]" :
    "button,summary,a[href],input[type=checkbox],input[type=radio]";
  const el = event.target.closest<HTMLElement>(selector);
  if (!el || el.matches(":disabled,[aria-disabled=true]") || el.closest("[data-no-analytics]")) return null;
  const key = el.dataset.feature;
  if (key && Object.hasOwn(features, key)) return key as Feature;
  if (el instanceof HTMLAnchorElement) return linkKey(el);
  for (const [pattern, feature] of selectors) if (el.matches(pattern)) return feature;
  if (page === "audio") return "audio.test";
  if (page === "classic" && el.matches("summary")) return "tools.help";
  if (page === "frequency" && el.matches(".floating-settings > button, input[role=switch]")) return "frequency.settings";
  if (page === "frequency" && el.matches("select")) return "frequency.filter";
  if (page === "classic" && el.matches(".floating-settings > button")) return "nav.settings";
  return null;
}
