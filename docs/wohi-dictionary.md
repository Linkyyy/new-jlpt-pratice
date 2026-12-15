# Wohi 日语查词

练习解析中的查词使用 [Wohi 日语词典 API](https://wohi.applicat.cloud/api/ja)。接口使用 UTF-8 JSON，支持浏览器跨域请求，无需 API Key。可查询汉字、假名和罗马字，也支持中文反查。

| 请求 | 参数 |
| --- | --- |
| `GET /api/ja` | 查询参数 `word`，例如 `?word=猫` |
| `POST /api/ja` | JSON 请求体，例如 `{"words":["猫","食べる","neko"]}`。每批最多 25 词 |

响应为 `{ language, results }`。`results` 按请求顺序返回，每条含 `query`、`status`、`source`、`pos` 和最多五条 `entries`。`status: "not_found"` 表示词库未命中，此时 `source` 为 `null`、`pos` 为空字符串、`entries` 为空数组。

词条含 `id`、`word`、`language`、`reading`、`readings`、`romaji`、`pos`、`levels`、`meanings`、`examples` 和 `related`。义项含 `pos`、`zh` 及可选 `ja`。例句含 `ja` 和可选 `zh`、`en`。多个词性用 `/` 分隔。

先查精确词，未命中才查动词原形或相近词。浮窗显示一个词的读音、词性和中文释义。「详情」在新标签页打开 Wohi 的 `/results?q=查询词&lang=ja`。

[完整字段及调用示例](https://github.com/Linkyyy/wohi#日语查询-api)
