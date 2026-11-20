$desktopPath = [Environment]::GetFolderPath("Desktop")
$targets = @(
    (Join-Path $desktopPath "AI 通用知识库.lnk"),
    "D:\桌面\AI 通用知识库.lnk",
    "D:\新建文件夹\启动 AI 通用知识库 (独立窗口).lnk"
)
$sh = New-Object -ComObject WScript.Shell
foreach ($item in $targets) {
    $parent = Split-Path $item -Parent
    if (Test-Path $parent) {
        $sc = $sh.CreateShortcut($item)
        $sc.TargetPath = "C:\Windows\System32\wscript.exe"
        $sc.Arguments = '"D:\新建文件夹\launcher.vbs"'
        $sc.WorkingDirectory = "D:\新建文件夹"
        if (Test-Path "D:\新建文件夹\assets\app.ico") {
            $sc.IconLocation = "D:\新建文件夹\assets\app.ico,0"
        }
        $sc.Description = "AI 通用知识库 (独立桌面窗口)"
        $sc.Save()
        Write-Host "Updated shortcut: $item"
    }
}
