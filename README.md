# Anki Open Template

中文 | [English](./en.md)

[![CI](https://github.com/Fun10165/anki-open-template/actions/workflows/ci.yml/badge.svg)](https://github.com/Fun10165/anki-open-template/actions/workflows/ci.yml)

一套面向中文学习卡片的多题型 Anki 模板。同一个笔记类型就能覆盖单选、多选、问答、填空、图片遮挡、思维导图和音频卡，开箱适配桌面端 Anki、AnkiDroid、AnkiMobile 与 AnkiWeb，并内置浅色 / 暗色模式和三套主题色（暖纸 / 薄荷 / 石板）。

> 说明：本模板主要针对中文学习卡片的字号、行距和阅读节奏设计，没有专门针对英文段落做额外排版优化。

## 效果预览

### 选择题（浅色 · 背面自动判分与解析）

![选择题背面判分](screens/choice-back-light.png)

### 问答题（暗色 · 变体题干与把握度提醒）

![问答题暗色模式](screens/qa-back-dark.png)

### 填空题与思维导图（正面交互）

![填空题正面](screens/fill-front-light.png)

![思维导图正面](screens/mindmap-front-light.png)

### 移动端窄屏（手动展开选项 · 先回想再看选项）

<img src="screens/mobile-choice-light.png" alt="移动端手动显示选项" width="360">

## 主要功能

- **一个笔记类型覆盖 6 种题型**：
  - **单选 / 多选（`choice`）**：支持自动判分、命中统计、错选 / 漏选高亮，以及选满后自动翻面。
  - **问答（`qa`）**：简洁的题干 + 参考结论 + 解析区布局，适合概念辨析与原理复述。
  - **填空（`fill`）**：行内挖空 `{{c1::答案::提示}}`，支持下划线 / 方框 / 胶囊三种填空样式，翻面前可在线输入并核对。
  - **图片遮挡（`occlusion`）**：支持点击单块揭晓、逐块揭晓、全部揭晓，可按「从上到下」或「从左到右」排序。
  - **思维导图（`mindmap`）**：树形折叠大纲，节点文字里也可以直接写 `{{c1::答案}}` 挖空。
  - **音频（`audio`）**：直接嵌入 Anki 原生 `[sound:...]` 音频控件，可配合任意题型使用。
- **减少「只靠眼熟认选项」的复习设计**：
  - **选项延迟 / 手动显示**（仅选择题）：在卡片右上角点「设置」，可切换为 `立即显示`、`延迟显示`（0–60 秒）或 `手动显示`——先在脑中回想结论，再点「显示选项」核对。
  - **随机打乱选项顺序**：避免死记选项位置（A/B/C/D）。
  - **变体题干**：在 `extra.variants` 中放入同一知识点的不同问法，复习时自动轮换，并显示当前变体编号。
  - **把握度自评（稳 / 糊 / 蒙）**：正面可顺手标记把握度；如果自评「稳」但翻面发现答错，会提醒你复盘盲区。
- **中文阅读与技术笔记友好**：
  - 针对中文阅读调校的字体回退与行高，支持浅色（暖纸 / 薄荷 / 石板）与暗色模式自动切换。
  - 正文、选项与解析支持基础行内 Markdown（`` `行内代码` ``、`**加粗**`）以及 MathJax 公式（`$...$`、`$$...$$`）。
  - 「正面显示解析」默认关闭以防剧透，需要时可在卡片内设置中随时切换。

## 键盘快捷键（桌面端）

所有快捷键都避开了 Anki 桌面端内置热键（`1`–`7`、`a/b/d/e/i/m/o/r/s/t/u/v/y`、`Space`/`Enter`），在输入框打字或按下 `Cmd`/`Ctrl`/`Alt` 组合键时自动失效；桌面端按钮上会直接显示对应键帽提示，触屏 / 窄屏端自动隐藏。

| 位置 | 快捷键 | 动作 |
| --- | --- | --- |
| 正反面通用 | `?`（兼容中文 `？`） | 打开 / 关闭完整快捷键速查弹窗 |
| 正面（通用） | `Z` / `X` / `C` | 把握度自评：**稳** / **糊** / **蒙**（再按取消） |
| 正面（通用） | `,` / `Esc` | 打开或关闭「设置」弹窗；在输入框内按 `Esc` 退出焦点 |
| 正面（选择题） | `Q` | 手动模式下「显示选项」 |
| 正面（选择题） | `F` `G` `H` `J` `K` `L` | 依次选择当前屏幕上第 1–6 个选项 |
| 正面（填空题） | `F` / `Q` / `W` | 聚焦首个空输入框 / 检查填写 / 清空输入 |
| 正面（图片遮挡） | `N` / `W` | 显示下一个挖空 / 切换全部遮挡 |
| 背面（桌面扩展） | `X` / `G` / `P` / `W` / `N` / `L` / `/` | 记入盲区 / 看20行骨架 / 实操深挖 / 无压重讲 / 回 MarginNote / 水蛭急救 / 聚焦入池框 |

## 快速开始

### 方式一：直接导入示例卡包（推荐）

生成自带模板与全题型示例卡的 `.apkg` 文件，直接拖进 Anki 导入即可使用：

```bash
uv sync --frozen
uv run scripts/generate_apkg.py
```

执行后会在根目录生成 `anki-open-template-test.apkg`。

### 方式二：手动新建笔记类型

1. 在 Anki 中新建笔记类型，按以下顺序添加 **9 个字段**：
   `id`、`type`、`question`、`options`、`answer`、`notes`、`extra`、`audio`、`occlusion_image`
2. 打开该笔记类型的「卡片模板」，分别复制根目录的：
   - [`front.html`](./front.html) → 正面模板
   - [`back.html`](./back.html) → 背面模板
   - [`styles.css`](./styles.css) → 样式
3. 按字段填卡即可。9 个字段的填写规则、`extra` JSON 格式和 Python 批量制卡约定见 [card-schema.md](./skills/anki-open-template/references/card-schema.md)，各题型手工样例见 [TEST_DATA.md](./TEST_DATA.md)。

## 二次开发与测试

模板逻辑用 TypeScript 编写在 `src/` 下，HTML 骨架在 `templates/` 下；根目录的 `front.html` 和 `back.html` 是构建产物，修改源码后需要重新构建，不要手改这两个生成文件。

```bash
npm install
npm run build   # 类型检查 + ESLint + 生成 front.html / back.html
npm run check   # 全量门禁：类型检查、Lint、产物一致性、字段契约、JS 与 Python 单测
```

如果你使用 AI 编程代理来修改本模板或基于本模板写制卡脚本，仓库内已提供最小工作流说明：[AGENTS.md](./AGENTS.md) 与 [skills/anki-open-template/SKILL.md](./skills/anki-open-template/SKILL.md)。

## 开源协议与致谢

- 本仓库采用 [GPL-3.0-only](./LICENSE) 开源协议。
- 早期代码基于 [git9527/anki-awesome-select](https://github.com/git9527/anki-awesome-select) 演进，感谢原作者的开源工作。
