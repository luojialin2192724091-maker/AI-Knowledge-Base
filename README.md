# 📚 全平台 AI 通用知识库 (AI Knowledge App)

专为**人类日常使用与各路 AI（DeepSeek / 豆包 / Gemini / ChatGPT / VS Code）协同读写**而打造的跨端通用知识库。

---

## 🚀 极速启动方式

### 方式 1：双击启动脚本（推荐）
直接双击根目录下的 **`start.bat`** 即可自动启动本地跨端服务。

### 方式 2：命令行启动
```bash
node server/index.js
```

---

## 🌐 访问地址与连接方式

- **💻 电脑本机访问**：[http://localhost:3000](http://localhost:3000)
- **📱 手机局域网直连**：
  - 手机连接与电脑相同的 Wi-Fi 或手机热点。
  - 打开手机浏览器输入：`http://172.17.195.129:3000`（或点击网页左上角绿色徽章直接**微信/相机扫码**）。
  - **💡 手机 APP 化技巧**：在手机浏览器菜单中选择 **“添加到主屏幕”**，即可变成桌面独立 APP，支持全屏操作与即时拍照上传！

---

## 📂 知识库标准目录结构 (`knowledge_base/`)

```text
knowledge_base/
├── AGENTS.md                        # 【AI 说明书与门规】指导外部大模型遵守读写与归档准则
├── INDEX.md                         # 【全局总目录】每次文件增删改，系统自动刷新维护
│
├── 01_Notes_and_Docs/               # 【笔记与长文档区】
│   ├── projects/                    # 项目文档、架构设计
│   ├── work_reports/                # 工作周报、复盘总结
│   └── knowledge_cards/             # 卡片笔记、知识点积累
│
├── 02_Prompts_and_Rules/            # 【提示词与写作模板区】
│   ├── writing_styles/              # 个人写作风格规范
│   ├── task_templates/              # 任务指令、长文提炼模板
│   └── system_prompts/              # 给各类 AI 预设的角色 Prompt
│
├── 03_Code_and_Snippets/            # 【代码与脚本库】
│   ├── python/                      # Python 自动化与脚本
│   ├── web_frontend/                # 前端 HTML/CSS/JS 模板
│   └── snippets_library.md          # 常用短代码速查表
│
├── 04_PDF_and_References/           # 【PDF 与长文献区】
│   ├── raw_pdfs/                    # 存放原始 .pdf 文件
│   └── parsed_md/                   # 系统内置引擎自动提取生成的同名可编辑 .md
│
├── 05_Assets_and_Images/            # 【图片与多媒体素材中心】
│   ├── YYYY-MM/                     # 按年月分类归档的图片
│   └── image_catalog.md             # 自动维护的图片文字标签索引（供纯文本 AI 检索）
│
└── 99_AI_Inbox/                     # 【AI 临时草稿与审计区】
    ├── new_drafts/                  # 外部 AI 新生成的初稿暂存区
    └── changelog.md                 # 自动记录的每一次 AI 修改与归档日志
```

---

## ✨ 核心亮点功能

1. **自动刷新 INDEX.md（免跑任何脚本）**：新增、编辑或删除任意笔记时，后台引擎会自动刷新全局目录与标题索引。
2. **PDF 自动转 Markdown**：导入 PDF 文件瞬间，后台自动解析文本并写入 `parsed_md/`，各大 AI 助手无需读取笨重二进制文件即可直接编辑与分析。
3. **图片一键插入与语义索引**：
   - 支持电脑剪贴板直接粘贴、文件拖拽、手机拍照上传。
   - 自动生成符合相对路径规则的语法：`![说明](../05_Assets_and_Images/...)`。
   - 自动在 `image_catalog.md` 登记语义标签，方便纯文本大模型精准检索。
4. **全 AI 联动工作台（AI Bridge）**：
   - **一键打包 Context**：勾选当前文档，一键将《AGENTS.md》协作规范与当前正文拼接打包复制，直接喂给 DeepSeek / 豆包 / Gemini。
   - **AI 回写草稿箱**：将 AI 回答贴回，一键保存至 `99_AI_Inbox/new_drafts/` 隔离草稿或直接覆盖当前文件，并自动在 `changelog.md` 中留痕审计。
