// AI Knowledge App Frontend Logic

// Auto-detect API base URL:
// - In Capacitor native app: use configured server or prompt user
// - In browser on same origin: use relative paths (empty string)
function detectApiBase() {
  const isCapacitor = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  if (isCapacitor) {
    const saved = localStorage.getItem('ai_kb_server_url');
    if (saved) return saved;
    // Default to the live Render cloud server URL
    return 'https://ai-knowledge-base-drro.onrender.com';
  }
  return '';
}

let API_BASE = detectApiBase();

function apiUrl(path) {
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function safeFetch(url, options = {}, timeoutMs = 3500) {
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
let currentViewMode = 'split'; // 'split', 'edit', 'preview'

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
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${type === 'success' ? '鉁? : '鈿狅笍'}</span><span>${msg}</span>`;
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
    if (badgeIp) badgeIp.textContent = data.primaryIp;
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
      <span class="folder-arrow expanded">鈻?/span>
      <span>馃搧</span>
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
      arrow.classList.toggle('expanded', isHidden);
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
    
    let icon = '馃搫';
    if (node.ext === '.pdf') icon = '馃摃';
    else if (['.png', '.jpg', '.jpeg', '.svg'].includes(node.ext)) icon = '馃柤锔?;
    else if (['.py', '.js', '.sh'].includes(node.ext)) icon = '馃捇';

    itemEl.innerHTML = `
      <div class="file-name-group">
        <span>${icon}</span>
        <span title="${node.name}">${node.name}</span>
      </div>
      <span class="file-ext-badge">${node.ext.replace('.', '')}</span>
    `;

    itemEl.onclick = () => {
      loadFile(node.relPath);
      // Close sidebar on mobile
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
      fileTreeContainer.innerHTML = '';
      for (const item of treeData) {
        const el = renderTreeNode(item, query);
        if (el) fileTreeContainer.appendChild(el);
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
    currentFileName.textContent = data.name;
    breadcrumbArea.innerHTML = `<span>鐭ヨ瘑搴?/span> <span>/</span> <span class="current">${relPath}</span>`;

    // Highlight active in tree
    document.querySelectorAll('.tree-file-item').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tree-file-item').forEach(el => {
      if (el.textContent.includes(data.name)) el.classList.add('active');
    });

    if (data.binary) {
      fileEditor.value = `[浜岃繘鍒?濯掍綋鏂囦欢]: ${data.name}\n璺緞: ${data.path}\n棰勮鍦板潃: ${data.url}`;
      fileEditor.disabled = true;
      if (data.ext === '.pdf') {
        previewContent.innerHTML = `
          <h2>馃摃 PDF 鏂囦欢棰勮</h2>
          <p>鏂囦欢宸插瓨鍌ㄥ湪锛?code>${data.path}</code></p>
          <iframe src="${data.url}" style="width:100%; height:600px; border:1px solid var(--border-color); border-radius:8px;"></iframe>
        `;
      } else {
        previewContent.innerHTML = `
          <h2>馃柤锔?鍥剧墖棰勮</h2>
          <p>鐩稿寮曠敤璺緞锛?code>../${data.path}</code></p>
          <img src="${data.url}" style="max-width:100%; border-radius:8px;" />
        `;
      }
      isDirty = false;
      updateSaveIndicator();
      return;
    }

    fileEditor.disabled = false;
    currentContent = data.content;
    fileEditor.value = currentContent;
    isDirty = false;
    updateSaveIndicator();
    updatePreview();

    // On mobile, auto switch to preview
    if (window.innerWidth <= 820) {
      setMobileView('preview');
    }
  } catch (err) {
    showToast('连接电脑资料库超时，请检查网络', 'error');
    if (window.innerWidth <= 820) {
      setMobileView('preview');
      previewContent.innerHTML = `
        <div style="text-align: center; padding: 40px 16px;">
          <div style="font-size: 52px; margin-bottom: 16px;">🔌</div>
          <h3 style="color:#f0f6fc; margin-bottom: 8px;">未连接到电脑服务器</h3>
          <p style="color: var(--text-muted); font-size: 13px; line-height: 1.6; margin-bottom: 24px;">
            请确保手机已连接电脑热点或同一 Wi-Fi。<br>
            当前尝试连接：<code>${API_BASE || '未设置'}</code>
          </p>
          <button class="btn-action primary" id="btnRetryConnect" style="margin: 0 auto; padding: 12px 24px; font-size: 14px; justify-content: center;">
            ⚙️ 设置 / 重新连接电脑 IP
          </button>
        </div>
      `;
      const btnRetry = document.getElementById('btnRetryConnect');
      if (btnRetry) btnRetry.onclick = openServerConfigModal;
    }
  }
}

// 4. Update Markdown Preview
function updatePreview() {
  const raw = fileEditor.value;
  // Rewrite relative asset paths like ../05_Assets_and_Images/ to /assets/ so browser previews them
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
  if (fileEditor.disabled) return;
  try {
    saveIndicator.textContent = '淇濆瓨涓?..';
    const res = await fetch(apiUrl('/api/file'), {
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
      showToast('鏂囦欢淇濆瓨鎴愬姛锛両NDEX.md 宸插悓姝ユ洿鏂?);
      loadTree(searchInput.value);
    } else {
      showToast(data.error || '淇濆瓨澶辫触', 'error');
      saveIndicator.textContent = '淇濆瓨鍑洪敊';
    }
  } catch (err) {
    showToast('缃戠粶閿欒锛屼繚瀛樺け璐?, 'error');
    saveIndicator.textContent = '淇濆瓨鍑洪敊';
  }
}

function updateSaveIndicator() {
  if (isDirty) {
    saveIndicator.textContent = '鈼?鏈夋湭淇濆瓨鏀瑰姩';
    saveIndicator.style.color = 'var(--warning)';
  } else {
    saveIndicator.textContent = '宸叉槸鏈€鏂?;
    saveIndicator.style.color = 'var(--text-dim)';
  }
}

// 6. View Mode Switching
function setViewMode(mode) {
  currentViewMode = mode;
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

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
  editorPane.classList.remove('mobile-active');
  previewPane.classList.remove('mobile-hidden');

  if (view === 'tree') {
    const el = document.getElementById('mNavTree');
    if (el) el.classList.add('active');
    sidebar.classList.add('open');
    sidebarBackdrop.classList.add('open');
  } else if (view === 'edit') {
    const el = document.getElementById('mNavEdit');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    editorPane.classList.add('mobile-active');
    previewPane.classList.add('mobile-hidden');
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
  sidebar.classList.remove('open');
  sidebarBackdrop.classList.remove('open');
}

// 8. Editor Shortcuts & Toolbar
function insertAtCursor(before, after = '') {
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
  fileEditor.addEventListener('input', () => {
    isDirty = fileEditor.value !== currentContent;
    updateSaveIndicator();
    updatePreview();
  });

  // Tab key indent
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

  // Toolbar actions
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
      else if (cmd === 'table') insertAtCursor('\n| 鍒? | 鍒? |\n| :--- | :--- |\n| 鍐呭1 | 鍐呭2 |\n');
      else if (cmd === 'link') insertAtCursor('[閾炬帴鏂囧瓧](', ')');
      else if (cmd === 'image') openModal('uploadImgModal');
      else if (cmd === 'copy-rel') {
        navigator.clipboard.writeText(`[${currentFileName.textContent}](${currentPath})`);
        showToast('宸插鍒舵枃妗ｇ浉瀵硅矾寰勫紩鐢?);
      }
    };
  });

  // Drag and drop image upload right into editor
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

  // Paste image directly
  fileEditor.addEventListener('paste', async (e) => {
    if (e.clipboardData && e.clipboardData.items) {
      for (const item of e.clipboardData.items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await uploadImageFile(file, '鍓创鏉挎彃鍥?);
          }
        }
      }
    }
  });
}

// 9. Modals Management
function openModal(modalId) {
  document.getElementById(modalId).classList.add('open');
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.remove('open');
}

document.querySelectorAll('[data-close]').forEach(btn => {
  btn.onclick = () => closeModal(btn.dataset.close);
});

// Close modal on outside click
document.querySelectorAll('.modal-overlay').forEach(modal => {
  modal.onclick = (e) => {
    if (e.target === modal) closeModal(modal.id);
  };
});

// 10. AI Bridge Logic
function openAiBridgeModal() {
  document.getElementById('aiTargetDocs').value = currentPath;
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

  tabPackage.onclick = () => {
    tabPackage.classList.add('active');
    tabWriteback.classList.remove('active');
    tabPackageContent.style.display = 'block';
    tabWritebackContent.style.display = 'none';
    btnCopyAiContext.style.display = 'inline-block';
    btnSaveAiDraft.style.display = 'none';
    btnOverwriteCurrent.style.display = 'none';
  };

  tabWriteback.onclick = () => {
    tabWriteback.classList.add('active');
    tabPackage.classList.remove('active');
    tabPackageContent.style.display = 'none';
    tabWritebackContent.style.display = 'block';
    btnCopyAiContext.style.display = 'none';
    btnSaveAiDraft.style.display = 'inline-block';
    btnOverwriteCurrent.style.display = 'inline-block';
  };

  btnCopyAiContext.onclick = async () => {
    try {
      const userPrompt = document.getElementById('aiPromptCustom').value.trim();
      const res = await fetch(apiUrl('/api/ai/package'), {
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
        showToast('宸插鍒跺畬鏁?Context锛佸彲鐩存帴绮樿创杩?DeepSeek/璞嗗寘绛?);
        closeModal('aiBridgeModal');
      } else {
        showToast('鎵撳寘澶辫触: ' + data.error, 'error');
      }
    } catch (err) {
      showToast('鎵撳寘涓婁笅鏂囧け璐?, 'error');
    }
  };

  async function handleWriteback(mode) {
    const content = document.getElementById('aiResponseText').value.trim();
    if (!content) {
      showToast('璇峰厛绮樿创 AI 鍥炲鐨勫唴瀹?, 'error');
      return;
    }
    const title = document.getElementById('aiDraftTitle').value.trim() || 'AI鍥炲鑽夌';
    const aiModel = document.getElementById('aiModelName').value.trim() || '澶栭儴AI鍔╂墜';

    try {
      const res = await fetch(apiUrl('/api/ai/writeback'), {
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
        showToast(mode === 'overwrite' ? '宸叉垚鍔熻鐩栧綋鍓嶆枃妗ｏ紒' : `宸插瓨鍏ヨ崏绋跨: ${data.savedPath}`);
        closeModal('aiBridgeModal');
        document.getElementById('aiResponseText').value = '';
        loadTree();
        if (mode === 'overwrite') {
          loadFile(currentPath);
        } else {
          loadFile(data.savedPath);
        }
      } else {
        showToast('鍏ュ簱澶辫触: ' + data.error, 'error');
      }
    } catch (err) {
      showToast('鍥炲啓鍏ュ簱缃戠粶寮傚父', 'error');
    }
  }

  btnSaveAiDraft.onclick = () => handleWriteback('draft');
  btnOverwriteCurrent.onclick = () => {
    if (confirm(`纭畾瑕佺洿鎺ヨ鐩栧綋鍓嶆枃妗ｏ紙${currentPath}锛夊悧锛熷缓璁噸澶ф敼鍔ㄥ厛瀛樹负鑽夌銆俙)) {
      handleWriteback('overwrite');
    }
  };
}

// 11. Image Upload Helper
async function uploadImageFile(file, desc = '', tags = '') {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('description', desc);
  formData.append('tags', tags);

  try {
    showToast('姝ｅ湪涓婁紶鍥剧墖骞剁櫥璁扮储寮?..', 'success');
    const res = await fetch(apiUrl('/api/upload/image'), {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data.success) {
      insertAtCursor(`\n${data.markdownSnippet}\n`);
      showToast('鍥剧墖涓婁紶鎴愬姛骞跺凡鎻掑叆鍏夋爣澶勶紒');
      loadTree();
    } else {
      showToast(data.error || '鍥剧墖涓婁紶澶辫触', 'error');
    }
  } catch (err) {
    showToast('鍥剧墖涓婁紶鍑洪敊', 'error');
  }
}

// 12. Setup Other Modals & Buttons
function setupModals() {
  // New Document
  document.getElementById('btnNewDoc').onclick = () => openModal('newDocModal');
  document.getElementById('btnConfirmCreateDoc').onclick = async () => {
    const folder = document.getElementById('newDocFolder').value;
    let filename = document.getElementById('newDocFilename').value.trim();
    if (!filename) {
      showToast('璇疯緭鍏ユ枃浠跺悕', 'error');
      return;
    }
    if (!filename.endsWith('.md')) filename += '.md';
    const relPath = `${folder}/${filename}`;

    try {
      const res = await fetch(apiUrl('/api/file'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: relPath,
          content: `# ${filename.replace('.md', '')}\n\n鍐欎笅鎮ㄧ殑绗竴琛屽唴瀹?..`
        })
      });
      const data = await res.json();
      if (data.success) {
        closeModal('newDocModal');
        document.getElementById('newDocFilename').value = '';
        showToast('鏂板缓鏂囨。鎴愬姛锛?);
        await loadTree();
        loadFile(relPath);
      }
    } catch (e) {
      showToast('鏂板缓澶辫触', 'error');
    }
  };

  // Upload Image Modal
  document.getElementById('btnUploadImg').onclick = () => openModal('uploadImgModal');
  document.getElementById('btnConfirmUploadImg').onclick = async () => {
    const fileInput = document.getElementById('imageFileInput');
    if (!fileInput.files || fileInput.files.length === 0) {
      showToast('璇烽€夋嫨瑕佷笂浼犵殑鍥剧墖', 'error');
      return;
    }
    const desc = document.getElementById('imageDescInput').value.trim();
    const tags = document.getElementById('imageTagsInput').value.trim();
    await uploadImageFile(fileInput.files[0], desc, tags);
    closeModal('uploadImgModal');
    fileInput.value = '';
    document.getElementById('imageDescInput').value = '';
  };

  // Upload PDF Modal
  document.getElementById('btnUploadPdf').onclick = () => openModal('uploadPdfModal');
  document.getElementById('btnConfirmUploadPdf').onclick = async () => {
    const fileInput = document.getElementById('pdfFileInput');
    if (!fileInput.files || fileInput.files.length === 0) {
      showToast('璇烽€夋嫨 PDF 鏂囦欢', 'error');
      return;
    }
    const formData = new FormData();
    formData.append('pdf', fileInput.files[0]);

    try {
      showToast('姝ｅ湪涓婁紶骞惰嚜鍔ㄨВ鏋?PDF 涓虹函鏂囨湰 Markdown...', 'success');
      const res = await fetch(apiUrl('/api/upload/pdf'), {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        showToast('PDF 鑷姩鎻愬彇鎴愬姛锛佸凡鐢熸垚瀵瑰簲 Markdown');
        closeModal('uploadPdfModal');
        fileInput.value = '';
        await loadTree();
        loadFile(data.parsedMdPath);
      } else {
        showToast(data.error || 'PDF 瑙ｆ瀽閬囧埌闂', 'error');
      }
    } catch (err) {
      showToast('PDF 涓婁紶鍙戠敓閿欒', 'error');
    }
  };

  // QR Modal
  document.getElementById('btnServerStatus').onclick = () => openModal('qrModal');
  document.getElementById('btnOpenQrModal').onclick = () => openModal('qrModal');
  document.getElementById('qrCopyLink').onclick = () => {
    navigator.clipboard.writeText(document.getElementById('qrUrlText').textContent);
    showToast('宸插鍒舵墜鏈哄眬鍩熺綉璁块棶鍦板潃');
  };

  // Open AI Bridge
  document.getElementById('btnOpenAiBridge').onclick = openAiBridgeModal;
  document.getElementById('btnTriggerAiForThis').onclick = openAiBridgeModal;

  // View toggle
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
  sidebarBackdrop.onclick = closeMobileSidebar;

  // Install Guide & Trigger
  const btnInstallAppPrompt = document.getElementById('btnInstallAppPrompt');
  if (btnInstallAppPrompt) {
    btnInstallAppPrompt.onclick = () => openModal('installGuideModal');
  }
  const btnNativeInstallTrigger = document.getElementById('btnNativeInstallTrigger');
  if (btnNativeInstallTrigger) {
    btnNativeInstallTrigger.onclick = async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          showToast('搴旂敤姝ｅ湪瀹夎鍒版偍鐨勬闈紒');
        }
        deferredPrompt = null;
      } else {
        showToast('璇锋牴鎹笅鏂硅鏄庡湪鎵嬫満娴忚鍣ㄨ彍鍗曚腑閫夋嫨銆屾坊鍔犲埌涓诲睆骞曘€嶆垨銆屽畨瑁呭簲鐢ㄣ€?);
      }
    };
  }

  // Search filter
  searchInput.addEventListener('input', () => {
    loadTree(searchInput.value.trim());
  });

  // Save button
  btnSaveFile.onclick = saveFile;
}

// App Entry
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btnTrigger = document.getElementById('btnNativeInstallTrigger');
  if (btnTrigger) {
    btnTrigger.textContent = '鈿?妫€娴嬪埌鏀寔鐩存帴瀹夎锛岀珛鍗冲畨瑁?;
  }
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.log('SW reg error:', err);
    });
  });
}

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
        target = 'http://' + target;
      }

      resultDiv.innerHTML = `<span style="color: #60a5fa;">⏳ 正在测试连接 ${target}...</span>`;

      try {
        const testRes = await fetch(`${target}/api/status`, { signal: AbortSignal.timeout(4000) });
        const data = await testRes.json();
        if (data.status === 'ok') {
          resultDiv.innerHTML = `<span style="color: var(--success);">✅ 成功连接到电脑资料库！</span>`;
          API_BASE = target;
          localStorage.setItem('ai_kb_server_url', target);
          showToast('服务器连接成功！');
          setTimeout(() => {
            closeModal('serverConfigModal');
            loadTree();
            loadFile('INDEX.md');
          }, 800);
        } else {
          resultDiv.innerHTML = `<span style="color: var(--danger);">❌ 服务器响应异常: ${JSON.stringify(data)}</span>`;
        }
      } catch (err) {
        resultDiv.innerHTML = `
          <div style="color: var(--danger); line-height: 1.5;">
            ❌ 无法连接到电脑 (${err.message})<br>
            <span style="font-size:11px; color:var(--text-muted);">请确认：1. 电脑端服务已启动；2. 手机与电脑在同一 Wi-Fi 或热点。</span>
          </div>
        `;
      }
    };
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  setupEditor();
  setupModals();
  setupAiBridge();
  setupServerConfigModal();
  if (window.innerWidth <= 820) {
    setMobileView('preview');
  }
  await initStatus();
  await loadTree();
  await loadFile('INDEX.md');
});


