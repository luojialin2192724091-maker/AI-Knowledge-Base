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

        // 1. Check if server on port 3000 is active
        bool isRunning = false;
        try
        {
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:3000/api/status");
            request.Timeout = 600;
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

        // 2. If not running, start Node in background with CreateNoWindow = true
        if (!isRunning)
        {
            ProcessStartInfo nodeInfo = new ProcessStartInfo();
            nodeInfo.FileName = "node";
            nodeInfo.Arguments = "server/index.js";
            nodeInfo.WorkingDirectory = currentDir;
            nodeInfo.WindowStyle = ProcessWindowStyle.Hidden;
            nodeInfo.CreateNoWindow = true;
            nodeInfo.UseShellExecute = false;

            try
            {
                Process.Start(nodeInfo);
                Thread.Sleep(900);
            }
            catch
            {
            }
        }

        // 3. Launch Chrome or Edge in App Mode
        string chromePath = @"C:\Program Files\Google\Chrome\Application\chrome.exe";
        string edgePath = @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe";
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
