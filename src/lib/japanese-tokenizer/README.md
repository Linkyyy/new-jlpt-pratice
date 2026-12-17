# 日语分词与手机点词查询

模块按整句做日语形态分析，返回适合查词的原文片段、词典原形和参考等级。网页在展示答案时对题干、选项、阅读原文和精听字幕启用点词查询。电脑端手动划词不受等级限制。

## 直接调用

在项目根目录用 Node.js 的 ES 模块加载分词器。初始化会读取 Kuromoji 的 IPADIC 词典和本地词表，可以复用同一个实例处理多道题。

```js
import { createJapaneseTokenizer } from './src/lib/japanese-tokenizer/index.mjs'

const tokenize = await createJapaneseTokenizer()
const text = '学生と先生が合意した。'

tokenize(text).map(t => t.word)       // ['学生', '先生', '合意した']
tokenize(text, 'N1').map(t => t.lemma) // ['合意する']
tokenize('ほんろう', 'N1', { reading: true }) // 读音题的选项保持完整
```

每个结果的 `word` 都等于 `text.slice(start, end)`。位置使用 UTF-16 下标，`end` 不包含在内。`lemma` 保存词典原形，`level` 为 N1 至 N5 或 `null`。未传试题等级时保留所有可查实词。

## 分词规则

- `index.mjs` 先让 Kuromoji 对整句做最优路径搜索，再利用词性和活用形式识别动词、形容词、复合词和惯用语。独立助词、助动词和连接词不设点按目标。像「合意した」这样的动词保留完整活用，查询时优先匹配原文，未命中再查「合意する」和「合意」。
- `text.mjs` 按渲染顺序拼接行内文本。下划线和粗体可以在词中间，注音不重复计入正文，段落和表格单元格之间不连词。
- `levels.mjs` 结合表记和读音判定原形的等级。读音题中，一个纯假名选项代表一个完整读音。同音词等级冲突时保留查询。
- `ranges.mjs` 按原题等级筛选。随机练习和混合收藏也使用各题自己的等级。未收录或等级无法确定的实词始终保留，避免漏掉生词。

| 原题等级 | 保留查询的已分级词 |
| --- | --- |
| N1 | N1 |
| N2 | N1、N2 |
| N3 | N1 至 N3 |
| N4 | N1 至 N4 |
| N5 | N1 至 N5 |

## 构建和验证

`npm run dev` 和 `npm run build` 会自动运行 `npm run build:tokenizer`。更新题库、字幕、词表或分词规则后，可以单独执行这个命令刷新索引。运行 `npm run test:tokenizer` 可检查断词、分级、原形匹配和浏览器回退逻辑。

`collect.mjs` 从题库提取可查文本。`build.mjs` 校验原文位置、分段键冲突和等级，将每份试卷的结果写入 `public/ja-tokens/`，生成文件不入库。索引以句子键映射到若干 `[起点, 终点, 等级数字, 可选原形]`，等级数字 0 表示未分级。

`browser.ts` 按需加载并缓存当前试卷的索引。单句或索引缺失时，才加载基础词表，使用 `inflections.ts` 和浏览器可用的分词能力回退。自动分词不会向外部词典发送原文。点按后由应用调用 Wohi 查词。

参考等级使用项目已有的[词汇等级资料与许可](../../data/frequency-levels/README.md)，包含 Tanos 和 yomitan-jlpt-vocab 的 CC BY-SA 4.0 数据及项目补充资料。分级仅供学习参考。生僻人名、同音词和缺少上下文的短句可能产生歧义。
