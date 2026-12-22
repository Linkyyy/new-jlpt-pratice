import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/lib/login-device.ts", import.meta.url), "utf8");
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };
const device = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions }).outputText, { exports: device });

const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.0 Safari/605.1.15";
const ios = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)";
const phone = "Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0 Mobile Safari/537.36";
const desktop = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36";

for (const [ua, touchMac, deviceType, system, browser] of [
  [mac, false, "电脑", "macOS", "Safari"],
  [mac, true, "平板", "iPadOS", "Safari"],
  ["Mozilla/5.0 (iPad; CPU OS 15_2 like Mac OS X) Mobile/15E148 Safari/604.1", false, "平板", "iPadOS", "Safari"],
  [ios + " CriOS/120.0 Mobile/15E148 Safari/604.1", false, "手机", "iOS", "Chrome"],
  [ios + " FxiOS/120.0 Mobile/15E148 Safari/604.1", false, "手机", "iOS", "Firefox"],
  [phone, false, "手机", "Android", "Chrome"],
  [phone + " EdgA/140.0", false, "手机", "Android", "Edge"],
  [phone + " MQQBrowser/6.2 MicroMessenger/8.0", false, "手机", "Android", "微信"],
  [phone + " MicroMessenger/8.0 wxwork/4.0", false, "手机", "Android", "企业微信"],
  [phone.replace("; K)", "; K; wv)"), false, "手机", "Android", "Android WebView"],
  [phone.replace("Mobile ", ""), false, "平板", "Android", "Chrome"],
  [desktop.replace("Chrome/", "HeadlessChrome/"), false, "电脑", "Windows", "Chrome"],
  [desktop + " Edg/140.0", true, "电脑", "Windows", "Edge"],
  ["Mozilla/5.0 (X11; Linux x86_64) Firefox/135.0", false, "电脑", "Linux", "Firefox"],
  ["", false, "其他", "其他", "其他"],
  ["<user-data>/secret-version", true, "其他", "其他", "其他"],
]) {
  test(`classifies ${system} ${browser} as ${deviceType} (touchMac=${touchMac}) without retaining UA details`, () => {
    assert.deepEqual({ ...device.classifyLoginDevice(ua, touchMac) }, { deviceType, system, browser });
  });
}
