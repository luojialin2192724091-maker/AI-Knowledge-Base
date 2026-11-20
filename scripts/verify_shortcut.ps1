$sh = New-Object -ComObject WScript.Shell
$sc = $sh.CreateShortcut('D:\桌面\AI 通用知识库.lnk')
[PSCustomObject]@{
    TargetPath = $sc.TargetPath
    Arguments = $sc.Arguments
    WorkingDirectory = $sc.WorkingDirectory
    IconLocation = $sc.IconLocation
} | Format-List
