using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgoraZion.SentinelDesktop;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new MainWindow());
    }
}

internal sealed class MainWindow : Form
{
    private const string BaseUrl = "http://127.0.0.1:4173";
    private readonly WebView2 _browser = new() { Dock = DockStyle.Fill };
    private readonly Label _status = new()
    {
        AutoSize = true,
        Text = "STARTING LOCAL SENTINEL",
        ForeColor = Color.FromArgb(224, 188, 91),
        Font = new Font("Segoe UI", 8.5F, FontStyle.Bold)
    };
    private Process? _serverProcess;
    private string? _serverRoot;
    private static readonly object LogLock = new();

    public MainWindow()
    {
        Text = "SENTINEL PC — Agora Zion";
        MinimumSize = new Size(960, 640);
        Size = new Size(1440, 900);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(8, 13, 25);

        var header = new Panel { Dock = DockStyle.Top, Height = 42, BackColor = Color.FromArgb(12, 19, 34), Padding = new Padding(16, 0, 16, 0) };
        var brand = new Label
        {
            AutoSize = true, Dock = DockStyle.Left, Text = "◈  SENTINEL PC",
            ForeColor = Color.FromArgb(232, 203, 126), Font = new Font("Segoe UI", 10F, FontStyle.Bold),
            TextAlign = ContentAlignment.MiddleLeft
        };
        var statusPanel = new Panel { Dock = DockStyle.Right, Width = 240 };
        _status.Dock = DockStyle.Right;
        _status.TextAlign = ContentAlignment.MiddleRight;
        statusPanel.Controls.Add(_status);
        header.Controls.Add(statusPanel);
        header.Controls.Add(brand);

        var footer = new StatusStrip { BackColor = Color.FromArgb(12, 19, 34), ForeColor = Color.Silver, SizingGrip = false };
        footer.Items.Add(new ToolStripStatusLabel("LOCAL-ONLY SERVICE  •  127.0.0.1:4173"));
        footer.Items.Add(new ToolStripStatusLabel { Spring = true });
        footer.Items.Add(new ToolStripStatusLabel("WINDOWS 10 / 11"));
        Controls.Add(_browser);
        Controls.Add(footer);
        Controls.Add(header);
        Shown += async (_, _) => await StartAndLoadAsync();
        FormClosing += (_, _) => StopOwnedServer();
    }

    private async Task StartAndLoadAsync()
    {
        try
        {
            _serverRoot = FindServerRoot();
            await EnsureLocalServerAsync(_serverRoot);
            _status.Text = "LOCAL SERVICE READY";
            var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AgoraZion", "SentinelPC", "WebView2");
            Directory.CreateDirectory(profile);
            var environment = await CoreWebView2Environment.CreateAsync(null, profile);
            await _browser.EnsureCoreWebView2Async(environment);
            var settings = _browser.CoreWebView2.Settings;
            settings.AreDevToolsEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsZoomControlEnabled = false;
            _browser.CoreWebView2.NavigationStarting += (_, args) =>
            {
                if (!IsLocalUrl(args.Uri))
                {
                    args.Cancel = true;
                    OpenExternal(args.Uri);
                }
            };
            _browser.CoreWebView2.NewWindowRequested += (_, args) =>
            {
                args.Handled = true;
                OpenExternal(args.Uri);
            };
            _browser.Source = new Uri(BaseUrl);
        }
        catch (Exception error)
        {
            _status.Text = "STARTUP FAILED";
            MessageBox.Show(this,
                "SENTINEL PC could not start.\n\n" + error.Message +
                "\n\nCheck the bundled Node runtime (or Node.js 22+ on PATH), the WebView2 Evergreen Runtime and ~/.sentinel/logs.",
                "SENTINEL PC startup", MessageBoxButtons.OK, MessageBoxIcon.Error);
            BeginInvoke(new Action(Close));
        }
    }

    private static string FindServerRoot()
    {
        var packaged = Path.Combine(AppContext.BaseDirectory, "server");
        if (File.Exists(Path.Combine(packaged, "src", "server.js")) &&
            File.Exists(Path.Combine(packaged, "public", "index.html"))) return packaged;

        for (var current = new DirectoryInfo(AppContext.BaseDirectory); current != null; current = current.Parent)
        {
            if (File.Exists(Path.Combine(current.FullName, "src", "server.js")) &&
                File.Exists(Path.Combine(current.FullName, "public", "index.html"))) return current.FullName;
        }
        throw new DirectoryNotFoundException("The SENTINEL server files were not found beside the desktop app or in the source workspace.");
    }

    private static bool IsLocalUrl(string value)
    {
        return Uri.TryCreate(value, UriKind.Absolute, out var uri) &&
               uri.Scheme == Uri.UriSchemeHttp &&
               uri.Host == "127.0.0.1" &&
               uri.Port == 4173;
    }

    private static void OpenExternal(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri)) return;
        if (uri.Scheme is not ("https" or "http" or "mailto")) return;
        try { Process.Start(new ProcessStartInfo(uri.ToString()) { UseShellExecute = true }); } catch { }
    }

    private static string ResolveNodeExecutable()
    {
        var bundled = Path.Combine(AppContext.BaseDirectory, "runtime", "node.exe");
        return File.Exists(bundled) ? bundled : "node";
    }

    private async Task EnsureLocalServerAsync(string root)
    {
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
        if (await IsHealthyAsync(client)) return;

        var nodeExecutable = ResolveNodeExecutable();
        var versionInfo = new ProcessStartInfo(nodeExecutable, "--version")
        {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true
        };
        using (var version = Process.Start(versionInfo) ?? throw new InvalidOperationException("Could not start the bundled Node runtime; check the package or install Node.js 22+ on PATH."))
        {
            var text = (await version.StandardOutput.ReadToEndAsync()).Trim().TrimStart('v');
            await version.WaitForExitAsync();
            if (version.ExitCode != 0 || !Version.TryParse(text, out var parsed) || parsed.Major < 22)
                throw new InvalidOperationException("Node.js 22 or newer is required. Detected: " + text);
        }

        var start = new ProcessStartInfo(nodeExecutable, "src/server.js")
        {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true
        };
        start.Environment["HOST"] = "127.0.0.1";
        start.Environment["PORT"] = "4173";
        _serverProcess = new Process { StartInfo = start, EnableRaisingEvents = true };
        _serverProcess.OutputDataReceived += (_, e) => AppendLog(e.Data);
        _serverProcess.ErrorDataReceived += (_, e) => AppendLog(e.Data);
        if (!_serverProcess.Start()) throw new InvalidOperationException("Node.js could not be started.");
        _serverProcess.BeginOutputReadLine();
        _serverProcess.BeginErrorReadLine();

        for (var attempt = 0; attempt < 40; attempt++)
        {
            if (_serverProcess.HasExited) throw new InvalidOperationException("The local SENTINEL server exited during startup. Inspect ~/.sentinel/logs/desktop-server.log.");
            if (await IsHealthyAsync(client)) return;
            await Task.Delay(500);
        }
        StopOwnedServer();
        throw new TimeoutException("The local SENTINEL service did not become healthy within 20 seconds.");
    }

    private static async Task<bool> IsHealthyAsync(HttpClient client)
    {
        try
        {
            var body = await client.GetStringAsync(BaseUrl + "/api/health");
            return body.Contains("\"status\":\"ok\"", StringComparison.Ordinal);
        }
        catch { return false; }
    }

    private static void AppendLog(string? line)
    {
        if (string.IsNullOrWhiteSpace(line)) return;
        try
        {
            var directory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".sentinel", "logs");
            Directory.CreateDirectory(directory);
            lock (LogLock) File.AppendAllText(Path.Combine(directory, "desktop-server.log"), DateTimeOffset.Now.ToString("O") + " " + line + Environment.NewLine);
        }
        catch { }
    }

    private void StopOwnedServer()
    {
        try
        {
            if (_serverProcess is { HasExited: false })
            {
                _serverProcess.Kill(entireProcessTree: true);
                _serverProcess.WaitForExit(2500);
            }
        }
        catch { }
        finally
        {
            _serverProcess?.Dispose();
            _serverProcess = null;
        }
    }
}
