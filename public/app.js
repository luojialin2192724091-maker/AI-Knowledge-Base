// AI Knowledge App Frontend Logic

const CURRENT_VERSION = '1.2.0';

function compareVersions(v1, v2) {
  const parts1 = String(v1).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const parts2 = String(v2).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const maxLen = Math.max(parts1.length, parts2.length);
  for (let i = 0; i < maxLen; i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;
    if (p1 > p2) return 1;
    if (p1 < p2) return -1;
  }
  return 0;
}

function detectApiBase() {
  const isCapacitor = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  if (isCapacitor) {
    const saved = localStorage.getItem('ai_kb_server_url');
    if (saved) return saved;
    return 'https://ai-knowledge-base-drro.onrender.com';
  }
  return '';
}

let API_BASE = detectApiBase();

function apiUrl(path) {
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function safeFetch(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

let currentPath = 'INDEX.md';
let currentContent = '';
let isDirty = false;
let treeData = [];
let serverInfo = null;
let currentViewMode = 'split';

// DOM Elements
const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
const fileTreeContainer = document.getElementById('fileTreeContainer');
const fileEditor = document.getElementById('fileEditor');
const previewContent = document.getElementById('previewContent');
const currentFileName = document.getElementById('currentFileName');
const breadcrumbArea = document.getElementById('breadcrumbArea');
const saveIndicator = document.getElementById('saveIndicator');
const btnSaveFile = document.getElementById('btnSaveFile');
const searchInput = document.getElementById('searchInput');
const editorPane = document.getElementById('editorPane');
const previewPane = document.getElementById('previewPane');

// Toast helper
function showToast(msg, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${type === 'success' ? '✅' : '⚠️'}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// 1. Initialize Server Status & QR Info
async function initStatus() {
  try {
    const res = await safeFetch(apiUrl('/api/status'));
    const data = await res.json();
    serverInfo = data;
    const badgeIp = document.getElementById('badgeIp');
    if (badgeIp) badgeIp.textContent = data.primaryIp || '云端已就绪';
    const qrImg = document.getElementById('qrCodeImg');
    if (qrImg) qrImg.src = data.qrCodeDataUrl;
    const qrText = document.getElementById('qrUrlText');
    if (qrText) qrText.textContent = data.mobileUrl;
  } catch (err) {
    console.warn('Failed to fetch status:', err.message);
  }
}

// 2. Render Tree
function renderTreeNode(node, query = '') {
  if (node.type === 'directory') {
    const wrapper = document.createElement('div');
    wrapper.className = 'tree-node';

    const titleEl = document.createElement('div');
    titleEl.className = 'tree-folder-title';
    titleEl.innerHTML = `
      <span class="folder-arrow expanded">▶</span>
      <span>📁</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${node.name}</span>
    `;

    const childrenContainer = document.createElement('div');
    childrenContainer.className = 'tree-children';
    childrenContainer.style.paddingLeft = '14px';

    let hasMatch = false;
    for (const child of node.children) {
      const childEl = renderTreeNode(child, query);
      if (childEl) {
        childrenContainer.appendChild(childEl);
        hasMatch = true;
      }
    }

    if (query && !hasMatch && !node.name.toLowerCase().includes(query.toLowerCase())) {
      return null;
    }

    titleEl.onclick = () => {
      const arrow = titleEl.querySelector('.folder-arrow');
      const isHidden = childrenContainer.style.display === 'none';
      childrenContainer.style.display = isHidden ? 'block' : 'none';
      if (arrow) arrow.classList.toggle('expanded', isHidden);
    };

    wrapper.appendChild(titleEl);
    wrapper.appendChild(childrenContainer);
    return wrapper;
  } else {
    // File
    if (query && !node.name.toLowerCase().includes(query.toLowerCase())) {
      return null;
    }

    const itemEl = document.createElement('div');
    itemEl.className = `tree-file-item ${node.relPath === currentPath ? 'active' : ''}`;
    
    let icon = '📄';
    if (node.ext === '.pdf') icon = '📕';
    else if (['.png', '.jpg', '.jpeg', '.svg'].includes(node.ext)) icon = '🖼️';
    else if (['.py', '.js', '.sh'].includes(node.ext)) icon = '💻';

    itemEl.innerHTML = `
      <div class="file-name-group">
        <span>${icon}</span>
        <span title="${node.name}">${node.name}</span>
      </div>
      <span class="file-ext-badge">${node.ext.replace('.', '')}</span>
    `;

    itemEl.onclick = () => {
      loadFile(node.relPath);
      closeMobileSidebar();
    };

    return itemEl;
  }
}

async function loadTree(query = '') {
  try {
    const res = await safeFetch(apiUrl('/api/tree'));
    const data = await res.json();
    if (data.success) {
      treeData = data.tree;
      if (fileTreeContainer) {
        fileTreeContainer.innerHTML = '';
        for (const item of treeData) {
          const el = renderTreeNode(item, query);
          if (el) fileTreeContainer.appendChild(el);
        }
      }
    }
  } catch (err) {
    console.warn('Failed to load tree:', err.message);
  }
}

// 3. Load & Render File
async function loadFile(relPath) {
  if (isDirty) {
    if (!confirm('当前文档有未保存的修改，确定要切换吗？')) return;
  }

  try {
    const res = await safeFetch(apiUrl(`/api/file?path=${encodeURIComponent(relPath)}`));
    const data = await res.json();
    if (!data.success) {
      showToast(data.error || '无法读取文件', 'error');
      return;
    }

    currentPath = relPath;
    if (currentFileName) currentFileName.textContent = data.name;
    if (breadcrumbArea) breadcrumbArea.innerHTML = `<span>知识库</span> <span>/</span> <span class="current">${relPath}</span>`;

    // Highlight active in tree
    document.querySelectorAll('.tree-file-item').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tree-file-item').forEach(el => {
      if (el.textContent.includes(data.name)) el.classList.add('active');
    });

    if (data.binary) {
      if (fileEditor) {
        fileEditor.value = `[二进制/媒体文件]: ${data.name}\n路径: ${data.path}\n预览地址: ${data.url}`;
        fileEditor.disabled = true;
      }
      if (previewContent) {
        if (data.ext === '.pdf') {
          previewContent.innerHTML = `
            <h2>📕 PDF 文件预览</h2>
            <p>文件已存储在：<code>${data.path}</code></p>
            <iframe src="${data.url}" style="width:100%; height:600px; border:1px solid var(--border-color); border-radius:8px;"></iframe>
          `;
        } else {
          previewContent.innerHTML = `
            <h2>🖼️ 图片预览</h2>
            <p>相对引用路径：<code>../${data.path}</code></p>
            <img src="${data.url}" style="max-width:100%; border-radius:8px;" />
          `;
        }
      }
      isDirty = false;
      updateSaveIndicator();
      return;
    }

    if (fileEditor) {
      fileEditor.disabled = false;
      currentContent = data.content;
      fileEditor.value = currentContent;
    }
    isDirty = false;
    updateSaveIndicator();
    updatePreview();

    if (window.innerWidth <= 820) {
      setMobileView('preview');
    }
  } catch (err) {
    showToast('未能连接到知识库服务器', 'error');
    if (window.innerWidth <= 820) {
      setMobileView('preview');
      renderConnectionGuideCard();
    }
  }
}

function renderConnectionGuideCard() {
  if (!previewContent) return;
  previewContent.innerHTML = `
    <div style="text-align: center; padding: 24px 12px;">
      <div style="font-size: 50px; margin-bottom: 12px;">🔌</div>
      <h2 style="color: #f0f6fc; font-size: 19px; margin-bottom: 8px;">未连上电脑资料库</h2>
      <div style="background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 8px; padding: 12px; margin: 14px 0; text-align: left; font-size: 13px; color: #fca5a5; line-height: 1.6;">
        <b>⚠️ 当前尝试连接：</b><br>
        <code>${API_BASE || '未配置'}</code><br>
        <b>诊断提示：</b>请检查网络是否畅通，或确认服务地址是否正确。
      </div>
      <div style="background: rgba(255, 255, 255, 0.04); border-radius: 8px; padding: 14px; text-align: left; font-size: 13px; color: var(--text-muted); line-height: 1.7; margin-bottom: 20px;">
        <b>💡 云端公网连接：</b><br>
        我们已为您在云端部署了专属地址：<br>
        <code>https://ai-knowledge-base-drro.onrender.com</code><br>
        点击下方按钮保存此地址，手机在 5G 下也能全球直连！
      </div>
      <button class="btn-action primary" id="btnGuideRetry" style="width: 100%; justify-content: center; padding: 12px; font-size: 15px; margin-bottom: 10px;">
        🔄 使用云端地址重新连接
      </button>
      <button class="btn-action" id="btnGuideChangeIp" style="width: 100%; justify-content: center; padding: 10px; font-size: 13px;">
        ⚙️ 自定义输入服务器地址
      </button>
    </div>
  `;
  const btnRetry = document.getElementById('btnGuideRetry');
  if (btnRetry) {
    btnRetry.onclick = async () => {
      API_BASE = 'https://ai-knowledge-base-drro.onrender.com';
      localStorage.setItem('ai_kb_server_url', API_BASE);
      showToast('正在连接云端服务器...');
      await initStatus();
      await loadTree();
      await loadFile('INDEX.md');
    };
  }
  const btnChange = document.getElementById('btnGuideChangeIp');
  if (btnChange) {
    btnChange.onclick = openServerConfigModal;
  }
}

// 4. Update Markdown Preview
function updatePreview() {
  if (!fileEditor || !previewContent) return;
  const raw = fileEditor.value;
  const processed = raw.replace(/\.\.\/05_Assets_and_Images\//g, '/assets/');

  if (window.marked) {
    try {
      previewContent.innerHTML = window.marked.parse(processed);
    } catch (e) {
      previewContent.textContent = raw;
    }
  } else {
    previewContent.textContent = raw;
  }
}

// 5. Save File
async function saveFile() {
  if (!fileEditor || fileEditor.disabled) return;
  try {
    if (saveIndicator) saveIndicator.textContent = '保存中...';
    const res = await safeFetch(apiUrl('/api/file'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: currentPath,
        content: fileEditor.value
      })
    });
    const data = await res.json();
    if (data.success) {
      currentContent = fileEditor.value;
      isDirty = false;
      updateSaveIndicator();
      showToast('文件保存成功！INDEX.md 已同步更新');
      loadTree(searchInput ? searchInput.value : '');
    } else {
      showToast(data.error || '保存失败', 'error');
      if (saveIndicator) saveIndicator.textContent = '保存出错';
    }
  } catch (err) {
    showToast('网络错误，保存失败', 'error');
    if (saveIndicator) saveIndicator.textContent = '保存出错';
  }
}

function updateSaveIndicator() {
  if (!saveIndicator) return;
  if (isDirty) {
    saveIndicator.textContent = '● 有未保存改动';
    saveIndicator.style.color = 'var(--warning)';
  } else {
    saveIndicator.textContent = '已是最新';
    saveIndicator.style.color = 'var(--text-dim)';
  }
}

// 6. View Mode Switching
function setViewMode(mode) {
  currentViewMode = mode;
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  if (!editorPane || !previewPane) return;
  if (mode === 'edit') {
    editorPane.style.display = 'flex';
    previewPane.style.display = 'none';
  } else if (mode === 'preview') {
    editorPane.style.display = 'none';
    previewPane.style.display = 'block';
  } else {
    // split
    editorPane.style.display = 'flex';
    previewPane.style.display = 'block';
  }
}

// 7. Mobile Navigation
function setMobileView(view) {
  document.querySelectorAll('.mobile-nav-item').forEach(item => item.classList.remove('active'));
  if (editorPane) editorPane.classList.remove('mobile-active');
  if (previewPane) previewPane.classList.remove('mobile-hidden');

  if (view === 'tree') {
    const el = document.getElementById('mNavTree');
    if (el) el.classList.add('active');
    if (sidebar) sidebar.classList.add('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('open');
  } else if (view === 'edit') {
    const el = document.getElementById('mNavEdit');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    if (editorPane) editorPane.classList.add('mobile-active');
    if (previewPane) previewPane.classList.add('mobile-hidden');
  } else if (view === 'preview') {
    const el = document.getElementById('mNavPreview');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    updatePreview();
  } else if (view === 'ai') {
    const el = document.getElementById('mNavAi');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    openAiBridgeModal();
  } else if (view === 'setting') {
    const el = document.getElementById('mNavSetting');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    openServerConfigModal();
  }
}

function closeMobileSidebar() {
  if (sidebar) sidebar.classList.remove('open');
  if (sidebarBackdrop) sidebarBackdrop.classList.remove('open');
}

// 8. Editor Shortcuts & Toolbar
function insertAtCursor(before, after = '') {
  if (!fileEditor) return;
  const start = fileEditor.selectionStart;
  const end = fileEditor.selectionEnd;
  const text = fileEditor.value;
  const selected = text.substring(start, end);

  fileEditor.value = text.substring(0, start) + before + selected + after + text.substring(end);
  fileEditor.selectionStart = start + before.length;
  fileEditor.selectionEnd = start + before.length + selected.length;
  fileEditor.focus();
  isDirty = true;
  updateSaveIndicator();
  updatePreview();
}

function setupEditor() {
  if (!fileEditor) return;
  fileEditor.addEventListener('input', () => {
    isDirty = fileEditor.value !== currentContent;
    updateSaveIndicator();
    updatePreview();
  });

  fileEditor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor('  ');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveFile();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      insertAtCursor('**', '**');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      insertAtCursor('*', '*');
    }
  });

  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.onclick = () => {
      const cmd = btn.dataset.cmd;
      if (cmd === 'bold') insertAtCursor('**', '**');
      else if (cmd === 'italic') insertAtCursor('*', '*');
      else if (cmd === 'h1') insertAtCursor('# ');
      else if (cmd === 'h2') insertAtCursor('## ');
      else if (cmd === 'h3') insertAtCursor('### ');
      else if (cmd === 'quote') insertAtCursor('> ');
      else if (cmd === 'code') insertAtCursor('`', '`');
      else if (cmd === 'codeblock') insertAtCursor('```\n', '\n```');
      else if (cmd === 'table') insertAtCursor('\n| 列1 | 列2 |\n| :--- | :--- |\n| 内容1 | 内容2 |\n');
      else if (cmd === 'link') insertAtCursor('[链接文字](', ')');
      else if (cmd === 'image') openModal('uploadImgModal');
      else if (cmd === 'copy-rel') {
        const name = currentFileName ? currentFileName.textContent : '文档';
        navigator.clipboard.writeText(`[${name}](${currentPath})`);
        showToast('已复制文档相对路径引用');
      }
    };
  });

  fileEditor.addEventListener('dragover', (e) => e.preventDefault());
  fileEditor.addEventListener('drop', async (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        await uploadImageFile(file, file.name);
      }
    }
  });

  fileEditor.addEventListener('paste', async (e) => {
    if (e.clipboardData && e.clipboardData.items) {
      for (const item of e.clipboardData.items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await uploadImageFile(file, '剪贴板插图');
          }
        }
      }
    }
  });
}

// 9. Modals Management
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('open');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('open');
}

document.querySelectorAll('[data-close]').forEach(btn => {
  btn.onclick = () => closeModal(btn.dataset.close);
});

document.querySelectorAll('.modal-overlay').forEach(modal => {
  modal.onclick = (e) => {
    if (e.target === modal) closeModal(modal.id);
  };
});

// 10. AI Bridge Logic
function openAiBridgeModal() {
  const targetDocsInput = document.getElementById('aiTargetDocs');
  if (targetDocsInput) targetDocsInput.value = currentPath;
  openModal('aiBridgeModal');
}

function setupAiBridge() {
  const tabPackage = document.querySelector('[data-tab="tabPackage"]');
  const tabWriteback = document.querySelector('[data-tab="tabWriteback"]');
  const tabPackageContent = document.getElementById('tabPackageContent');
  const tabWritebackContent = document.getElementById('tabWritebackContent');
  const btnCopyAiContext = document.getElementById('btnCopyAiContext');
  const btnSaveAiDraft = document.getElementById('btnSaveAiDraft');
  const btnOverwriteCurrent = document.getElementById('btnOverwriteCurrent');

  if (tabPackage && tabWriteback) {
    tabPackage.onclick = () => {
      tabPackage.classList.add('active');
      tabWriteback.classList.remove('active');
      if (tabPackageContent) tabPackageContent.style.display = 'block';
      if (tabWritebackContent) tabWritebackContent.style.display = 'none';
      if (btnCopyAiContext) btnCopyAiContext.style.display = 'inline-block';
      if (btnSaveAiDraft) btnSaveAiDraft.style.display = 'none';
      if (btnOverwriteCurrent) btnOverwriteCurrent.style.display = 'none';
    };

    tabWriteback.onclick = () => {
      tabWriteback.classList.add('active');
      tabPackage.classList.remove('active');
      if (tabPackageContent) tabPackageContent.style.display = 'none';
      if (tabWritebackContent) tabWritebackContent.style.display = 'block';
      if (btnCopyAiContext) btnCopyAiContext.style.display = 'none';
      if (btnSaveAiDraft) btnSaveAiDraft.style.display = 'inline-block';
      if (btnOverwriteCurrent) btnOverwriteCurrent.style.display = 'inline-block';
    };
  }

  if (btnCopyAiContext) {
    btnCopyAiContext.onclick = async () => {
      try {
        const promptInput = document.getElementById('aiPromptCustom');
        const userPrompt = promptInput ? promptInput.value.trim() : '';
        const res = await safeFetch(apiUrl('/api/ai/package'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paths: [currentPath],
            userPrompt
          })
        });
        const data = await res.json();
        if (data.success) {
          await navigator.clipboard.writeText(data.context);
          showToast('已复制完整 Context！可直接粘贴进 DeepSeek/豆包等');
          closeModal('aiBridgeModal');
        } else {
          showToast('打包失败: ' + data.error, 'error');
        }
      } catch (err) {
        showToast('打包上下文失败', 'error');
      }
    };
  }

  async function handleWriteback(mode) {
    const respArea = document.getElementById('aiResponseText');
    const content = respArea ? respArea.value.trim() : '';
    if (!content) {
      showToast('请先粘贴 AI 回复的内容', 'error');
      return;
    }
    const titleInput = document.getElementById('aiDraftTitle');
    const title = (titleInput && titleInput.value.trim()) || 'AI回复草稿';
    const modelInput = document.getElementById('aiModelName');
    const aiModel = (modelInput && modelInput.value.trim()) || '外部AI助手';

    try {
      const res = await safeFetch(apiUrl('/api/ai/writeback'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          mode,
          targetPath: currentPath,
          title,
          aiModel
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(mode === 'overwrite' ? '已成功覆盖当前文档！' : `已存入草稿箱: ${data.savedPath}`);
        closeModal('aiBridgeModal');
        if (respArea) respArea.value = '';
        loadTree();
        if (mode === 'overwrite') {
          loadFile(currentPath);
        } else {
          loadFile(data.savedPath);
        }
      } else {
        showToast('入库失败: ' + data.error, 'error');
      }
    } catch (err) {
      showToast('回写入库网络异常', 'error');
    }
  }

  if (btnSaveAiDraft) btnSaveAiDraft.onclick = () => handleWriteback('draft');
  if (btnOverwriteCurrent) {
    btnOverwriteCurrent.onclick = () => {
      if (confirm(`确定要直接覆盖当前文档（${currentPath}）吗？建议重大改动先存为草稿。`)) {
        handleWriteback('overwrite');
      }
    };
  }
}

// 11. Image Upload Helper
async function uploadImageFile(file, desc = '', tags = '') {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('description', desc);
  formData.append('tags', tags);

  try {
    showToast('正在上传图片并登记索引...', 'success');
    const res = await safeFetch(apiUrl('/api/upload/image'), {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data.success) {
      insertAtCursor(`\n${data.markdownSnippet}\n`);
      showToast('图片上传成功并已插入光标处！');
      loadTree();
    } else {
      showToast(data.error || '图片上传失败', 'error');
    }
  } catch (err) {
    showToast('图片上传出错', 'error');
  }
}

// 12. Setup Modals & Buttons
function setupModals() {
  const btnNewDoc = document.getElementById('btnNewDoc');
  if (btnNewDoc) btnNewDoc.onclick = () => openModal('newDocModal');

  const btnConfirmCreateDoc = document.getElementById('btnConfirmCreateDoc');
  if (btnConfirmCreateDoc) {
    btnConfirmCreateDoc.onclick = async () => {
      const folderEl = document.getElementById('newDocFolder');
      const folder = folderEl ? folderEl.value : '01_Notes_and_Docs/projects';
      const fileInput = document.getElementById('newDocFilename');
      let filename = fileInput ? fileInput.value.trim() : '';
      if (!filename) {
        showToast('请输入文件名', 'error');
        return;
      }
      if (!filename.endsWith('.md')) filename += '.md';
      const relPath = `${folder}/${filename}`;

      try {
        const res = await safeFetch(apiUrl('/api/file'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: relPath,
            content: `# ${filename.replace('.md', '')}\n\n写下您的第一行内容...`
          })
        });
        const data = await res.json();
        if (data.success) {
          closeModal('newDocModal');
          if (fileInput) fileInput.value = '';
          showToast('新建文档成功！');
          await loadTree();
          loadFile(relPath);
        }
      } catch (e) {
        showToast('新建失败', 'error');
      }
    };
  }

  const btnUploadImg = document.getElementById('btnUploadImg');
  if (btnUploadImg) btnUploadImg.onclick = () => openModal('uploadImgModal');

  const btnConfirmUploadImg = document.getElementById('btnConfirmUploadImg');
  if (btnConfirmUploadImg) {
    btnConfirmUploadImg.onclick = async () => {
      const fileInput = document.getElementById('imageFileInput');
      if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        showToast('请选择要上传的图片', 'error');
        return;
      }
      const descInput = document.getElementById('imageDescInput');
      const desc = descInput ? descInput.value.trim() : '';
      const tagsInput = document.getElementById('imageTagsInput');
      const tags = tagsInput ? tagsInput.value.trim() : '';
      await uploadImageFile(fileInput.files[0], desc, tags);
      closeModal('uploadImgModal');
      fileInput.value = '';
      if (descInput) descInput.value = '';
    };
  }

  const btnUploadPdf = document.getElementById('btnUploadPdf');
  if (btnUploadPdf) btnUploadPdf.onclick = () => openModal('uploadPdfModal');

  const btnConfirmUploadPdf = document.getElementById('btnConfirmUploadPdf');
  if (btnConfirmUploadPdf) {
    btnConfirmUploadPdf.onclick = async () => {
      const fileInput = document.getElementById('pdfFileInput');
      if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        showToast('请选择 PDF 文件', 'error');
        return;
      }
      const formData = new FormData();
      formData.append('pdf', fileInput.files[0]);

      try {
        showToast('正在上传并自动解析 PDF 为纯文本 Markdown...', 'success');
        const res = await safeFetch(apiUrl('/api/upload/pdf'), {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (data.success) {
          showToast('PDF 自动提取成功！已生成对应 Markdown');
          closeModal('uploadPdfModal');
          fileInput.value = '';
          await loadTree();
          loadFile(data.parsedMdPath);
        } else {
          showToast(data.error || 'PDF 解析遇到问题', 'error');
        }
      } catch (err) {
        showToast('PDF 上传发生错误', 'error');
      }
    };
  }

  const btnServerStatus = document.getElementById('btnServerStatus');
  if (btnServerStatus) btnServerStatus.onclick = () => openModal('qrModal');
  const btnOpenQrModal = document.getElementById('btnOpenQrModal');
  if (btnOpenQrModal) btnOpenQrModal.onclick = () => openModal('qrModal');
  const qrCopyLink = document.getElementById('qrCopyLink');
  if (qrCopyLink) {
    qrCopyLink.onclick = () => {
      const qrUrl = document.getElementById('qrUrlText');
      if (qrUrl) navigator.clipboard.writeText(qrUrl.textContent);
      showToast('已复制手机访问地址');
    };
  }

  const btnOpenAiBridge = document.getElementById('btnOpenAiBridge');
  if (btnOpenAiBridge) btnOpenAiBridge.onclick = openAiBridgeModal;
  const btnTriggerAi = document.getElementById('btnTriggerAiForThis');
  if (btnTriggerAi) btnTriggerAi.onclick = openAiBridgeModal;

  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.onclick = () => setViewMode(btn.dataset.mode);
  });

  // Mobile Bottom Nav
  const mNavTree = document.getElementById('mNavTree');
  if (mNavTree) mNavTree.onclick = () => setMobileView('tree');
  const mNavEdit = document.getElementById('mNavEdit');
  if (mNavEdit) mNavEdit.onclick = () => setMobileView('edit');
  const mNavPreview = document.getElementById('mNavPreview');
  if (mNavPreview) mNavPreview.onclick = () => setMobileView('preview');
  const mNavAi = document.getElementById('mNavAi');
  if (mNavAi) mNavAi.onclick = () => setMobileView('ai');
  const mNavSetting = document.getElementById('mNavSetting');
  if (mNavSetting) mNavSetting.onclick = () => setMobileView('setting');
  if (sidebarBackdrop) sidebarBackdrop.onclick = closeMobileSidebar;

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      loadTree(searchInput.value.trim());
    });
  }

  if (btnSaveFile) btnSaveFile.onclick = saveFile;
}

// 13. Server Config Modal
function openServerConfigModal() {
  const input = document.getElementById('serverUrlInput');
  if (input) input.value = API_BASE || localStorage.getItem('ai_kb_server_url') || 'https://ai-knowledge-base-drro.onrender.com';
  const resultDiv = document.getElementById('serverConnTestResult');
  if (resultDiv) resultDiv.innerHTML = '';
  openModal('serverConfigModal');
}

function setupServerConfigModal() {
  const btnOpen = document.getElementById('btnOpenServerConfig');
  if (btnOpen) btnOpen.onclick = openServerConfigModal;

  const btnSave = document.getElementById('btnSaveServerConfig');
  const input = document.getElementById('serverUrlInput');
  const resultDiv = document.getElementById('serverConnTestResult');

  if (btnSave && input) {
    btnSave.onclick = async () => {
      let target = input.value.trim().replace(/\/+$/, '');
      if (!target) {
        showToast('请输入服务器地址', 'error');
        return;
      }
      if (!target.startsWith('http://') && !target.startsWith('https://')) {
        target = 'https://' + target;
      }

      if (resultDiv) resultDiv.innerHTML = `<span style="color: #60a5fa;">⏳ 正在测试连接 ${target}...</span>`;

      try {
        const testRes = await safeFetch(`${target}/api/status`, {}, 4000);
        const data = await testRes.json();
        if (data.status === 'ok') {
          if (resultDiv) resultDiv.innerHTML = `<span style="color: var(--success);">✅ 成功连接到资料库服务！</span>`;
          API_BASE = target;
          localStorage.setItem('ai_kb_server_url', target);
          showToast('服务器连接成功！');
          setTimeout(() => {
            closeModal('serverConfigModal');
            loadTree();
            loadFile('INDEX.md');
          }, 800);
        } else {
          if (resultDiv) resultDiv.innerHTML = `<span style="color: var(--danger);">❌ 服务器返回异常响应</span>`;
        }
      } catch (err) {
        if (resultDiv) {
          resultDiv.innerHTML = `
            <div style="color: var(--danger); line-height: 1.5;">
              ❌ 无法连接 (${err.message})<br>
              <span style="font-size:11px; color:var(--text-muted);">建议填写云端地址：https://ai-knowledge-base-drro.onrender.com</span>
            </div>
          `;
        }
      }
    };
  }
}

// 14. Auto Update Checker
let updateInfoCached = null;

async function checkForUpdates(manual = false) {
  const statusText = document.getElementById('updateCheckStatusText');
  if (manual && statusText) {
    statusText.textContent = '正在检测最新版本...';
  }

  try {
    const res = await safeFetch(apiUrl('/api/version'), {}, 5000);
    const data = await res.json();
    updateInfoCached = data;

    const hasNew = compareVersions(data.version, CURRENT_VERSION) > 0;

    if (statusText) {
      statusText.textContent = hasNew 
        ? `发现新版本 v${data.version}！可点击立即升级` 
        : `当前已是最新版本 (v${CURRENT_VERSION}) · 状态良好`;
    }

    if (hasNew || manual) {
      const tag = document.getElementById('updateNewVersionTag');
      if (tag) {
        tag.textContent = `v${data.version} ${hasNew ? '(有新版可更新 🚀)' : '(当前已是最新版)'}`;
      }
      const releaseEl = document.getElementById('updateReleaseDate');
      if (releaseEl) {
        releaseEl.textContent = `发布日期: ${data.releaseDate || '2026-11-20'}`;
      }
      const sizeEl = document.getElementById('updateApkSize');
      if (sizeEl) {
        sizeEl.textContent = `安装包大小: ${data.apkSize || '8.34 MB'}`;
      }

      const changelogList = document.getElementById('updateChangelogList');
      if (changelogList) {
        changelogList.innerHTML = (data.changelog || [])
          .map(item => `<li>${item}</li>`)
          .join('');
      }

      const guideEl = document.getElementById('updatePlatformGuide');
      const isCapacitor = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

      if (guideEl) {
        if (isCapacitor || isMobile) {
          guideEl.innerHTML = `📱 <b>检测到手机端运行环境</b>：<br>点击下方“立即更新”将直接下载最新 <code>AI_Knowledge_App.apk</code> 原生安装包并提示覆盖安装升级，个人数据与笔记完全保留！`;
        } else {
          guideEl.innerHTML = `💻 <b>检测到电脑端/桌面客户端环境</b>：<br>点击下方“立即更新”将自动清除本地 ServiceWorker 缓存并热重载至最新版本；若为服务端升级亦可从 GitHub 拉取最新提交。`;
        }
      }

      const btnUpdate = document.getElementById('btnPerformUpdate');
      if (btnUpdate) {
        btnUpdate.textContent = hasNew ? '🚀 立即升级更新' : '🔄 刷新重载客户端';
        btnUpdate.onclick = () => {
          if (isCapacitor || isMobile) {
            const downloadUrl = data.apkDownloadUrl.startsWith('http') 
              ? data.apkDownloadUrl 
              : apiUrl(data.apkDownloadUrl);
            showToast('正在调起最新 APK 安装包下载...');
            window.location.href = downloadUrl;
          } else {
            if ('caches' in window) {
              caches.keys().then(names => Promise.all(names.map(name => caches.delete(name))));
            }
            showToast('正在清理缓存并应用最新版本...');
            setTimeout(() => {
              window.location.reload(true);
            }, 600);
          }
        };
      }

      if (hasNew || manual) {
        openModal('updateModal');
      }
    }
  } catch (err) {
    console.warn('Update check failed:', err);
    if (manual) {
      showToast(`检查更新失败: ${err.message}`, 'error');
      if (statusText) statusText.textContent = `检测失败: 网络超时或服务未就绪`;
    }
  }
}

function setupUpdateListeners() {
  const badge = document.getElementById('appCurrentVersionBadge');
  if (badge) badge.textContent = `v${CURRENT_VERSION}`;

  const btnManual = document.getElementById('btnManualCheckUpdate');
  if (btnManual) {
    btnManual.onclick = () => checkForUpdates(true);
  }

  const btnSidebar = document.getElementById('btnSidebarCheckUpdate');
  if (btnSidebar) {
    btnSidebar.onclick = () => checkForUpdates(true);
  }
}

// App Entry
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.log('SW reg error:', err);
    });
  });
}

window.addEventListener('DOMContentLoaded', async () => {
  setupEditor();
  setupModals();
  setupAiBridge();
  setupServerConfigModal();
  setupUpdateListeners();
  if (window.innerWidth <= 820) {
    setMobileView('preview');
  }
  await initStatus();
  await loadTree();
  await loadFile('INDEX.md');

  // Silent automatic update check after 2.5s
  setTimeout(() => {
    checkForUpdates(false);
  }, 2500);
});
