using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("GPT 娘（白紫水晶龙娘） 动态像素指针 一键安装器")]
[assembly: AssemblyDescription("GPT 娘（白紫水晶龙娘） 18枚 8帧动态像素鼠标指针 Windows 一键安装工具")]
[assembly: AssemblyProduct("GPT 娘（白紫水晶龙娘）动态像素指针")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace DragonCrystalInstaller
{
    internal static class NativeMethods
    {
        public const uint SPI_SETCURSORS = 0x0057;
        public const uint SPIF_UPDATEINIFILE = 0x01;
        public const uint SPIF_SENDCHANGE = 0x02;

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();
    }

    internal sealed class SizeCard : Panel
    {
        public int CursorSize { get; private set; }
        public string TitleText { get; private set; }
        public string DescText { get; private set; }
        public string BadgeText { get; private set; }
        private bool _selected;
        private bool _hover;

        public bool Selected
        {
            get { return _selected; }
            set { _selected = value; Invalidate(); }
        }

        public event EventHandler CardSelected;

        public SizeCard(int size, string title, string desc, string badge)
        {
            CursorSize = size;
            TitleText = title;
            DescText = desc;
            BadgeText = badge;
            DoubleBuffered = true;
            Cursor = Cursors.Hand;
            Height = 64;
            Margin = new Padding(0, 0, 0, 10);

            MouseEnter += (s, e) => { _hover = true; Invalidate(); };
            MouseLeave += (s, e) => { _hover = false; Invalidate(); };
            Click += (s, e) => { if (CardSelected != null) CardSelected(this, EventArgs.Empty); };
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            float s = Height / 64f;
            var rect = new Rectangle(1, 1, Width - 3, Height - 3);

            Color bg = _selected
                ? Color.FromArgb(46, 38, 86)
                : (_hover ? Color.FromArgb(35, 30, 66) : Color.FromArgb(27, 23, 52));
            Color border = _selected
                ? Color.FromArgb(182, 152, 255)
                : (_hover ? Color.FromArgb(116, 98, 184) : Color.FromArgb(62, 54, 108));

            using (var path = CreateRoundedRect(rect, Math.Max(6, (int)(11 * s))))
            using (var br = new SolidBrush(bg))
            using (var pen = new Pen(border, _selected ? 2f * s : 1f * s))
            {
                g.FillPath(br, path);
                g.DrawPath(pen, path);
            }

            // Radio circle
            int rSize = (int)(18 * s);
            var radioRect = new Rectangle((int)(16 * s), (Height - rSize) / 2, rSize, rSize);
            using (var pen = new Pen(_selected ? Color.FromArgb(184, 232, 255) : Color.FromArgb(120, 110, 170), 2f * s))
            {
                g.DrawEllipse(pen, radioRect);
            }
            if (_selected)
            {
                int inset = Math.Max(3, (int)(4 * s));
                using (var br = new SolidBrush(Color.FromArgb(184, 232, 255)))
                {
                    g.FillEllipse(br, radioRect.X + inset, radioRect.Y + inset, rSize - inset * 2, rSize - inset * 2);
                }
            }

            // Title & Description (Pixel-unit fonts scaled with card height so 100%-200% DPI never clips)
            using (var titleFont = new Font("Microsoft YaHei UI", 14f * s, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var descFont = new Font("Microsoft YaHei UI", 11.5f * s, FontStyle.Regular, GraphicsUnit.Pixel))
            using (var titleBrush = new SolidBrush(Color.FromArgb(245, 242, 255)))
            using (var descBrush = new SolidBrush(Color.FromArgb(174, 166, 214)))
            {
                g.DrawString(TitleText, titleFont, titleBrush, 46 * s, 11 * s);
                g.DrawString(DescText, descFont, descBrush, 46 * s, 36 * s);
            }

            // Optional badge pill on right
            if (!string.IsNullOrEmpty(BadgeText))
            {
                using (var badgeFont = new Font("Microsoft YaHei UI", 10.5f * s, FontStyle.Bold, GraphicsUnit.Pixel))
                {
                    var sz = g.MeasureString(BadgeText, badgeFont);
                    int bw = (int)Math.Ceiling(sz.Width) + (int)(14 * s);
                    int bh = (int)(22 * s);
                    var brect = new Rectangle(Width - bw - (int)(14 * s), (int)(11 * s), bw, bh);
                    using (var bpath = CreateRoundedRect(brect, Math.Max(6, (int)(10 * s))))
                    using (var bbr = new SolidBrush(_selected ? Color.FromArgb(134, 96, 236) : Color.FromArgb(56, 48, 102)))
                    using (var tbr = new SolidBrush(Color.FromArgb(242, 240, 255)))
                    {
                        g.FillPath(bbr, bpath);
                        g.DrawString(BadgeText, badgeFont, tbr, brect.X + 7 * s, brect.Y + 3 * s);
                    }
                }
            }
        }

        private static GraphicsPath CreateRoundedRect(Rectangle r, int radius)
        {
            int d = radius * 2;
            var path = new GraphicsPath();
            path.AddArc(r.X, r.Y, d, d, 180, 90);
            path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    internal sealed class CrystalButton : Button
    {
        public Color BaseColor { get; set; }
        public Color HoverColor { get; set; }
        public Color BorderColor { get; set; }
        private bool _hover;

        public CrystalButton()
        {
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            Cursor = Cursors.Hand;
            DoubleBuffered = true;
            MouseEnter += (s, e) => { _hover = true; Invalidate(); };
            MouseLeave += (s, e) => { _hover = false; Invalidate(); };
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : Color.FromArgb(18, 16, 36));
            var r = new Rectangle(1, 1, Width - 3, Height - 3);
            Color fill = Enabled ? (_hover ? HoverColor : BaseColor) : Color.FromArgb(46, 42, 72);
            using (var path = new GraphicsPath())
            {
                int d = 18;
                path.AddArc(r.X, r.Y, d, d, 180, 90);
                path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
                path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
                path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
                path.CloseFigure();
                using (var br = new SolidBrush(fill))
                using (var pen = new Pen(Enabled ? BorderColor : Color.FromArgb(72, 66, 104), 1.2f))
                {
                    g.FillPath(br, path);
                    g.DrawPath(pen, path);
                }
            }
            TextRenderer.DrawText(
                g, Text, Font, r,
                Enabled ? ForeColor : Color.FromArgb(130, 126, 160),
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
        }
    }

    internal sealed class MainForm : Form
    {
        private const string BundleResourceName = "cursors_bundle.zip";
        private static readonly string InstallRoot = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "DragonCrystal_PixelCursors");
        private static readonly string BackupFile = Path.Combine(InstallRoot, "backup_before_install.txt");

        // All 17 Windows system cursor registry names (order matches Windows Schemes string)
        private static readonly string[] SchemeOrder = new[]
        {
            "Arrow", "Help", "AppStarting", "Wait", "Crosshair", "IBeam", "NWPen", "No",
            "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW", "SizeAll", "UpArrow", "Hand", "Pin", "Person"
        };

        private static readonly Dictionary<string, string> RegToFile = new Dictionary<string, string>
        {
            { "Arrow",       "01_normal.ani" },
            { "Hand",        "02_link.ani" },
            { "Wait",        "03_busy.ani" },
            { "AppStarting", "04_working.ani" },
            { "Help",        "05_help.ani" },
            { "No",          "06_unavailable.ani" },
            { "IBeam",       "07_text.ani" },
            { "Crosshair",   "08_precision.ani" },
            { "NWPen",       "09_handwriting.ani" },
            { "SizeAll",     "10_move.ani" },
            { "SizeNS",      "11_resize_v.ani" },
            { "SizeWE",      "12_resize_h.ani" },
            { "SizeNWSE",    "13_resize_d1.ani" },
            { "SizeNESW",    "14_resize_d2.ani" },
            { "UpArrow",     "15_alternate.ani" },
            { "Pin",         "16_location.ani" },
            { "Person",      "17_person.ani" },
        };

        private readonly List<Bitmap> _previewFrames = new List<Bitmap>();
        private int _previewIdx = 0;
        private int _bgMode = 0; // 0=split, 1=light, 2=dark
        private int _selectedSize = 48;

        private PictureBox _previewBox;
        private Label _statusLabel;
        private SizeCard _card64;
        private SizeCard _card48;
        private SizeCard _card32;
        private CrystalButton _btnRestoreBackup;
        private Timer _animTimer;

        public MainForm()
        {
            SuspendLayout();
            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Text = "GPT 娘（白紫水晶龙娘）· 动态像素指针一键安装器";
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(540, 520);
            BackColor = Color.FromArgb(18, 16, 36);
            ForeColor = Color.FromArgb(242, 240, 255);
            Font = new Font("Microsoft YaHei UI", 9.5f);

            try
            {
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch { }

            LoadPreviewFrames();
            BuildUi();
            RefreshBackupButton();
            ResumeLayout(false);
            PerformLayout();

            _animTimer = new Timer { Interval = 140 };
            _animTimer.Tick += (s, e) =>
            {
                if (_previewFrames.Count > 0)
                {
                    _previewIdx = (_previewIdx + 1) % _previewFrames.Count;
                    _previewBox.Invalidate();
                }
            };
            _animTimer.Start();
        }

        private void LoadPreviewFrames()
        {
            using (var stream = OpenBundleStream())
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
            {
                for (int i = 0; i < 8; i++)
                {
                    var entry = zip.GetEntry("preview/f" + i + ".png");
                    if (entry == null) continue;
                    using (var es = entry.Open())
                    using (var ms = new MemoryStream())
                    {
                        es.CopyTo(ms);
                        ms.Position = 0;
                        _previewFrames.Add(new Bitmap(ms));
                    }
                }
            }
        }

        private void BuildUi()
        {
            // Header container
            var header = new Panel
            {
                Location = new Point(22, 18),
                Size = new Size(496, 114),
                BackColor = Color.FromArgb(28, 24, 56),
            };
            header.Paint += (s, e) =>
            {
                using (var pen = new Pen(Color.FromArgb(74, 64, 130), 1f))
                {
                    e.Graphics.DrawRectangle(pen, 0, 0, header.Width - 1, header.Height - 1);
                }
            };

            _previewBox = new PictureBox
            {
                Location = new Point(14, 13),
                Size = new Size(88, 88),
                Cursor = Cursors.Hand,
            };
            _previewBox.Paint += PreviewBox_Paint;
            _previewBox.Click += (s, e) => { _bgMode = (_bgMode + 1) % 3; _previewBox.Invalidate(); };
            var tip = new ToolTip();
            tip.SetToolTip(_previewBox, "点击切换浅/深/对半预览底色");
            header.Controls.Add(_previewBox);

            var lblTitle = new Label
            {
                Text = "✦ GPT 娘（白紫水晶龙娘）· 动态像素指针",
                Font = new Font("Microsoft YaHei UI", 12f, FontStyle.Bold),
                ForeColor = Color.FromArgb(232, 224, 255),
                Location = new Point(116, 17),
                AutoSize = true,
            };
            var lblSub1 = new Label
            {
                Text = "18 枚原生 8 帧动态光标 · 内置 64 / 48 / 32 三档高清包",
                Font = new Font("Microsoft YaHei UI", 9f),
                ForeColor = Color.FromArgb(182, 174, 226),
                Location = new Point(118, 48),
                AutoSize = true,
            };
            var lblSub2 = new Label
            {
                Text = "免管理员权限 · 免重启即时生效 · 首次安装自动备份原指针",
                Font = new Font("Microsoft YaHei UI", 8.5f),
                ForeColor = Color.FromArgb(156, 218, 248),
                Location = new Point(118, 74),
                AutoSize = true,
            };
            header.Controls.Add(lblTitle);
            header.Controls.Add(lblSub1);
            header.Controls.Add(lblSub2);
            Controls.Add(header);

            // Size section title
            var lblChoose = new Label
            {
                Text = "选择指针尺寸（可随时重新运行本工具无损切换）：",
                Font = new Font("Microsoft YaHei UI", 9.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(216, 208, 250),
                Location = new Point(22, 146),
                AutoSize = true,
            };
            Controls.Add(lblChoose);

            _card64 = new SizeCard(64, "64×64 精细高清版", "推荐 2K / 4K 高分屏，或喜欢更大更细腻的 Q 版龙娘造型", "2K / 4K 推荐");
            _card64.Location = new Point(22, 174);
            _card64.Width = 496;
            _card64.CardSelected += (s, e) => SelectSize(64);

            _card48 = new SizeCard(48, "48×48 精致均衡版", "推荐 1080P 日常办公与娱乐，清晰度与操作手感最佳平衡", "默认推荐");
            _card48.Location = new Point(22, 246);
            _card48.Width = 496;
            _card48.CardSelected += (s, e) => SelectSize(48);

            _card32 = new SizeCard(32, "32×32 经典小巧版", "贴近 Windows 系统默认指针尺寸，轻量紧凑不遮挡视野", "经典尺寸");
            _card32.Location = new Point(22, 318);
            _card32.Width = 496;
            _card32.CardSelected += (s, e) => SelectSize(32);

            Controls.Add(_card64);
            Controls.Add(_card48);
            Controls.Add(_card32);
            SelectSize(48);

            // Main Install button
            var btnInstall = new CrystalButton
            {
                Text = "✦  一键安装并立即生效",
                Location = new Point(22, 396),
                Size = new Size(496, 44),
                Font = new Font("Microsoft YaHei UI", 11f, FontStyle.Bold),
                ForeColor = Color.White,
                BaseColor = Color.FromArgb(124, 88, 228),
                HoverColor = Color.FromArgb(148, 112, 246),
                BorderColor = Color.FromArgb(196, 178, 255),
            };
            btnInstall.Click += (s, e) => InstallSelected();
            Controls.Add(btnInstall);

            // Secondary buttons row
            _btnRestoreBackup = new CrystalButton
            {
                Text = "↺ 还原安装前的旧指针",
                Location = new Point(22, 450),
                Size = new Size(192, 34),
                Font = new Font("Microsoft YaHei UI", 9f),
                ForeColor = Color.FromArgb(230, 224, 255),
                BaseColor = Color.FromArgb(40, 35, 76),
                HoverColor = Color.FromArgb(58, 50, 108),
                BorderColor = Color.FromArgb(98, 86, 164),
            };
            _btnRestoreBackup.Click += (s, e) => RestorePreviousBackup();
            Controls.Add(_btnRestoreBackup);

            var btnDefault = new CrystalButton
            {
                Text = "⟳ 恢复 Windows 默认",
                Location = new Point(224, 450),
                Size = new Size(172, 34),
                Font = new Font("Microsoft YaHei UI", 9f),
                ForeColor = Color.FromArgb(230, 224, 255),
                BaseColor = Color.FromArgb(40, 35, 76),
                HoverColor = Color.FromArgb(58, 50, 108),
                BorderColor = Color.FromArgb(98, 86, 164),
            };
            btnDefault.Click += (s, e) => RestoreWindowsDefault();
            Controls.Add(btnDefault);

            var btnCpl = new CrystalButton
            {
                Text = "⚙ 鼠标设置",
                Location = new Point(406, 450),
                Size = new Size(112, 34),
                Font = new Font("Microsoft YaHei UI", 9f),
                ForeColor = Color.FromArgb(198, 228, 255),
                BaseColor = Color.FromArgb(30, 28, 62),
                HoverColor = Color.FromArgb(48, 44, 92),
                BorderColor = Color.FromArgb(80, 74, 140),
            };
            btnCpl.Click += (s, e) =>
            {
                try { Process.Start("control.exe", "main.cpl,,1"); }
                catch (Exception ex) { SetStatus("无法打开系统鼠标设置：" + ex.Message, true); }
            };
            Controls.Add(btnCpl);

            _statusLabel = new Label
            {
                Text = "就绪：请选择尺寸后点击上方按钮安装（支持随时无损还原）",
                Font = new Font("Microsoft YaHei UI", 8.5f),
                ForeColor = Color.FromArgb(156, 150, 198),
                Location = new Point(22, 492),
                Size = new Size(496, 20),
            };
            Controls.Add(_statusLabel);
        }

        private void PreviewBox_Paint(object sender, PaintEventArgs e)
        {
            var g = e.Graphics;
            int w = _previewBox.Width;
            int h = _previewBox.Height;

            if (_bgMode == 0)
            {
                using (var b1 = new SolidBrush(Color.FromArgb(245, 246, 250)))
                using (var b2 = new SolidBrush(Color.FromArgb(25, 28, 42)))
                {
                    g.FillRectangle(b1, 0, 0, w / 2, h);
                    g.FillRectangle(b2, w / 2, 0, w - w / 2, h);
                }
            }
            else if (_bgMode == 1)
            {
                g.Clear(Color.FromArgb(245, 246, 250));
            }
            else
            {
                g.Clear(Color.FromArgb(25, 28, 42));
            }

            if (_previewFrames.Count > 0)
            {
                g.InterpolationMode = InterpolationMode.NearestNeighbor;
                g.PixelOffsetMode = PixelOffsetMode.Half;
                int pad = 12;
                g.DrawImage(_previewFrames[_previewIdx], new Rectangle(pad, pad, w - pad * 2, h - pad * 2));
            }

            using (var pen = new Pen(Color.FromArgb(110, 96, 180), 1f))
            {
                g.DrawRectangle(pen, 0, 0, w - 1, h - 1);
            }
        }

        private void SelectSize(int size)
        {
            _selectedSize = size;
            _card64.Selected = (size == 64);
            _card48.Selected = (size == 48);
            _card32.Selected = (size == 32);
        }

        private void SetStatus(string msg, bool isError = false)
        {
            _statusLabel.Text = msg;
            _statusLabel.ForeColor = isError
                ? Color.FromArgb(255, 138, 168)
                : Color.FromArgb(158, 236, 204);
        }

        private void RefreshBackupButton()
        {
            _btnRestoreBackup.Enabled = File.Exists(BackupFile);
        }

        private void EnsureOriginalBackup()
        {
            Directory.CreateDirectory(InstallRoot);
            if (File.Exists(BackupFile)) return;

            using (var key = Registry.CurrentUser.OpenSubKey(@"Control Panel\Cursors", false))
            {
                var sb = new StringBuilder();
                if (key != null)
                {
                    object defVal = key.GetValue("", "");
                    object srcVal = key.GetValue("Scheme Source", 0);
                    sb.AppendLine("__DEFAULT__=" + (defVal ?? ""));
                    sb.AppendLine("__SOURCE__=" + (srcVal ?? "0"));
                    foreach (var name in SchemeOrder)
                    {
                        var val = (key.GetValue(name, "") ?? "").ToString();
                        sb.AppendLine(name + "=" + val);
                    }
                }
                File.WriteAllText(BackupFile, sb.ToString(), Encoding.UTF8);
            }
        }

        private void InstallSelected()
        {
            try
            {
                EnsureOriginalBackup();
                string sizeTag = _selectedSize + "x" + _selectedSize;
                string targetDir = Path.Combine(InstallRoot, sizeTag);
                Directory.CreateDirectory(targetDir);

                string prefix = sizeTag + "/";
                int extracted = 0;
                using (var stream = OpenBundleStream())
                using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    foreach (var entry in zip.Entries)
                    {
                        if (!entry.FullName.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
                        if (string.IsNullOrEmpty(entry.Name)) continue;
                        string dest = Path.Combine(targetDir, entry.Name);
                        using (var es = entry.Open())
                        using (var fs = File.Create(dest))
                        {
                            es.CopyTo(fs);
                        }
                        extracted++;
                    }
                }

                if (extracted < 18)
                {
                    throw new InvalidOperationException("内置光标资源不完整（仅解出 " + extracted + " 枚）");
                }

                string schemeName = string.Format("GPT 娘（白紫水晶龙娘） ({0} Pixel)", sizeTag);
                using (var key = Registry.CurrentUser.CreateSubKey(@"Control Panel\Cursors"))
                {
                    key.SetValue("", schemeName, RegistryValueKind.String);
                    key.SetValue("Scheme Source", 1, RegistryValueKind.DWord);
                    foreach (var kv in RegToFile)
                    {
                        key.SetValue(kv.Key, Path.Combine(targetDir, kv.Value), RegistryValueKind.ExpandString);
                    }
                }

                var schemePaths = new List<string>();
                foreach (var regName in SchemeOrder)
                {
                    schemePaths.Add(Path.Combine(targetDir, RegToFile[regName]));
                }
                using (var schemesKey = Registry.CurrentUser.CreateSubKey(@"Control Panel\Cursors\Schemes"))
                {
                    schemesKey.SetValue(schemeName, string.Join(",", schemePaths.ToArray()), RegistryValueKind.ExpandString);
                }

                NativeMethods.SystemParametersInfo(
                    NativeMethods.SPI_SETCURSORS, 0, IntPtr.Zero,
                    NativeMethods.SPIF_UPDATEINIFILE | NativeMethods.SPIF_SENDCHANGE);

                RefreshBackupButton();
                SetStatus(string.Format("已成功安装并启用「{0}」，共 18 枚动态指针！", schemeName));
                MessageBox.Show(
                    string.Format("安装成功！\n\n已立即切换为「GPT 娘（白紫水晶龙娘） {0} 动态像素指针」。\n原始指针已安全备份，随时可打开本工具切换尺寸或一键还原。", sizeTag),
                    "✦ 安装完成",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                SetStatus("安装失败：" + ex.Message, true);
                MessageBox.Show("安装过程中发生错误：\n" + ex.Message, "安装失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void RestorePreviousBackup()
        {
            if (!File.Exists(BackupFile))
            {
                SetStatus("未找到历史备份记录。", true);
                return;
            }
            try
            {
                var lines = File.ReadAllLines(BackupFile, Encoding.UTF8);
                using (var key = Registry.CurrentUser.CreateSubKey(@"Control Panel\Cursors"))
                {
                    foreach (var line in lines)
                    {
                        int eq = line.IndexOf('=');
                        if (eq <= 0) continue;
                        string k = line.Substring(0, eq);
                        string v = line.Substring(eq + 1);
                        if (k == "__DEFAULT__")
                        {
                            key.SetValue("", v, RegistryValueKind.String);
                        }
                        else if (k == "__SOURCE__")
                        {
                            int src;
                            if (int.TryParse(v, out src)) key.SetValue("Scheme Source", src, RegistryValueKind.DWord);
                        }
                        else
                        {
                            key.SetValue(k, v, RegistryValueKind.ExpandString);
                        }
                    }
                }
                NativeMethods.SystemParametersInfo(
                    NativeMethods.SPI_SETCURSORS, 0, IntPtr.Zero,
                    NativeMethods.SPIF_UPDATEINIFILE | NativeMethods.SPIF_SENDCHANGE);

                SetStatus("已成功还原安装前的系统指针方案！");
                MessageBox.Show("已还原至安装前的旧指针方案并立即生效。", "✦ 还原完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                SetStatus("还原失败：" + ex.Message, true);
                MessageBox.Show("还原失败：\n" + ex.Message, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void RestoreWindowsDefault()
        {
            try
            {
                using (var key = Registry.CurrentUser.CreateSubKey(@"Control Panel\Cursors"))
                {
                    key.SetValue("", "", RegistryValueKind.String);
                    key.SetValue("Scheme Source", 0, RegistryValueKind.DWord);
                    foreach (var regName in SchemeOrder)
                    {
                        key.SetValue(regName, "", RegistryValueKind.ExpandString);
                    }
                }
                NativeMethods.SystemParametersInfo(
                    NativeMethods.SPI_SETCURSORS, 0, IntPtr.Zero,
                    NativeMethods.SPIF_UPDATEINIFILE | NativeMethods.SPIF_SENDCHANGE);

                SetStatus("已恢复 Windows 系统默认指针！");
                MessageBox.Show("已恢复为 Windows 系统默认鼠标指针并立即生效。", "✦ 已恢复默认", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                SetStatus("恢复默认失败：" + ex.Message, true);
                MessageBox.Show("恢复默认失败：\n" + ex.Message, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        internal static Stream OpenBundleStream()
        {
            var asm = Assembly.GetExecutingAssembly();
            var stream = asm.GetManifestResourceStream(BundleResourceName);
            if (stream == null)
            {
                throw new InvalidOperationException("Embedded resource missing: " + BundleResourceName);
            }
            return stream;
        }

        internal static int RunSelfTest()
        {
            try
            {
                int aniCount = 0;
                int previewCount = 0;
                using (var stream = OpenBundleStream())
                using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    foreach (var entry in zip.Entries)
                    {
                        if (entry.FullName.EndsWith(".ani", StringComparison.OrdinalIgnoreCase)) aniCount++;
                        else if (entry.FullName.StartsWith("preview/", StringComparison.OrdinalIgnoreCase)) previewCount++;
                    }
                }
                if (aniCount != 54 || previewCount != 8)
                {
                    Console.Error.WriteLine("SELF-TEST FAIL: aniCount=" + aniCount + ", previewCount=" + previewCount);
                    return 2;
                }
                Console.WriteLine("SELF-TEST OK: embedded 54 .ani + 8 preview PNG frames verified.");
                return 0;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("SELF-TEST EXCEPTION: " + ex);
                return 1;
            }
        }
    }

    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            if (args != null && args.Length > 0 && string.Equals(args[0], "--self-test", StringComparison.OrdinalIgnoreCase))
            {
                return MainForm.RunSelfTest();
            }
            try { NativeMethods.SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
            return 0;
        }
    }
}
