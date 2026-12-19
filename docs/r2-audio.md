# 听力音频与 Cloudflare R2

网站继续使用 `PracticeQuestion.media.audio`。现有来源 JSON 的 `row.audio` 优先，缺失时继承父题 `audio`，多道子题可以引用同一录音。2024—2026 年新增的 8 套听力已按用户指定的既有命名规则补齐路径：`audio/{年月}{小写等级}/{编号}.mp3`。编号按原题顺序中的不同父题从 1 开始；同一父题的小题共用录音，N1／N2 最后两题共用 `29.mp3`，N3 每卷为 `1.mp3` 至 `28.mp3`。已有明确音频字段始终优先。

用 `node scripts/import-listening-practice.mjs` 重建 8 套听力后，可运行 `node scripts/apply-listening-answers.mjs` 应用复核记录。2026-11-05 补入了 231 道非官方参考答案，2026-12-17 又补入 5 道。现有 236 道小题均有答案和中文解析，详见[复核记录与依据](listening-answer-review.md)。

再次导入时保留来源未变的已核对答案，优先采用后来提供的明确答案。若新导入的听力题缺少答案，可用 `correctOptionId: null` 保持题目可练习，暂不计入错题、正确率或完整估分。补充答案后，旧记录可以查看新增的答案，历史成绩保持不变。

对象键示例：`audio/202412n1/1.mp3`、`audio/202407n2/1.mp3`。相对路径经 `src/lib/audio-url.mjs` 的 `getAudioUrl()` 与公开域名拼接；已有 HTTPS 完整音频地址继续直连，旧 `/imported-media/audio/...` 引用在配置域名后也会映射至 R2。更换存储商时只需修改公开域名并重新构建。

## 当前听力入口

网站默认公开音频域名已设置为 `https://pub-8ac2a059bee9443c839a7e7f2f350e93.r2.dev`。首页按正常流程选择“用户提供题库 → 等级 → 场次 → 听力”，即可练习或考试。所有保留音频引用且题目、图片完整的听力题已开放；无需预先确认远端文件存在。题干、选项、答案、解析和原音频编号保持对应关系。

音频只在当前题点击播放时加载，文件未找到或网络异常时出现提示和重试。上传或覆盖原路径录音（如 `audio/202412n2/1.mp3`）后，已开放题目无需改代码或重新导入。覆盖后若仍听到旧音频，请清理浏览器缓存或重新打开无痕窗口。听力配图中的合法 `pic/…` 路径直接指向 R2，不再要求构建时存在本地图片；远端缺图时由页面提示，之后上传同名图片即可显示。缺少标准答案不再阻止这批听力开放，但不会伪造答案进行判分。

`/audio-test` 仍保留独立的播放器试听，不产生答题或成绩。

网站地址按现有域名拼写为 `new-jlpt-pratice.vercel.app`（`pratice`）。测试页：https://new-jlpt-pratice.vercel.app/audio-test 。该页面需等待包含测试入口的 Vercel 部署完成后使用。

播放无需另外配置 Vercel 环境变量即可使用默认域名。若已有 `NEXT_PUBLIC_AUDIO_BASE_URL`，该变量优先于默认域名；需要指向本次 Bucket，或删除旧值后重新部署。正式切换自定义域名时仍建议通过这个变量覆盖。公开域名不是上传凭据。

### 逐句精听

练习提交听力答案后，屏幕下方会显示对错和正确选项，共用题按练习题号逐题列出。提示可手动关闭，5 秒后自动消失。考试时不显示答案。

在练习提交后或考试复习时，可在选项与参考答案之间查看「逐句精听」。点击说话者或正文可跳到对应句子，连续播放时当前句会高亮，单句播放时会在句末暂停。电脑版共用题展开抽屉后，播放器随题目显示。切换同一段录音的小题会保留进度。

电脑可划选日文查词，手机可点按带下划线的词。点右侧「译」查看对应译文，英文界面使用英文，其他界面使用中文。查词和翻译不会改变播放进度。N1 至 N3 的原始字幕包中有 87 套自动识别初稿和 5 套修订稿。日文已对照题库听力原文校正，部分译文仍由机器生成。可展开题库解析中的原文和译文进行对照。

报题、提问和旁白朗读的选项显示 Q。即時応答的开场白和候选回应按角色标注，此题型在 N1、N2、N4、N5 是問題4，在 N3 是問題5。对话中同一性别的多位角色按首次发言顺序编号。独白显示角色或「讲者」。

选项序号和正文首句共用一行及一个翻译按钮。点击序号从报号开始播放，单句模式在正文首句结束时暂停。回应包含多句话时，后面的句子仍可单独播放。缺少独立报号时，按作答顺序补号并使用该项已有的起点。手机查词使用同一份整理后的日文正文。

#### 当前覆盖

106 套非空听力卷中，3,170 段录音支持逐句精听，覆盖 3,233 道题。N1 至 N3 的 92 套试卷使用三语字幕，含 63 组共用录音。N4 和 N5 的 14 套试卷提供日中双语字幕，覆盖 366 道题、2,745 个句段，英语界面也可查看中文译文。

[听力资源问题清单](listening-resource-issues.md)记录了 4 道仅支持整题播放的题目、19 段已标注时间戳缺口的录音，以及已修正的选项、重复字幕和题号映射。

#### 重新导入

N4 和 N5 从[整卷导出文件](../src/data/README.md#新版整卷导出格式)读取时间戳和译文。以下命令用于 N1 至 N3 的三语字幕包，保留现有 N4、N5 的字幕索引。

```bash
python3 -B scripts/import-listening-subtitles.py /path/to/JLPT_三语字幕.zip --paper /path/to/201207n2.json --paper /path/to/201512n3.json
node --test scripts/test-listening-practice.mjs scripts/test-listening-feedback.mjs
npm run build
```

导入时，`scripts/reconcile_listening.py` 将每段录音与解析的「听力原文」对齐。先按报号匹配口述选项，再对齐正文中的字符和句界。只有整行对应同一译文段落时才替换中文。对照不确定或缺少时间戳的部分保留已有字幕，不推算新的时间点。

`scripts/listening-transcript-repairs.json` 保存另行核对的同音误识、断词、共用提问及翻译修正。外层键为试卷和录音编号，内层键为校正时间轴后的起始毫秒数。`null` 表示已并入相邻句子的碎片或多余的识别噪音。时间点对不上时导入会报错。

每个 `--paper` 参数可用一份同名修订 JSON 替代压缩包中的整卷文件。仅使用旧压缩包重新导入时可省略这两个参数，脚本会保留仓库中已按原题号核对的修订音轨字幕。修订音轨不再显示整卷的自动字幕提示，同卷其他录音的提示保持不变。

字幕按试卷保存在 `src/data/listening-subtitles/`，查看解析时才加载对应试卷。构建过程会把日文字幕加入手机分词索引。音频仍由 R2 提供。题库音频路径、试卷和原题号共同决定 `src/data/listening-subtitle-index.json` 中的映射。每句的起止毫秒数从所在 MP3 的开头计算。共用录音的提问标记跟随原题号，在随机练习和收藏练习中保留对应关系。

`scripts/listening-subtitle-corrections.json` 保存共用题标记、独白角色和对照题库原文修复的异常转写。共用题数组依次为第一问起点、第二问起点及可选的结束播报起点，单位均为毫秒。缺少第一问时间时使用 `null`。校正以原始时间戳定位，修订源文件时需一起核对。2026 年 7 月 N1 沿用仓库中校正过说话者的版本。

`timedReplacements` 处理漏识别或整段错位的字幕。`from` 和 `through` 为原字幕首行开始和末行结束的毫秒数。`cues` 中每行依次给出校正后的开始毫秒、结束毫秒、说话者、类型、日文、中文、英文。导入时会检查原区间是否匹配、字幕有无重叠及是否超过音频时长。

如从旧题库重建，请保留 2010 年 7 月 N2 原题 100、101 分别使用 `26.mp3`、`25.mp3` 的修正，以及 2021 年 12 月 N2 原题 100、101 共用 `29.mp3` 的修正。

## 1. 在 Cloudflare 中操作

1. 启用 R2，创建一个 Bucket，例如 `jlpt-audio`；约 500 MB 无需特殊分片或应用服务器存储。
2. 在 Bucket 的 Settings → Public access 中添加 Custom Domain，例如 `audio.example.com`（域名需在该 Cloudflare 账户管理）。等待域名生效。调试时可启用 Public Development URL `https://pub-….r2.dev`，正式上线建议使用自定义域名。
3. 在 R2 的 API Tokens 页面创建 R2 API Token，选择 **Object Read & Write**，仅授权这个 Bucket。保存返回的 Access Key ID 和 Secret Access Key；另外记录 Account ID 和 Bucket 名称。上传使用 S3 凭据，不使用全局 Cloudflare API Key，也不把 Cloudflare Bearer Token 当作 Secret Access Key。
4. 如设置 CORS，可在 Bucket 配置如下规则，将域名替换为实际网站域名。本播放器使用普通 `<audio>` 直连，不设置 `crossOrigin`；CORS 规则也便于后续跨域检查。CORS 不等于私有访问控制，公开对象仍可由公开 URL 读取。

```json
[
  {
    "AllowedOrigins": ["https://new-jlpt-pratice.vercel.app", "https://你的正式域名"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range"],
    "ExposeHeaders": ["Accept-Ranges", "Content-Length", "Content-Range"],
    "MaxAgeSeconds": 3600
  }
]
```

预览部署若需 CORS，请加入对应预览域名。不要使用需要登录验证、Cloudflare Access 挑战或下载跳转的音频地址。

## 2. 批量上传 MP3

本地资源目录必须包含 `audio/`，脚本保留其下原始目录和文件名：

```text
/你的资源目录/
  audio/
    202412n1/1.mp3
    202412n1/2.mp3
    202407n2/1.mp3
```

在仓库根目录使用 Node.js 20.12+（建议 Node.js 22 LTS）：

```bash
npm ci
# 不连接 R2、不上传、不生成已上传清单
npm run upload:audio -- --directory "/你的资源目录" --dry-run
```

在本地创建 `.env.r2.local`，该文件已被 Git 和 Vercel 忽略：

```dotenv
R2_ACCOUNT_ID=你的32位AccountID
R2_ACCESS_KEY_ID=你的AccessKeyID
R2_SECRET_ACCESS_KEY=你的SecretAccessKey
R2_BUCKET_NAME=jlpt-audio
```

执行实际上传：

```bash
node --env-file=.env.r2.local scripts/upload-r2-audio.mjs \
  --directory "/你的资源目录" --manifest "/你的资源目录/r2-audio-manifest.json"
```

脚本只上传非空 MP3，不跟随符号链接；最多同时上传 4 个文件，使用流式传输，失败时重开流重试。设置 `Content-Type: audio/mpeg` 和一天的公开缓存。**同名对象会被覆盖**；替换音频后若使用自定义域名缓存，请清理对应 Cloudflare 缓存或等待过期。

所有上传成功后才生成 `{ "version": 1, "keys": ["audio/…/1.mp3"] }` 清单。清单不含密钥；请勿手工加入尚未上传的键。失败后可以重跑上传，同一对象键保持不变。

## 3. 启用题库中的听力题

现有听力题已按原引用开放。上传同路径音频后可直接播放；新增题目或修复缺失图片时，使用原始全量 JSON 目录重新导入：

上传完成后，用原始 JSON 全量资源目录重新导入，并保留已有图片资源：

```bash
npm run import:bank -- --source "/原始题库JSON目录" \
  --media "/原有图片资源根目录"
npm run check:bank
```

`--source` 应包含原有全量 JSON；导入器重建索引，不要只传一个听力文件而丢失其他题型。`--media` 仍处理图片，**不再复制音频至 public/**。默认只校验音频引用格式，远端文件缺失由播放器处理。若只想开放某个已上传集合，可额外传入 `--audio-manifest "/你的资源目录/r2-audio-manifest.json"` 限制相对路径；当前网站不需要这个限制。完整 HTTPS 音频字段继续兼容。

重新导入后提交 `src/data/imported-bank/` 的题目及索引变更。首页选择“听力”即可练习或考试；“整套文字练习”继续只包含文字题型。播放器亦用于已有的收藏练习和复习页面，无需修改它们的数据。

## 4. 配置 Vercel 并部署

1. 在 Vercel → Project → Settings → Environment Variables 添加 **`NEXT_PUBLIC_AUDIO_BASE_URL=https://audio.example.com`**，分别勾选需要的 Production / Preview / Development 环境。只填域名或公共前缀，不附加 `/audio`，除非 Bucket 键本身还位于另一层前缀下。
2. 上传密钥仅在执行上传的本机/受信任 CI 使用，**不需要配置到 Vercel，更不能使用 `NEXT_PUBLIC_` 前缀**。
3. 本地验证可在 `.env.local` 中设置同一公开变量，然后运行 `npm run lint`、`npm run test:audio`、`npm run check:bank`、`npm run build`、`npm start`。
4. 推送代码和已更新的题库到 GitHub 生产分支，触发 Vercel 部署，或在 Vercel 手动 Redeploy。公开变量在构建时内联，改域名后必须重新部署。

MP3 不经过应用 API 或 Vercel 后端中转，不使用签名 URL，也不读取 R2 私钥。`.gitignore`、`.vercelignore` 排除音频；`prebuild` 会拒绝 `public/` 中的音频，避免误部署。既有本地音频引用仅供迁移前本地兼容，部署时应配置 R2 域名。

## 5. 上线验证与排查

先验证一个实际对象（将示例域名替换为自己的）：

```bash
curl -I https://audio.example.com/audio/202412n1/1.mp3
curl -sS -D - -o /dev/null -H 'Range: bytes=0-1023' \
  https://audio.example.com/audio/202412n1/1.mp3
```

应为 `200`/`206`、`Content-Type: audio/mpeg`，范围请求应支持 `206` 和 `Content-Range`，便于拖动进度。若返回 `403`/`404`/HTML，检查公开访问、对象键大小写和域名状态。

在电脑和手机打开同一听力卷：

- 打开页面及切题时，网络面板不应请求整份听力卷的 MP3；点击播放才加载当前音频，浏览器可能为当前录音缓冲或请求字节范围。
- 验证单行播放器的播放/暂停图标、拖动进度、时长及 `0.75x / 1x / 1.25x / 1.5x`，切到不同录音的题目时上一录音应停止，切换共用同一录音的小题时保持进度。音量通过设备控制。
- 断网或临时使用错误对象地址，应出现中文错误和“重试音频”；恢复网络或修复对象后点击重试。

自动测试使用临时 MP3、临时题库和浏览器网络拦截，不向仓库或部署产物添加录音。浏览器仿真不能替代真实 iPhone / Android 的最后验收。
