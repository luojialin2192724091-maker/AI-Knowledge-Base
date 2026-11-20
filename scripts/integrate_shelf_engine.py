# -*- coding: utf-8 -*-
import os
import re

app_js_path = os.path.join('public', 'app.js')

with open(app_js_path, 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Update safeFetch timeout and add offline local cache support
old_load_tree = '''async function loadTree(query = '') {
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
}'''

new_load_tree = '''async function loadTree(query = '') {
  // Offline-first: try loading cached tree immediately to eliminate loading lag
  const cachedTreeStr = localStorage.getItem('ai_kb_cached_tree');
  if (cachedTreeStr && (!treeData || treeData.length === 0)) {
    try {
      treeData = JSON.parse(cachedTreeStr);
      if (fileTreeContainer) {
        fileTreeContainer.innerHTML = '';
        for (const item of treeData) {
          const el = renderTreeNode(item, query);
          if (el) fileTreeContainer.appendChild(el);
        }
      }
      if (typeof refreshShelfWithTree === 'function') {
        refreshShelfWithTree();
      }
    } catch (e) {
      console.warn('Cached tree parse error:', e);
    }
  }

  try {
    const res = await safeFetch(apiUrl('/api/tree'), {}, 8000);
    const data = await res.json();
    if (data.success) {
      treeData = data.tree;
      localStorage.setItem('ai_kb_cached_tree', JSON.stringify(treeData));
      if (fileTreeContainer) {
        fileTreeContainer.innerHTML = '';
        for (const item of treeData) {
          const el = renderTreeNode(item, query);
          if (el) fileTreeContainer.appendChild(el);
        }
      }
      if (typeof refreshShelfWithTree === 'function') {
        refreshShelfWithTree();
      }
    }
  } catch (err) {
    console.warn('Failed to load tree from network:', err.message);
  }
}'''

# 2. Update loadFile for offline-first instant loading on INDEX.md
old_load_file_start = '''async function loadFile(relPath) {
  if (isDirty) {
    if (!confirm('当前文档有未保存的修改，确定要切换吗？')) return;
  }

  try {
    const res = await safeFetch(apiUrl(`/api/file?path=${encodeURIComponent(relPath)}`));'''

new_load_file_start = '''async function loadFile(relPath) {
  if (isDirty) {
    if (!confirm('当前文档有未保存的修改，确定要切换吗？')) return;
  }

  // Offline cache display for instant startup without waiting for Render spin-up
  const cachedDoc = localStorage.getItem(`ai_kb_doc_${relPath}`);
  if (cachedDoc && (!currentContent || currentPath !== relPath)) {
    currentPath = relPath;
    if (currentFileName) currentFileName.textContent = relPath.split('/').pop();
    if (breadcrumbArea) breadcrumbArea.innerHTML = `<span>知识库</span> <span>/</span> <span class="current">${relPath}</span>`;
    if (fileEditor) {
      fileEditor.disabled = false;
      fileEditor.value = cachedDoc;
      currentContent = cachedDoc;
    }
    updatePreview();
  }

  try {
    const res = await safeFetch(apiUrl(`/api/file?path=${encodeURIComponent(relPath)}`), {}, 10000);'''

# 3. Cache document content on successful fetch
old_cache_place = '''    if (fileEditor) {
      fileEditor.disabled = false;
      currentContent = data.content;
      fileEditor.value = currentContent;
    }'''

new_cache_place = '''    if (fileEditor) {
      fileEditor.disabled = false;
      currentContent = data.content;
      fileEditor.value = currentContent;
      try {
        localStorage.setItem(`ai_kb_doc_${relPath}`, data.content);
      } catch (e) {}
    }'''

# 4. Update setViewMode and setMobileView
old_set_view_mode = '''function setViewMode(mode) {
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
}'''

new_set_view_mode = '''function setViewMode(mode) {
  currentViewMode = mode;
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const workspaceContainer = document.querySelector('.workspace-container');
  const docSubbar = document.querySelector('.doc-subbar');
  const shelfWorkspace = document.getElementById('shelfWorkspace');

  if (mode === 'shelf') {
    if (workspaceContainer) workspaceContainer.style.display = 'none';
    if (docSubbar) docSubbar.style.display = 'none';
    if (shelfWorkspace) {
      shelfWorkspace.style.display = 'block';
      if (typeof activateShelfLoop === 'function') activateShelfLoop();
    }
    return;
  }

  if (shelfWorkspace) shelfWorkspace.style.display = 'none';
  if (workspaceContainer) workspaceContainer.style.display = 'flex';
  if (docSubbar) docSubbar.style.display = 'flex';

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
}'''

# Apply replacements
if old_load_tree in content:
    content = content.replace(old_load_tree, new_load_tree)
    print("Replaced loadTree")
else:
    print("loadTree pattern not matched")

if old_load_file_start in content:
    content = content.replace(old_load_file_start, new_load_file_start)
    print("Replaced loadFile start")
else:
    print("loadFile start pattern not matched")

if old_cache_place in content:
    content = content.replace(old_cache_place, new_cache_place)
    print("Replaced cache place")
else:
    print("cache place pattern not matched")

if old_set_view_mode in content:
    content = content.replace(old_set_view_mode, new_set_view_mode)
    print("Replaced setViewMode")
else:
    print("setViewMode pattern not matched")

# Update setMobileView for shelf
old_mobile_view_block = '''  } else if (view === 'preview') {
    const el = document.getElementById('mNavPreview');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    updatePreview();'''

new_mobile_view_block = '''  } else if (view === 'preview') {
    const el = document.getElementById('mNavPreview');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    setViewMode('preview');
    updatePreview();
  } else if (view === 'shelf') {
    const el = document.getElementById('mNavShelf');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    setViewMode('shelf');'''

if old_mobile_view_block in content:
    content = content.replace(old_mobile_view_block, new_mobile_view_block)
    print("Replaced mobile nav")
else:
    print("mobile nav pattern not matched")

with open(app_js_path, 'w', encoding='utf-8') as f:
    f.write(content)

print("Part 1 finished successfully!")
