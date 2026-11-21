$desktopPath = [Environment]::GetFolderPath("Desktop")
$targets = @(
    (Join-Path $desktopPath "AI 通用知识库.lnk"),
    "D:\桌面\AI 通用知识库.lnk",
    "D:\新建文件夹\启动 AI 通用知识库 (独立窗口).lnk"
)
$sh = New-Object -ComObject WScript.Shell
$exePath = "D:\新建文件夹\AI_Knowledge_Base.exe"

foreach ($item in $targets) {
    $parent = Split-Path $item -Parent
    if (Test-Path $parent) {
        $sc = $sh.CreateShortcut($item)
        $sc.TargetPath = $exePath
        $sc.Arguments = ""
        $sc.WorkingDirectory = "D:\新建文件夹"
        if (Test-Path "D:\新建文件夹\assets\app.ico") {
            $sc.IconLocation = "D:\新建文件夹\assets\app.ico,0"
        }
        $sc.Description = "AI 通用知识库 (官方桌面版)"
        $sc.Save()
        Write-Host "Updated shortcut: $item"
    }
}
