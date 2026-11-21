import { FileNode, DocumentDetail, ShelfTapeItem, AiPromptPreset, AiChatMessage } from '../types/knowledge.js';

/**
 * 知识库模拟数据源 (Mock Data Source)
 * 严格遵循 src/types/knowledge.ts 规范
 */

// 1. 模拟目录树结构 (FileNode[])
export const MOCK_FILE_TREE: FileNode[] = [
  {
    id: 'node_index',
    name: 'INDEX.md',
    path: 'INDEX.md',
    type: 'markdown',
    size: 2123,
    updatedAt: '2026-11-20T15:55:00.000Z'
  },
  {
    id: 'node_agents',
    name: 'AGENTS.md',
    path: 'AGENTS.md',
    type: 'markdown',
    size: 3163,
    updatedAt: '2026-11-20T14:30:00.000Z'
  },
  {
    id: 'folder_01_notes',
    name: '01_Notes_and_Docs',
    path: '01_Notes_and_Docs',
    type: 'folder',
    size: 4096,
    updatedAt: '2026-11-20T15:00:00.000Z',
    children: [
      {
        id: 'folder_01_projects',
        name: 'projects',
        path: '01_Notes_and_Docs/projects',
        type: 'folder',
        size: 2048,
        updatedAt: '2026-11-20T15:00:00.000Z',
        children: [
          {
            id: 'node_0_1_md',
            name: '0.1.md',
            path: '01_Notes_and_Docs/projects/0.1.md',
            type: 'markdown',
            size: 37,
            updatedAt: '2026-11-20T15:10:00.000Z'
          },
          {
            id: 'node_welcome_md',
            name: 'welcome.md',
            path: '01_Notes_and_Docs/projects/welcome.md',
            type: 'markdown',
            size: 912,
            updatedAt: '2026-11-20T15:12:00.000Z'
          }
        ]
      },
      {
        id: 'folder_01_reports',
        name: 'work_reports',
        path: '01_Notes_and_Docs/work_reports',
        type: 'folder',
        size: 2048,
        updatedAt: '2026-11-20T14:40:00.000Z',
        children: [
          {
            id: 'node_weekly_template',
            name: 'weekly_template.md',
            path: '01_Notes_and_Docs/work_reports/weekly_template.md',
            type: 'markdown',
            size: 505,
            updatedAt: '2026-11-20T14:45:00.000Z'
          }
        ]
      }
    ]
  },
  {
    id: 'folder_02_prompts',
    name: '02_Prompts_and_Rules',
    path: '02_Prompts_and_Rules',
    type: 'folder',
    size: 4096,
    updatedAt: '2026-11-20T14:20:00.000Z',
    children: [
      {
        id: 'folder_02_task_templates',
        name: 'task_templates',
        path: '02_Prompts_and_Rules/task_templates',
        type: 'folder',
        size: 2048,
        updatedAt: '2026-11-20T14:22:00.000Z',
        children: [
          {
            id: 'node_summary_template',
            name: 'summary_template.md',
            path: '02_Prompts_and_Rules/task_templates/summary_template.md',
            type: 'markdown',
            size: 467,
            updatedAt: '2026-11-20T14:25:00.000Z'
          }
        ]
      }
    ]
  },
  {
    id: 'folder_03_code',
    name: '03_Code_and_Snippets',
    path: '03_Code_and_Snippets',
    type: 'folder',
    size: 4096,
    updatedAt: '2026-11-20T14:50:00.000Z',
    children: [
      {
        id: 'node_snippets_library',
        name: 'snippets_library.md',
        path: '03_Code_and_Snippets/snippets_library.md',
        type: 'code',
        size: 613,
        updatedAt: '2026-11-20T14:52:00.000Z'
      }
    ]
  },
  {
    id: 'folder_04_pdf',
    name: '04_PDF_and_References',
    path: '04_PDF_and_References',
    type: 'folder',
    size: 4096,
    updatedAt: '2026-11-20T15:20:00.000Z',
    children: [
      {
        id: 'folder_04_parsed',
        name: 'parsed_md',
        path: '04_PDF_and_References/parsed_md',
        type: 'folder',
        size: 2048,
        updatedAt: '2026-11-20T15:22:00.000Z',
        children: [
          {
            id: 'node_pdf_parsed_02',
            name: '0.2.md',
            path: '04_PDF_and_References/parsed_md/0.2.md',
            type: 'markdown',
            size: 9337,
            updatedAt: '2026-11-20T15:24:00.000Z'
          },
          {
            id: 'node_pdf_parsed_readme',
            name: 'README.md',
            path: '04_PDF_and_References/parsed_md/README.md',
            type: 'markdown',
            size: 109,
            updatedAt: '2026-11-20T15:25:00.000Z'
          }
        ]
      },
      {
        id: 'folder_04_raw',
        name: 'raw_pdfs',
        path: '04_PDF_and_References/raw_pdfs',
        type: 'folder',
        size: 2048,
        updatedAt: '2026-11-20T15:21:00.000Z',
        children: [
          {
            id: 'node_pdf_raw_02',
            name: '0.2.pdf',
            path: '04_PDF_and_References/raw_pdfs/0.2.pdf',
            type: 'pdf',
            size: 643524,
            updatedAt: '2026-11-20T15:21:00.000Z'
          },
          {
            id: 'node_pdf_raw_readme',
            name: 'README.md',
            path: '04_PDF_and_References/raw_pdfs/README.md',
            type: 'markdown',
            size: 140,
            updatedAt: '2026-11-20T15:21:00.000Z'
          }
        ]
      }
    ]
  },
  {
    id: 'folder_05_assets',
    name: '05_Assets_and_Images',
    path: '05_Assets_and_Images',
    type: 'folder',
    size: 4096,
    updatedAt: '2026-11-20T15:30:00.000Z',
    children: [
      {
        id: 'node_img_catalog',
        name: 'image_catalog.md',
        path: '05_Assets_and_Images/image_catalog.md',
        type: 'markdown',
        size: 596,
        updatedAt: '2026-11-20T15:35:00.000Z'
      },
      {
        id: 'folder_assets_202611',
        name: '2026-11',
        path: '05_Assets_and_Images/2026-11',
        type: 'folder',
        size: 2048,
        updatedAt: '2026-11-20T15:30:00.000Z',
        children: [
          {
            id: 'node_sample_img',
            name: 'IMG_20261120_230732_476739.png',
            path: '05_Assets_and_Images/2026-11/IMG_20261120_230732_476739.png',
            type: 'image',
            size: 508787,
            updatedAt: '2026-11-20T15:30:00.000Z'
          }
        ]
      }
    ]
  },
  {
    id: 'folder_99_inbox',
    name: '99_AI_Inbox',
    path: '99_AI_Inbox',
    type: 'folder',
    size: 4096,
    updatedAt: '2026-11-20T15:40:00.000Z',
    children: [
      {
        id: 'node_inbox_changelog',
        name: 'changelog.md',
        path: '99_AI_Inbox/changelog.md',
        type: 'markdown',
        size: 437,
        updatedAt: '2026-11-20T15:42:00.000Z'
      },
      {
        id: 'folder_99_drafts',
        name: 'new_drafts',
        path: '99_AI_Inbox/new_drafts',
        type: 'folder',
        size: 2048,
        updatedAt: '2026-11-20T15:45:00.000Z',
        children: [
          {
            id: 'node_draft_example',
            name: 'example_draft.md',
            path: '99_AI_Inbox/new_drafts/example_draft.md',
            type: 'markdown',
            size: 388,
            updatedAt: '2026-11-20T15:45:00.000Z'
          }
        ]
      }
    ]
  }
];

// 2. 模拟文档详情集 (Record<string, DocumentDetail>)
export const MOCK_DOCUMENT_DETAILS: Record<string, DocumentDetail> = {
  'INDEX.md': {
    id: 'doc_index',
    path: 'INDEX.md',
    type: 'markdown',
    tags: ['index', 'catalog', 'root'],
    size: 2123,
    updatedAt: '2026-11-20T15:55:00.000Z',
    content: `# 📚 知识库全局总索引 (INDEX.md)

> 本文件由 AI Knowledge App 自动生成与增量维护。每次添加、修改或删除文件，系统均会自动同步更新本索引。各类 AI 助手请优先查阅本索引快速定位所需资料。
> *最后更新时间：2026-11-20 15:55*

---

## 🗂️ 目录与文件速览

### 📁 01_Notes_and_Docs/ (笔记与长文档)
- [01_Notes_and_Docs/projects/0.1.md](01_Notes_and_Docs/projects/0.1.md) - 0.1
- [01_Notes_and_Docs/projects/welcome.md](01_Notes_and_Docs/projects/welcome.md) - 🚀 欢迎使用全平台 AI 通用知识库
- [01_Notes_and_Docs/work_reports/weekly_template.md](01_Notes_and_Docs/work_reports/weekly_template.md) - 📅 个人高效周报模板

### 📁 02_Prompts_and_Rules/ (提示词与写作规范)
- [02_Prompts_and_Rules/task_templates/summary_template.md](02_Prompts_and_Rules/task_templates/summary_template.md) - 🎯 长文摘要与核心观点提炼 Prompt

### 📁 03_Code_and_Snippets/ (代码与脚本库)
- [03_Code_and_Snippets/snippets_library.md](03_Code_and_Snippets/snippets_library.md) - 💻 高频实用代码片段速查

### 📁 04_PDF_and_References/ (PDF文献与解析结果)
- [04_PDF_and_References/parsed_md/0.2.md](04_PDF_and_References/parsed_md/0.2.md) - 📄 0.2 (PDF 文本提取版)
- [04_PDF_and_References/parsed_md/README.md](04_PDF_and_References/parsed_md/README.md) - PDF 解析产物目录
- [04_PDF_and_References/raw_pdfs/0.2.pdf](04_PDF_and_References/raw_pdfs/0.2.pdf) - 0.2.pdf
- [04_PDF_and_References/raw_pdfs/README.md](04_PDF_and_References/raw_pdfs/README.md) - 原始 PDF 存放目录

### 📁 05_Assets_and_Images/ (多媒体素材中心)
- [05_Assets_and_Images/image_catalog.md](05_Assets_and_Images/image_catalog.md) - 🖼️ 图片与视觉素材元数据索引 (image_catalog.md)

### 📁 99_AI_Inbox/ (AI 暂存收件箱)
- [99_AI_Inbox/changelog.md](99_AI_Inbox/changelog.md) - 📝 AI 变更审计与版本日志 (changelog.md)
- [99_AI_Inbox/new_drafts/example_draft.md](99_AI_Inbox/new_drafts/example_draft.md) - 💡 待审核草稿：知识库性能优化建议
`
  },
  '01_Notes_and_Docs/projects/welcome.md': {
    id: 'doc_welcome',
    path: '01_Notes_and_Docs/projects/welcome.md',
    type: 'markdown',
    tags: ['welcome', 'guide', 'quickstart'],
    size: 912,
    updatedAt: '2026-11-20T15:12:00.000Z',
    content: `# 🚀 欢迎使用全平台 AI 通用知识库

这是一个支持**电脑、手机跨端直连**的现代化本地离线知识库系统。

## ✨ 核心亮点

1. **纯静态零后端支持**：基于浏览器原生 File System Access API，首次授权即可直接增删改查本地文件。
2. **多端秒级同步**：手机扫码即用，同局域网无缝编辑同步。
3. **AI 全链路协作桥**：支持一键将全局门规与上下文注入 DeepSeek、豆包、ChatGPT 等大模型，并支持回写草稿箱。
4. **Leon Vasari 3D 拟物陈列**：复古 VHS 磁带盒拟物陈列，视觉与实用性并重。

## 快速上手

- 按 \`Ctrl+K\` 可在任何界面秒级唤起全局检索。
- 按 \`Ctrl+S\` 可随时随地保存当前文件。
- 点击底部 Dock 或左侧滑动边缘可灵活展开功能导航。
`
  },
  '03_Code_and_Snippets/snippets_library.md': {
    id: 'doc_snippets',
    path: '03_Code_and_Snippets/snippets_library.md',
    type: 'code',
    language: 'javascript',
    tags: ['code', 'snippets', 'node', 'css'],
    size: 613,
    updatedAt: '2026-11-20T14:52:00.000Z',
    content: `# 💻 高频实用代码片段速查

## 1. Node.js 快速遍历目录
\`\`\`javascript
import fs from 'fs';
import path from 'path';

export function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach(f => {
    let dirPath = path.join(dir, f);
    let isDirectory = fs.statSync(dirPath).isDirectory();
    isDirectory ? walkDir(dirPath, callback) : callback(path.join(dir, f));
  });
}
\`\`\`

## 2. 现代 CSS 变量平滑切换
\`\`\`css
:root {
  --primary: #2563eb;
  --bg-main: #f8fafc;
  --text-main: #0f172a;
}

[data-theme="dark"] {
  --primary: #3b82f6;
  --bg-main: #0f172a;
  --text-main: #f8fafc;
}
\`\`\`
`
  },
  '01_Notes_and_Docs/work_reports/weekly_template.md': {
    id: 'doc_weekly_template',
    path: '01_Notes_and_Docs/work_reports/weekly_template.md',
    type: 'markdown',
    tags: ['report', 'weekly', 'template'],
    size: 505,
    updatedAt: '2026-11-20T14:45:00.000Z',
    content: `# 📅 个人高效周报模板

## 本周重点推进事项
- [x] 完成知识库前端数据层解耦重构
- [x] 支持全局统一数据契约接口
- [ ] 开展跨平台适配冒烟测试

## 遇到的问题与解决方案
1. **问题**：浅色模式下白字对比度不足
   - **解决**：改写 CSS 语义色彩变量，支持高对比深墨色。

## 下周规划目标
1. 对接后端真实存储驱动。
2. 完善搜索高亮与模糊匹配算法。
`
  },
  '02_Prompts_and_Rules/task_templates/summary_template.md': {
    id: 'doc_summary_prompt',
    path: '02_Prompts_and_Rules/task_templates/summary_template.md',
    type: 'markdown',
    tags: ['prompt', 'summary', 'ai'],
    size: 467,
    updatedAt: '2026-11-20T14:25:00.000Z',
    content: `# 🎯 长文摘要与核心观点提炼 Prompt

\`\`\`markdown
你是一个顶尖的研究员与信息架构师。请对以下参考资料进行深度提炼：

1. 用一句话概括本文档的核心主旨。
2. 提炼出 3~5 个最重要的核心论点，每项附带一句话的事实或推导依据。
3. 提取文中涉及的关键专业术语与对应解释。
4. 给出具有行动指引意义的总结建议。
\`\`\`
`
  },
  '04_PDF_and_References/parsed_md/0.2.md': {
    id: 'doc_parsed_02',
    path: '04_PDF_and_References/parsed_md/0.2.md',
    type: 'markdown',
    tags: ['pdf', 'parsed', 'paper'],
    size: 9337,
    updatedAt: '2026-11-20T15:24:00.000Z',
    content: `# 📄 0.2 (PDF 文本提取版)

*本文件由系统 PDF 自动解析引擎生成，来源于原始文献 0.2.pdf。*

## 摘要 (Abstract)
本文阐述了跨平台离线优先知识管理系统的架构设计与工程实践，重点探讨了在零后端纯浏览器沙箱与原生桌面壳之间保持数据一致性的方案。
`
  },
  '04_PDF_and_References/raw_pdfs/0.2.pdf': {
    id: 'doc_raw_pdf_02',
    path: '04_PDF_and_References/raw_pdfs/0.2.pdf',
    type: 'pdf',
    fileUrl: '/storage/uploads/pdfs/0.2.pdf',
    tags: ['pdf', 'binary', 'source'],
    size: 643524,
    updatedAt: '2026-11-20T15:21:00.000Z'
  },
  '05_Assets_and_Images/image_catalog.md': {
    id: 'doc_img_catalog',
    path: '05_Assets_and_Images/image_catalog.md',
    type: 'markdown',
    tags: ['assets', 'catalog', 'images'],
    size: 596,
    updatedAt: '2026-11-20T15:35:00.000Z',
    content: `# 🖼️ 知识库素材与图片资产目录

| 文件名 | 相对路径 | 上传时间 | 描述用途 |
| :--- | :--- | :--- | :--- |
| IMG_20261120_230732_476739.png | 05_Assets_and_Images/2026-11/IMG_... | 2026-11-20 | 系统架构拓扑全景图 |
`
  },
  '99_AI_Inbox/new_drafts/example_draft.md': {
    id: 'doc_example_draft',
    path: '99_AI_Inbox/new_drafts/example_draft.md',
    type: 'markdown',
    tags: ['draft', 'ai_generated'],
    size: 388,
    updatedAt: '2026-11-20T15:45:00.000Z',
    content: `# 💡 待审核草稿：知识库性能优化建议

- 来源 AI 模型: DeepSeek-R1
- 生成时间: 2026-11-20 15:45
- 关联原文件: INDEX.md

建议在移动端大列表渲染时引入虚拟滚动，以保证在 10,000+ 节点下的丝滑滚动帧率。
`
  }
};

// 3. 从前端抽离的 3D 弧形陈列卡片原始假数据 (ShelfTapeItem[])
export const MOCK_SHELF_ITEMS: ShelfTapeItem[] = [
  {
    id: 0,
    path: "INDEX.md",
    year: 2026,
    title: "Global Knowledge Index",
    jpTitle: "知識蓄積",
    romaji: "Chishiki Chikuseki",
    category: "INDEX ROOT / ARCHIVE",
    ext: ".md",
    size: "2.4 KB",
    palette: ["#1F3FB0", "#E67E22", "#FDFEFE"],
    accent: "#F1C40F",
    synopsis: "AI Universal Knowledge Base global root catalog. Connects all notes, system rules, prompts, code snippets, and PDF reference architectures in one unified offline-first archive.",
    note: "Master index node. Preserved with dual-column real-time editor and AI Bridge integration."
  },
  {
    id: 1,
    path: "01_Notes_and_Docs/projects/welcome.md",
    year: 1957,
    title: "Throne of Blood",
    jpTitle: "蜘蛛巣城",
    romaji: "Kumonosu-jō",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "3.8 KB",
    palette: ["#2C2926", "#8A1C14", "#D5CEBF"],
    accent: "#C0392B",
    synopsis: "In a foggy samurai wasteland, warrior Washizu is tempted by a forest spirit prophesying his ascendancy to spider-web castle. A monumental transposition of Macbeth.",
    note: "Transferred from master 1-inch tape stock. The climax of live arrows whistling toward Mifune is cinema at its most perilous."
  },
  {
    id: 2,
    path: "01_Notes_and_Docs/work_reports/weekly_template.md",
    year: 1960,
    title: "Cruel Story of Youth",
    jpTitle: "青春残酷物語",
    romaji: "Seishun Zankoku Monogatari",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "4.2 KB",
    palette: ["#4A0E0E", "#D35400", "#F5EEF8"],
    accent: "#F39C12",
    synopsis: "Two alienated young rebels extort wealthy drivers across neon-lit Tokyo in a nihilistic spiral of raw sexual desire and existential rebellion.",
    note: "First commercial widescreen color release from Shochiku's Nouvelle Vague era. Vibrant reds cut through gritty asphalt tones."
  },
  {
    id: 3,
    path: "02_Prompts_and_Rules/task_templates/summary_template.md",
    year: 1962,
    title: "Harakiri",
    jpTitle: "切腹",
    romaji: "Seppuku",
    category: "02_PROMPTS_AND_RULES",
    ext: ".md",
    size: "5.1 KB",
    palette: ["#141414", "#7B241C", "#E5E7E9"],
    accent: "#922B21",
    synopsis: "An aging rōnin arrives at the gate of the Iyi clan requesting permission to commit ritual suicide on their courtyard, setting in motion an unsparing deconstruction of feudal hypocrisy.",
    note: "Tatsuya Nakadai's commanding performance is matched by Toru Takemitsu's piercing biwa score. Masterful geometric composition."
  },
  {
    id: 4,
    path: "03_Code_and_Snippets/snippets_library.md",
    year: 1964,
    title: "Woman in the Dunes",
    jpTitle: "砂の女",
    romaji: "Suna no Onna",
    category: "03_CODE_AND_SNIPPETS",
    ext: ".md",
    size: "3.5 KB",
    palette: ["#5D4037", "#C59B27", "#F7F9F9"],
    accent: "#2C3E50",
    synopsis: "An entomologist missed his bus and is trapped in a sand quarry with a mysterious widow, shovel in hand against rising dunes in an erotic existential allegory.",
    note: "Silver Palm Winner at Cannes. Sand grains photographed with surreal macro fidelity, forming acoustic rhythms."
  },
  {
    id: 5,
    path: "04_PDF_and_References/parsed_md/0.2.md",
    year: 1966,
    title: "The Sword of Doom",
    jpTitle: "大菩薩峠",
    romaji: "Daibosatsu Tōge",
    category: "04_PDF_AND_REFERENCES",
    ext: ".md",
    size: "4.8 KB",
    palette: ["#17202A", "#7F8C8D", "#EAECEE"],
    accent: "#BDC3C7",
    synopsis: "Ryunosuke Tsukue, an amoral master swordsman wielding the unorthodox silent posture, descends into bloody madness across the twilight years of the Tokugawa Shogunate.",
    note: "The snow battle and the blood-soaked finale in the geisha quarters showcase unmatched choreography."
  },
  {
    id: 6,
    path: "05_Assets_and_Images/image_catalog.md",
    year: 1968,
    title: "Double Suicide",
    jpTitle: "心中天網島",
    romaji: "Shinjū: Ten no Amijima",
    category: "05_ASSETS_AND_IMAGES",
    ext: ".md",
    size: "3.9 KB",
    palette: ["#212F3D", "#B03A2E", "#FDFEFE"],
    accent: "#E74C3C",
    synopsis: "A paper merchant falls into obsessive love with courtesan Koharu, driven inevitably toward lover's suicide by social bonds, shadowed by kuroko stagehands.",
    note: "Adapted from Chikamatsu's 1720 bunraku puppet play. Masao Kosugi's high-contrast cinematography frames human passion."
  },
  {
    id: 7,
    path: "99_AI_Inbox/new_drafts/example_draft.md",
    year: 1970,
    title: "The Ceremony",
    jpTitle: "儀式",
    romaji: "Gishiki",
    category: "99_AI_INBOX",
    ext: ".md",
    size: "4.1 KB",
    palette: ["#34495E", "#E67E22", "#F2F4F4"],
    accent: "#D35400",
    synopsis: "Spanning a quarter century of postwar Japanese rebirth, the prestigious Sakurada clan gathers only for elaborate family rituals: weddings and funerals.",
    note: "Oshima's scathing modernist satire exposes ancestral guilt and imperial legacy."
  }
];

// 4. 模拟 AI 预设提示词 (AiPromptPreset[])
export const MOCK_AI_PROMPTS: AiPromptPreset[] = [
  {
    id: 'prompt_polish',
    label: '✨ 精简润色',
    prompt: '请按照结构清晰、重点突出的写作规范，帮我精炼润色上述文档并纠正病句：'
  },
  {
    id: 'prompt_core',
    label: '💡 提炼核心要点',
    prompt: '请从上述文档中提炼出最重要的 3~5 个核心要点与关键结论，按清晰要点列表呈现：'
  },
  {
    id: 'prompt_card',
    label: '🧩 转为知识卡片',
    prompt: '请将上述文档内容拆解重组为一张标准知识卡片（包含：概念定义、核心原理、应用场景、实战避坑）：'
  },
  {
    id: 'prompt_review',
    label: '💻 逐行审查',
    prompt: '请逐行审查上述代码或方案的逻辑思路、潜在隐患与可优化建议：'
  },
  {
    id: 'prompt_translate',
    label: '🌐 双语对照',
    prompt: '请将上述文档专业翻译为中英双语对照版本，技术术语保持精准：'
  }
];

// 5. 模拟历史对话审计记录 (AiChatMessage[])
export const MOCK_AI_HISTORY: AiChatMessage[] = [
  {
    id: 'msg_001',
    role: 'user',
    content: '请根据当前知识库中的 Markdown_Syntax_Guide.md，为我整理一份常用的 LaTeX 科学公式书写指南。',
    timestamp: '2026-11-20T10:15:00.000Z',
    model: 'DeepSeek-R1',
    contextPaths: ['INDEX.md', '01_Notes_and_Docs/projects/welcome.md']
  },
  {
    id: 'msg_002',
    role: 'assistant',
    content: '已为您从知识库中抽取并结构化出 LaTeX 常用数学公式语法清单，已自动存入草稿箱 `99_AI_Inbox/new_drafts/` 供您审阅。',
    timestamp: '2026-11-20T10:15:30.000Z',
    model: 'DeepSeek-R1'
  }
];

// 6. 模拟可选目录选项 (动态提供给新建文档弹窗)
export const MOCK_FOLDER_OPTIONS: string[] = [
  '01_Notes_and_Docs/projects',
  '01_Notes_and_Docs/work_reports',
  '01_Notes_and_Docs/knowledge_cards',
  '02_Prompts_and_Rules/writing_styles',
  '02_Prompts_and_Rules/task_templates',
  '02_Prompts_and_Rules/system_prompts',
  '03_Code_and_Snippets/python',
  '03_Code_and_Snippets/web_frontend',
  '99_AI_Inbox/new_drafts'
];
