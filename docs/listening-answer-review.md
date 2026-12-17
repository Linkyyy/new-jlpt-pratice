# 听力参考答案补充与复核

2026-12-17 扫描了 9,462 道导入题和 90 道原创题。仅以下 5 道听力缺少答案，现已补齐并附中文解析。此次没有修改原有答案、题号、选项、听力原文或媒体路径。

[2026-11-05 的记录](listening-answer-review-2026-11-05.json) 中有 231 道已复核、5 道待确认。[本次复核](listening-answer-review-2026-12-17.json) 后，8 套听力的 236 道题均可判分。解析统一标明「推导参考答案（非官方）」。

## 本次补充的答案

| 场次 | 原题号 | 答案 | 判断依据 | 核对材料 |
| --- | --- | --- | --- | --- |
| 2024 年 12 月 N3 | 76 | ① | 问任务组合。摆椅子是ア，放节目单是イ。 | [试卷第 31 页][program]、[答题卡][program-key] |
| 2025 年 7 月 N1 | 88 | ③ | 按题库原文，天气没有造成工期延误，对方确认进度已落后。 | [同文题目及答案][delay]，問題 4 第 6 题 |
| 2025 年 12 月 N1 | 68 | ③ | 周三的 9、23、30 日和同周周一的 7、21、28 日。 | [N1 日历图][figures]、[问题及答案][calendar]，問題 1 第 2 题 |
| 2025 年 12 月 N2 | 73 | ② | 先帮厨房把沙拉分到小盘。 | [试卷第 33 页][salad]、[答案表][salad-key] |
| 2025 年 12 月 N3 | 76 | ③ | 送货顺序为ひかり書店（イ）→ みなとホテル（ウ）→ あおぞらきかい（ア）。 | [试卷第 27 页][delivery]、[N3 地图][figures] |

本次无法直接访问题库的 R2 媒体。四道图片题按公开试卷和同场次配图核对选项。2025 年 7 月 N1 原题 88 存在两种转录，未能直接核听 `audio/202507n1/22.mp3`。题库写作「スケジュールの遅れに天候不良の影響はありません」，与选 ③ 的资料一致。[另一份转录][alternative] 使用「スケジュールになんら天候不良の影響はありません」，表示天气对进度完全没有影响，对应 ②。当前按题库措辞采用 ③，并在解析中说明差异。

[program]: https://github.com/oxkuma/jlpt-study/blob/61c1d761a585fecbb12ec3f01ed6a85b03cd449e/真题/N3/2024年12月/2024年12月N3真题试卷.pdf#page=31
[program-key]: https://github.com/oxkuma/jlpt-study/blob/61c1d761a585fecbb12ec3f01ed6a85b03cd449e/真题/N3/2024年12月/2024年12月N3答题卡(答案).pdf
[delay]: https://github.com/immeiy/jlpt-n1-study/blob/992a6408390517ef31de344be170f01717bedb10/index.html#L9349
[alternative]: https://github.com/phuonganhngh/JLPT/blob/4fc70369bcbdb95a8205ac6abe32119b2161a2d6/public/choukai/source/n1-2025-07-m04-q6-5-script.webp
[calendar]: https://github.com/immeiy/jlpt-n1-study/blob/992a6408390517ef31de344be170f01717bedb10/index.html#L9350
[figures]: https://github.com/astraJLPT/JLPT-Choukai-audiobook/releases/tag/2026-11-29
[salad]: https://github.com/oxkuma/jlpt-study/blob/61c1d761a585fecbb12ec3f01ed6a85b03cd449e/真题/N2/2025年12月/25年12月N2真题.pdf#page=33
[salad-key]: https://github.com/oxkuma/jlpt-study/blob/61c1d761a585fecbb12ec3f01ed6a85b03cd449e/真题/N2/2025年12月/25年12月N2答案.jpg
[delivery]: https://github.com/oxkuma/jlpt-study/blob/61c1d761a585fecbb12ec3f01ed6a85b03cd449e/真题/N3/2025年12月/25年12月N3真题.pdf#page=27

## 重新导入与校验

`src/data/listening-answer-review/entries.json` 保存推导答案、复核结论、原文依据和原始内容的 SHA-256。重新导入时优先采用来源中的明确答案。原文、选项、配图或录音路径变化时，导入脚本会停止沿用该题的旧推导。应用答案前，脚本检查两轮结论、选项、原文依据和登记的媒体路径。

```sh
node scripts/apply-listening-answers.mjs
npm run check:bank -- --require-answers
node --test scripts/test-listening-answer-review.mjs scripts/test-listening-practice.mjs scripts/test-restore-practice-paper.mjs
npm run build:frequency
```

词频只统计标记为听力原文的部分，本次重建后语料仅版本摘要变化。

## 旧练习和历史复习

2026 年 7 月 N1 听力原题 67 的答案是 ③「アンケートに試験的に回答する」。旧版本曾在作答记录中保存空答案，恢复时把题库中已有的 ③ 覆盖为空，导致同一题新开练习有答案，继续作答却显示「待补充」。

恢复时会核对题目、选项及原有答案。未提交的题按当前答案判分，保存进度时一并补齐答案。已经提交的题和已交卷的记录保留原成绩，查看解析时仍能看到当前答案。未计分的题在结算和学习记录中标明「未计分」，无需清空旧记录。
