# 💻 高频实用代码片段速查

## 1. Node.js 快速遍历目录
```javascript
import fs from 'fs';
import path from 'path';

export function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach(f => {
    let dirPath = path.join(dir, f);
    let isDirectory = fs.statSync(dirPath).isDirectory();
    isDirectory ? walkDir(dirPath, callback) : callback(path.join(dir, f));
  });
}
```

## 2. 现代 CSS 变量平滑切换
```css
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
```
