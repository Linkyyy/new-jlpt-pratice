// Embedded browsers often include Chrome or Safari tokens as well.
const browsers: [RegExp, string][] = [
  [/wxwork/i, "企业微信"],
  [/MicroMessenger/i, "微信"],
  [/M?QQBrowser/i, "QQ 浏览器"],
  [/\bQQ\//i, "QQ"],
  [/UCBrowser/i, "UC 浏览器"],
  [/HuaweiBrowser/i, "华为浏览器"],
  [/SamsungBrowser/i, "Samsung Internet"],
  [/\bEdg(?:e|A|iOS)?\//i, "Edge"],
  [/\b(?:OPR|Opera)\//i, "Opera"],
  [/\b(?:Firefox|FxiOS)\//i, "Firefox"],
  [/\bwv\b/i, "Android WebView"],
  [/\b(?:Chrome|HeadlessChrome|CriOS|Chromium)\//i, "Chrome"],
  [/\bSafari\//i, "Safari"],
];

function platform(ua: string, touchMac: boolean): [string, string] {
  if (/iPad/i.test(ua) || (touchMac && /Macintosh/i.test(ua))) return ["平板", "iPadOS"];
  if (/iPhone|iPod/i.test(ua)) return ["手机", "iOS"];
  if (/HarmonyOS|Android/i.test(ua)) {
    const system = /HarmonyOS/i.test(ua) ? "HarmonyOS" : "Android";
    const mobile = /\bMobile\b/i.test(ua) && !/Tablet/i.test(ua);
    return [mobile ? "手机" : "平板", system];
  }
  if (/Windows/i.test(ua)) return ["电脑", "Windows"];
  if (/Macintosh/i.test(ua)) return ["电脑", "macOS"];
  if (/CrOS/i.test(ua)) return ["电脑", "ChromeOS"];
  if (/Linux/i.test(ua)) return ["电脑", "Linux"];
  return ["其他", "其他"];
}

export function classifyLoginDevice(userAgent: string, touchMac: boolean) {
  const [deviceType, system] = platform(userAgent, touchMac);
  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "其他";
  return { deviceType, system, browser };
}
