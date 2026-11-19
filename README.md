# 📚 全平台 AI 通用知识库 (AI Knowledge Base)

一套专为**人类日常使用与各路 AI（DeepSeek / 豆包 / Gemini / ChatGPT / VS Code）协同读写**而打造的跨端通用知识库。

已打通 **电脑独立桌面端 + 手机原生 Android App (Capacitor) + 移动端 PWA + Docker 容器化服务端** 的全栈形态。

---

## 📱 手机端 原生 App (APK)

已通过 Capacitor 编译打包出原生 Android 安装包（8.3 MB）：
- **安装包位置 1**：您的电脑桌面 `D:\桌面\AI_Knowledge_App.apk`
- **安装包位置 2**：项目根目录 `d:\新建文件夹\AI_Knowledge_App.apk`

### 安装与使用方法：
1. **传输到手机**：通过微信电脑端“文件传输助手”发送给手机，或通过手机数据线传至手机。
2. **点击安装**：在手机上点击 `AI_Knowledge_App.apk` 允许安装即可。
3. **连接服务器**：
   - 首次打开 App 时，会提示输入您的知识库服务端地址（如 `http://172.17.195.129:3000` 或局域网/云服务器公网 IP）。
   - 连接成功后，即可在手机上原生全屏操作、调用相机拍照上传插图、浏览长篇 Markdown 笔记及使用 AI 联动工作台！

---

## 💻 电脑端 独立 App

- 电脑桌面上已生成专属图标：**`D:\桌面\AI 通用知识库.lnk`**
- 双击图标即可直接启动**无地址栏的独立桌面应用大窗口**，后台静默拉起服务。
- 浏览器访问地址：[http://127.0.0.1:3000](http://127.0.0.1:3000)

---

## 🚀 部署服务器到 Git (GitHub / Gitee)

本项目已完成完整的 Git 本地版本库初始化，并配置了 **Docker 容器化部署** 与 **GitHub Actions 自动云构建 APK** 工作流。

### 1. 推送到您的 GitHub / Gitee 仓库
在命令行中执行：
```bash
# 1. 关联您在 GitHub / Gitee 上新建的空仓库
git remote add origin https://github.com/您的用户名/您的仓库名.git

# 2. 推送项目代码
git push -u origin main
```

### 2. 服务器一键部署 (Docker / VPS)
当您把代码克隆到 Linux / Windows 云服务器后，只需一条命令即可完成后台常驻运行：
```bash
# 使用 Docker Compose 一键构建并启动
docker compose up -d
```
知识库数据目录（`knowledge_base/`）会自动映射挂载在宿主机，重启与升级均不丢失任何文档与图片。

### 3. GitHub Actions 自动构建 APK
仓库已内置 `.github/workflows/build-apk.yml`。每次您将代码 push 到 GitHub，GitHub Actions 会自动在云端免费编译生成最新的 `app-debug.apk`，在 Releases 或 Actions 页面即可直接下载。

---

## 📂 知识库标准目录体系 (`knowledge_base/`)

```text
knowledge_base/
├── AGENTS.md                        # 【AI 协作门规】指导外部大模型遵守读写与归档准则
├── INDEX.md                         # 【全局总目录】系统自动实时刷新维护
│
├── 01_Notes_and_Docs/               # 笔记、项目文档与工作复盘
├── 02_Prompts_and_Rules/            # 写作风格、任务指令与角色设定 Prompt
├── 03_Code_and_Snippets/            # 常用高频代码片段库
├── 04_PDF_and_References/           # PDF 原件 (raw_pdfs/) 与自动提取的文字版 (parsed_md/)
├── 05_Assets_and_Images/            # 图片素材中心，配有 image_catalog.md 自动标签索引
└── 99_AI_Inbox/                     # AI 临时初稿暂存箱 (new_drafts/) 与变更审计日志 (changelog.md)
```
