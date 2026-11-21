using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;

class Program
{
    [STAThread]
    static void Main()
    {
        string currentDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
        Directory.SetCurrentDirectory(currentDir);

        // 1. 检查 3000 端口服务健康状态探针
        bool isRunning = false;
        try
        {
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:3000/api/health");
            request.Timeout = 800;
            request.Method = "GET";
            using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
            {
                if (response.StatusCode == HttpStatusCode.OK)
                {
                    isRunning = true;
                }
            }
        }
        catch
        {
            isRunning = false;
        }

        // 2. 若未运行，在后台以完全静默模式启动 Node 服务（零黑框，CreateNoWindow = true）
        if (!isRunning)
        {
            string serverEntry = Path.Combine(currentDir, "server", "dist", "index.js");
            string serverArgs = File.Exists(serverEntry) ? "server/dist/index.js" : "server/index.js";

            ProcessStartInfo nodeInfo = new ProcessStartInfo();
            nodeInfo.FileName = "node";
            nodeInfo.Arguments = serverArgs;
            nodeInfo.WorkingDirectory = currentDir;
            nodeInfo.WindowStyle = ProcessWindowStyle.Hidden;
            nodeInfo.CreateNoWindow = true;
            nodeInfo.UseShellExecute = false;

            try
            {
                Process.Start(nodeInfo);
                // 等待服务就绪（最多轮询 3 秒）
                for (int i = 0; i < 15; i++)
                {
                    Thread.Sleep(200);
                    try
                    {
                        HttpWebRequest testReq = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:3000/api/health");
                        testReq.Timeout = 300;
                        using (HttpWebResponse res = (HttpWebResponse)testReq.GetResponse())
                        {
                            if (res.StatusCode == HttpStatusCode.OK) break;
                        }
                    }
                    catch { }
                }
            }
            catch
            {
            }
        }

        // 3. 以独立桌面 APP 模式打开 Chrome 或 Edge（无地址栏、无多余黑框、专属独立窗口）
        string chromePath = @"C:\Program Files\Google\Chrome\Application\chrome.exe";
        string edgePath = @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe";
        string edgePath64 = @"C:\Program Files\Microsoft\Edge\Application\msedge.exe";
        string appUrl = "http://127.0.0.1:3000";
        string appProfile = Path.Combine(currentDir, ".app_profile");

        ProcessStartInfo browserInfo = new ProcessStartInfo();
        browserInfo.UseShellExecute = true;

        if (File.Exists(chromePath))
        {
            browserInfo.FileName = chromePath;
            browserInfo.Arguments = string.Format("--app={0} --user-data-dir=\"{1}\" --disable-extensions", appUrl, appProfile);
        }
        else if (File.Exists(edgePath))
        {
            browserInfo.FileName = edgePath;
            browserInfo.Arguments = string.Format("--app={0} --user-data-dir=\"{1}\" --disable-extensions", appUrl, appProfile);
        }
        else if (File.Exists(edgePath64))
        {
            browserInfo.FileName = edgePath64;
            browserInfo.Arguments = string.Format("--app={0} --user-data-dir=\"{1}\" --disable-extensions", appUrl, appProfile);
        }
        else
        {
            browserInfo.FileName = appUrl;
        }

        try
        {
            Process.Start(browserInfo);
        }
        catch
        {
        }
    }
}
