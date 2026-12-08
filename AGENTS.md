# AGENTS.md

> 本文件由 AI 整理维护，不是 GROUND TRUTH；用户需求与设计边界以用户原话为准。

## 仓库定位与数据流

`anki-open-template` 是面向中文卡片的多题型 Anki 模板与 APKG 打包仓库（`GPL-3.0-only`）。

```text
src/{shared,front,back}.ts + templates/{front,back}.template.html
  └─ npm run build ──> front.html / back.html（构建产物，严禁手改）
styles.css + front.html + back.html + media/
  └─ uv run scripts/generate_apkg.py ──> anki-open-template-test.apkg
```

## 唯一验收门禁

所有改动完成后必须通过同一条确定性门禁（CI 同步运行）：

```bash
npm run build && npm run check
```

该命令自动检查：TS ES2018 类型、ESLint、`front.html`/`back.html` 与源码一致性、9 字段与 `raw-*` 绑定、复习态 `STORAGE_KEYS` 清理完整性、无本机绝对路径、Vitest DOM/XSS 回归与 Python APKG 单测。

## 按需参考

- 模板维护宏：[skills/anki-open-template/SKILL.md](./skills/anki-open-template/SKILL.md)
- 9 字段 × 6 题型数据契约：[skills/anki-open-template/references/card-schema.md](./skills/anki-open-template/references/card-schema.md)
- 视觉与样式改动必须渲染真实截图并人工目视核验。
