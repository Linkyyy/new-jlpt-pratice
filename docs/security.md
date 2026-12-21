# 网站安全防护与上线设置

## 已随代码启用

- 新版和经典版的题库词频统计均免费开放。查询、词条详情和导出无需登录或输入暗号。统计接口仍检查请求来源，查询和导出响应均禁止缓存。云账号和管理后台保留各自的身份验证。
- API 总突发限制每 IP 每实例 40 次／10 秒、240 次／分钟；页面请求 60 次／10 秒、180 次／分钟。Next 静态文件、图片优化和 robots 不进入这一层。原有每个接口的更细限制保留。
- 每 IP 每实例的统计查询上限为 1,200 次／小时，导出上限为 20 次／小时。每个实例同时最多处理 1 个导出任务。启用暗号时，验证请求另限 100 次／小时。
- 超额返回 429 和 `Retry-After`，不缓存错误；不为这些新增计数访问 D1。请求 URL 最长 8,192 字符，已声明的 API 请求体最多 1 MiB；具体接口仍校验实际流式请求体的更小上限。
- 拒绝明显跨站 API 调用、不支持的方法，以及 `.env`、`.git`、WordPress 等常见探测路径；正常收藏、复习、备份、音频 Range 请求不改变。
- 安全响应头限制 iframe 嵌入、MIME 嗅探、插件和 base 标签劫持，关闭用不到的相机、麦克风、定位权限，移除框架标识。CSP 是兼容现有功能的基础策略，不声称已经覆盖所有 XSS。
- `robots.txt` 与 `X-Robots-Tag` 提示合规爬虫不收录经典版、词频统计页和 API 响应。恶意客户端可以忽略 robots、伪造浏览器头，仍需限流与平台 Bot 防护。

这些代码限制只属于当前运行实例；冷启动、多区域、多个实例不共用计数。恶意请求仍可能产生 Vercel 的调用和流量费用，**不能作为全站 DDoS 防护或费用硬上限**。IP 限制可能被同一网络的多人共用；必要时根据 Firewall 观察记录调整代码阈值。

## 1. Vercel：现在就能配置，无需自己的域名

统计默认公开，无需配置访问密钥。遭遇集中恶意导出时，可在项目 **Settings → Environment Variables** 设置 `FREQUENCY_EXPORT_ENABLED=false` 并重新部署。关闭导出后仍可查询和刷题。

### 可选的词频暗号

`src/lib/access-config.server.ts` 中的 `PASSPHRASE_REQUIRED` 默认为 `false`。如需启用，改为 `true` 并重新部署。此时两个版本的统计页面和统计 API 共用暗号校验，未验证的统计 API 请求返回 401。

启用前建议在本地执行 `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`，将结果填入 Production 的服务端环境变量 `ACCESS_TOKEN_SECRET`。Preview 可单独配置。同一环境的所有实例须使用相同密钥，长度至少 32 个字符。请勿加 `NEXT_PUBLIC_` 前缀、提交到 GitHub 或发送到聊天。未配置密钥时，兼容旧浏览器的访问凭据可由公开代码推导。共享暗号只适合简单的访问提示，私有数据仍需独立授权。

更换暗号时，运行 `node scripts/rotate-activation-code.mjs`，妥善保存终端返回的新码，提交摘要文件并重新部署。更换暗号或轮换密钥后，已验证的浏览器需要重新验证。安装依赖时不要运行此命令。

### Firewall 设置

在项目 **Firewall** 中检查以下选项（入口名称以实际控制台为准）。

1. 确认平台 DDoS 防护正常，查看 Security／Firewall 的请求与拦截记录。
2. 若当前套餐提供 Bot 管理或托管挑战，先观察再开启。优先关注 `/frequency` 和 `/old/frequency` 的异常流量。不要对 JSON API 直接返回 HTML 挑战页，否则查询、备份和导出会失败；API 用限速或 Block。
3. 若提供 Rate Limiting，为 `/api/frequency/export` 设置每 IP 6 次／分钟，启用暗号时为 `/api/activation` 设置 20 次／分钟，为其他 `/api/*` 设置 240 次／分钟作为起点。根据多人共用 IP 时的误拦情况调整阈值。实际可用功能和计费以你的套餐为准。
4. 对明显恶意来源建立临时 IP 拦截，并设置到期时间。不要直接封禁所有爬虫 User-Agent 或所有海外地区。
5. 开启 Usage／Spend 相关通知及当前套餐支持的消费控制，特别关注 Edge Requests、Function 调用／CPU、Data Transfer。告警本身不是硬停机开关。

以上控制台设置无法由本仓库提交自动代你开启，也没有在代码中假装已经开启。

## 2. Cloudflare R2：目前 `r2.dev` 需要单独处理

MP3／JPG 直连公开 R2，不经过网站 Proxy；代码不能限制这些 URL 的访问。你不能把 Cloudflare DNS／WAF 规则直接加在不属于你的 `vercel.app`、`r2.dev` 域名上。

可选路线：

1. 使用自己的域名接入 Cloudflare，并为 Bucket 绑定例如 `media.example.com` 的自定义域名。
2. 将 Vercel 的 `NEXT_PUBLIC_AUDIO_BASE_URL` 改为新资源根地址，重新部署，确认旧目录结构、图片、MP3 播放、拖动进度与 Range 请求均正常。
3. 在资源域名可用的 WAF／Rate Limiting 设置中配置防刷，并启用适当缓存。按实际一个人切题时的请求数观察阈值；不要对音频、图片返回交互挑战页，不要阻止 GET、HEAD、Range。
4. 验证后关闭 Bucket 的公开 `r2.dev` 入口，否则攻击者仍能绕过自定义域名防护。资源缓存可以减少 R2 读取，但不能保证客户端下行或平台总费用的硬上限。
5. 若必须在没有自定义域名时禁止公开桶直读，需要改用私有 R2 + Worker 读取绑定 + 短时签名 + 共享限流。这是另一套资源授权部署，当前仍保留你要求的 R2 直接播放方式，未擅自改变存储架构。

不要把 CORS、Referer 检查、隐藏播放地址或禁用右键当成访问授权。

## 验证

运行 `node --test scripts/test-security.mjs scripts/test-request-limits.mjs scripts/test-activation.mjs scripts/test-visit-access.mjs`，再运行 `npm run build`。

本地安全测试使用隔离的模拟请求与时钟；不要对线上网站做压力测试。外部平台规则需在控制台部署后检查拦截日志，再用少量正常操作验证。
