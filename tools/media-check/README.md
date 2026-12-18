# JLPT 录音与配图检测工具

**[下载电脑版 ZIP，内含检测工具和 Excel 清单](https://raw.githubusercontent.com/Linkyyy/new-jlpt-pratice/main/tools/media-check/JLPT-media-check.zip)**

1. 解压 ZIP，用 Chrome、Edge 或 Safari 打开 `JLPT-media-check.html`。无需安装或登录。
2. 选择录音或图片分组，可按场次、等级、原题号或文件名筛选。
3. 点击「检查当前列表」。检查时请联网。点击「试听录音」或「查看图片」可核对内容。

若直接下载链接打不开，打开 [GitHub 上的 ZIP 文件](./JLPT-media-check.zip)，点击右上角的 **Download raw file** 下载。

## 检测范围

清单基于题库版本 `565a3dd`，收录 180 条待核对记录和对照项。每个分组仅检测当前筛选出的文件，共用路径只请求一次。Excel 清单可离线查看，浏览器检测结果不会写回表格或修改题库。

- 未关联配图和疑缺图例使用按题号推算的路径，文件可加载时仍需确认题目关联。
- 历史 404 来自 2026 年 10 月 23 日的检查，重新检测可查看当前网络下的加载结果。
- 工具直接访问题库默认的公开 R2 地址。图片检查会读取图片尺寸，录音检查会读取时长。加载失败也可能由网络或权限导致。
