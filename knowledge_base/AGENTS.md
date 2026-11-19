# 🤖 全 AI 统一协作准则 (AGENTS.md)

欢迎各类 AI 助手（包括但不限于 DeepSeek、豆包、ChatGPT、Gemini、Claude、VS Code Cline / Roo Code / WorkBuddy 等）访问并编辑本通用资料库。

为确保跨应用、跨设备的数据一致性与整洁性，请在读取和修改本库时**严格遵守以下规范**：

---

## 1. 核心定位与结构原则

1. **唯一事实来源 (Single Source of Truth)**：本资料库中的 Markdown 文件为主要载体，所有文档默认以 UTF-8 编码存储。
2. **读写分离与草稿隔离**：
   - AI **生成全新内容**或**大幅重构且未经用户确认**时，必须首先输出并保存至 `99_AI_Inbox/new_drafts/` 目录。
   - 只有用户明确要求“直接更新某文件”或通过 APP 确认归档时，才可覆盖写入正式分区。
3. **变更审计**：任何对正式分区的写入/重构操作，需在 `99_AI_Inbox/changelog.md` 中以精简的格式记录时间、受影响文件与修改要点。

---

## 2. 分区规范与放置指引

| 目录编号 | 目录名称 | 允许存放的文件类型 | 职责与说明 |
| :--- | :--- | :--- | :--- |
| **01** | `01_Notes_and_Docs/` | `.md` | 项目架构、工作复盘、长期知识沉淀与卡片笔记 |
| **02** | `02_Prompts_and_Rules/`| `.md` | 个人写作风格、任务提示词模板、各类 AI 角色设定 (System Prompts) |
| **03** | `03_Code_and_Snippets/`| 各种源码、`.md` | 常用代码片段、脚本、自动化逻辑、配置速查 |
| **04** | `04_PDF_and_References/`| `.pdf`, `.md` | 原始 PDF 存入 `raw_pdfs/`，APP 会自动解析文字存入 `parsed_md/`。AI 请直接优先读取 `parsed_md/` 下的同名 Markdown |
| **05** | `05_Assets_and_Images/`| `.png`, `.jpg`, `.svg` | 图片集中存放区，配有 `image_catalog.md` 文字索引供纯文本 AI 检索 |
| **99** | `99_AI_Inbox/` | `.md` | 临时收件箱、AI 初稿、重写草稿 (`new_drafts/`) 与修改日志 (`changelog.md`) |

---

## 3. 语法与引用规范

1. **Markdown 格式标准**：
   - 必须使用标准 GitHub Flavored Markdown (GFM)。
   - 文档标题以一个 `# 标题` 开始，次级使用 `##`、`###`。
   - 数学公式使用 LaTeX：行内用 `$E=mc^2$`，独立块用 `$$...$$`。
   - 代码块务必标注语言（如 ` ```python `、` ```bash `、` ```javascript `）。
2. **图片与素材引用路径**：
   - 严禁使用电脑本地绝对路径（如 `D:\新建文件夹\...` 或 `C:\...`）。
   - 一律使用**标准相对路径**引用 `05_Assets_and_Images/` 中的资源。
   - 示例：`![架构图](../05_Assets_and_Images/2026-11/architecture.png)`
3. **元数据标签 (Frontmatter)**：
   - 推荐在正式笔记顶部使用轻量 YAML 描述，例如：
   ```markdown
   ---
   title: 知识库设计方案
   date: 2026-11-19
   tags: [架构, AI, 知识管理]
   ---
   ```

---

## 4. 索引维护说明 (`INDEX.md`)
- 根目录的 `INDEX.md` 由本资料库 APP 的后台引擎（AutoIndexer）自动管理和增量刷新。
- AI 检索信息时，请首先查阅 `INDEX.md` 获取全局文件地图，无需遍历遍历全部子目录。
