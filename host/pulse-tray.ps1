# Codex Pulse — Atelier Windows System Tray Controller (Zero CMD Window, Single-Instance)
param(
  [switch]$NoLaunchCodex,
  [switch]$DesktopLaunch,
  [string]$ConfirmUpdate = '',
  [string]$PreviewShot = ''
)
$ErrorActionPreference = 'SilentlyContinue'
$manifestPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'package.json'
$manifest = Get-Content -LiteralPath $manifestPath -Encoding UTF8 -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
$script:pulseVer = [string]$manifest.version
$script:pulseDisplayVersion = [string]$manifest.displayVersion
$script:pulseReleaseId = [string]$manifest.releaseId
if (-not $script:pulseVer -or -not $script:pulseDisplayVersion -or -not $script:pulseReleaseId) { throw '安装包版本无效，请重新完整解压。' }

. (Join-Path $PSScriptRoot 'desktop-shortcut.ps1')

# Compile native Atelier GDI+ / Win11 DWM UI engine once into memory (60fps, zero flicker, Per-Monitor V2 DPI)
$atelierCSharp = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public static class PulseWin32 {
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr hIcon);
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);
  [DllImport("user32.dll")] public static extern bool ReleaseCapture();
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

  public static void EnableDpi() {
    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch {}
    try { SetProcessDPIAware(); } catch {}
  }

  public static void ApplyWin11Chrome(IntPtr hwnd, bool isLight, Color borderColor) {
    if (hwnd == IntPtr.Zero) return;
    try {
      int dark = isLight ? 0 : 1;
      DwmSetWindowAttribute(hwnd, 20, ref dark, sizeof(int));
    } catch {}
    try {
      int corner = 2; // DWMWCP_ROUND
      DwmSetWindowAttribute(hwnd, 33, ref corner, sizeof(int));
    } catch {}
    try {
      int colorRef = (borderColor.B << 16) | (borderColor.G << 8) | borderColor.R;
      DwmSetWindowAttribute(hwnd, 34, ref colorRef, sizeof(int));
    } catch {}
  }

  public static void DragMove(IntPtr hwnd) {
    try {
      ReleaseCapture();
      SendMessage(hwnd, 0xA1, new IntPtr(2), IntPtr.Zero);
    } catch {}
  }
}

public class PulsePalette {
  public bool IsLight;
  public Color Surface;
  public Color CardBg;
  public Color CardHoverBg;
  public Color CardBorder;
  public Color Border;
  public Color Specular;
  public Color HoverBg;
  public Color HoverBorder;
  public Color DangerHoverBg;
  public Color DangerText;
  public Color TextPrimary;
  public Color TextSecondary;
  public Color TextMuted;
  public Color TextDisabled;
  public Color Accent;
  public Color PinTop;
  public Color PinBottom;
  public Color KbdBg;
  public Color KbdBorder;
  public Color KbdText;
  public Color SepColor;
  public Color ToggleTrackOff;
  public Color ToggleTrackOn;
  public Color ToggleKnob;
  public Color Good;
  public Color Warn;
  public Color Crit;
  public Color MetricBg;
  public Color TrackBg;

  public static PulsePalette ForTheme(string theme, bool systemLight) {
    string t = (theme ?? "").ToLowerInvariant();
    bool light = (t == "paper" || t == "porcelain" || t == "glacier" || t == "celadon" || t == "linen" || t == "blossom" || t == "lavender" || t == "dawn") || ((string.IsNullOrEmpty(t) || t == "native") && systemLight);
    var p = new PulsePalette();
    p.IsLight = light;
    if (light) {
      p.Surface = Color.FromArgb(255, 248, 249, 251);
      p.CardBg = Color.FromArgb(255, 255, 255, 255);
      p.CardHoverBg = Color.FromArgb(255, 243, 245, 249);
      p.CardBorder = Color.FromArgb(255, 224, 228, 236);
      p.Border = Color.FromArgb(255, 212, 217, 226);
      p.Specular = Color.FromArgb(220, 255, 255, 255);
      p.HoverBg = Color.FromArgb(255, 236, 239, 245);
      p.HoverBorder = Color.FromArgb(255, 216, 221, 231);
      p.DangerHoverBg = Color.FromArgb(28, 190, 18, 60);
      p.DangerText = Color.FromArgb(255, 190, 18, 60);
      p.TextPrimary = Color.FromArgb(255, 24, 26, 32);
      p.TextSecondary = Color.FromArgb(255, 76, 82, 96);
      p.TextMuted = Color.FromArgb(255, 118, 125, 140);
      p.TextDisabled = Color.FromArgb(255, 168, 174, 186);
      p.Accent = Color.FromArgb(255, 59, 89, 152);
      p.PinTop = Color.FromArgb(255, 39, 39, 42);
      p.PinBottom = Color.FromArgb(255, 82, 82, 91);
      p.KbdBg = Color.FromArgb(255, 240, 242, 246);
      p.KbdBorder = Color.FromArgb(255, 214, 219, 228);
      p.KbdText = Color.FromArgb(255, 86, 92, 106);
      p.SepColor = Color.FromArgb(26, 24, 28, 40);
      p.ToggleTrackOff = Color.FromArgb(255, 212, 217, 226);
      p.ToggleTrackOn = Color.FromArgb(255, 44, 48, 58);
      p.ToggleKnob = Color.FromArgb(255, 255, 255, 255);
      p.Good = Color.FromArgb(255, 22, 152, 88);
      p.Warn = Color.FromArgb(255, 154, 107, 47);
      p.Crit = Color.FromArgb(255, 190, 18, 60);
      p.MetricBg = Color.FromArgb(255, 244, 246, 250);
      p.TrackBg = Color.FromArgb(255, 226, 230, 238);
      return p;
    }

    // Dark Atelier themes: Graphite (midnight default), Charcoal (obsidian), Dusk
    bool isWarm = (t == "obsidian" || t == "charcoal" || t == "amber");
    bool isDusk = (t == "dusk");

    p.Surface = isWarm ? Color.FromArgb(255, 20, 19, 18) : (isDusk ? Color.FromArgb(255, 20, 20, 27) : Color.FromArgb(255, 18, 19, 23));
    p.CardBg = isWarm ? Color.FromArgb(255, 27, 25, 23) : (isDusk ? Color.FromArgb(255, 27, 27, 36) : Color.FromArgb(255, 24, 26, 32));
    p.CardHoverBg = isWarm ? Color.FromArgb(255, 33, 30, 28) : (isDusk ? Color.FromArgb(255, 33, 33, 44) : Color.FromArgb(255, 30, 32, 40));
    p.CardBorder = isWarm ? Color.FromArgb(255, 48, 44, 39) : Color.FromArgb(255, 42, 45, 56);
    p.Border = isWarm ? Color.FromArgb(255, 52, 47, 42) : Color.FromArgb(255, 44, 48, 60);
    p.Specular = Color.FromArgb(34, 255, 255, 255);
    p.HoverBg = isWarm ? Color.FromArgb(255, 34, 31, 29) : Color.FromArgb(255, 30, 33, 41);
    p.HoverBorder = isWarm ? Color.FromArgb(255, 58, 52, 46) : Color.FromArgb(255, 50, 55, 68);
    p.DangerHoverBg = Color.FromArgb(40, 232, 125, 138);
    p.DangerText = Color.FromArgb(255, 238, 132, 146);
    p.TextPrimary = Color.FromArgb(255, 238, 240, 245);
    p.TextSecondary = Color.FromArgb(255, 186, 192, 206);
    p.TextMuted = Color.FromArgb(255, 126, 133, 148);
    p.TextDisabled = Color.FromArgb(255, 86, 92, 106);

    if (isWarm) {
      p.Accent = Color.FromArgb(255, 223, 193, 150);
      p.PinTop = Color.FromArgb(255, 235, 210, 172);
      p.PinBottom = Color.FromArgb(255, 200, 148, 94);
    } else if (isDusk) {
      p.Accent = Color.FromArgb(255, 178, 168, 224);
      p.PinTop = Color.FromArgb(255, 220, 212, 246);
      p.PinBottom = Color.FromArgb(255, 152, 142, 204);
    } else {
      p.Accent = Color.FromArgb(255, 154, 166, 204);
      p.PinTop = Color.FromArgb(255, 244, 244, 245);
      p.PinBottom = Color.FromArgb(255, 161, 161, 170);
    }

    p.KbdBg = isWarm ? Color.FromArgb(255, 38, 34, 30) : (isDusk ? Color.FromArgb(255, 30, 29, 40) : Color.FromArgb(255, 26, 28, 35));
    p.KbdBorder = isWarm ? Color.FromArgb(255, 72, 64, 56) : (isDusk ? Color.FromArgb(255, 62, 58, 82) : Color.FromArgb(255, 52, 56, 68));
    p.KbdText = isWarm ? Color.FromArgb(255, 192, 180, 164) : Color.FromArgb(255, 162, 169, 184);
    p.SepColor = isWarm ? Color.FromArgb(30, 235, 210, 172) : Color.FromArgb(28, 255, 255, 255);
    p.ToggleTrackOff = isWarm ? Color.FromArgb(255, 58, 52, 46) : Color.FromArgb(255, 48, 52, 64);
    p.ToggleTrackOn = isWarm ? Color.FromArgb(255, 196, 158, 106) : Color.FromArgb(255, 142, 156, 196);
    p.ToggleKnob = Color.FromArgb(255, 248, 250, 253);
    p.Good = Color.FromArgb(255, 86, 214, 146);
    p.Warn = Color.FromArgb(255, 223, 193, 150);
    p.Crit = Color.FromArgb(255, 232, 125, 138);
    p.MetricBg = isWarm ? Color.FromArgb(255, 21, 19, 17) : (isDusk ? Color.FromArgb(255, 20, 20, 28) : Color.FromArgb(255, 18, 20, 25));
    p.TrackBg = isWarm ? Color.FromArgb(255, 52, 46, 40) : (isDusk ? Color.FromArgb(255, 46, 44, 62) : Color.FromArgb(255, 40, 44, 54));
    return p;
  }
}

public static class PulseGfx {
  public static GraphicsPath RoundRect(RectangleF r, float radius) {
    float rad = Math.Max(0.5f, Math.Min(radius, Math.Min(r.Width, r.Height) * 0.5f));
    float d = rad * 2f;
    var p = new GraphicsPath();
    p.AddArc(r.X, r.Y, d, d, 180, 90);
    p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
    p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
    p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
    p.CloseFigure();
    return p;
  }

  public static Bitmap CreateTrayIconBitmap(int size, string state) {
    var bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(bmp)) {
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.CompositingQuality = CompositingQuality.HighQuality;
      g.Clear(Color.Transparent);

      float pad = Math.Max(1.25f, size * 0.068f);
      var rect = new RectangleF(pad, pad, size - pad * 2f - 0.5f, size - pad * 2f - 0.5f);
      float rad = Math.Max(3.0f, rect.Width * 0.27f);

      bool isAttached = state == "attached";
      bool isWarn = state == "warning" || state == "no-debug-port";

      using (var shell = RoundRect(rect, rad)) {
        using (var bg = new LinearGradientBrush(rect, Color.FromArgb(255, 38, 42, 56), Color.FromArgb(255, 11, 13, 18), 135f)) {
          var cb = new ColorBlend();
          cb.Positions = new float[] { 0f, 0.48f, 1f };
          cb.Colors = new Color[] {
            Color.FromArgb(255, 38, 42, 56),
            Color.FromArgb(255, 20, 22, 30),
            Color.FromArgb(255, 11, 13, 18)
          };
          bg.InterpolationColors = cb;
          g.FillPath(bg, shell);
        }

        g.SetClip(shell);
        using (var spec = new LinearGradientBrush(
          new RectangleF(rect.X, rect.Y, rect.Width, rect.Height * 0.42f),
          Color.FromArgb(52, 255, 255, 255),
          Color.FromArgb(0, 255, 255, 255), 90f)) {
          g.FillRectangle(spec, rect.X, rect.Y, rect.Width, rect.Height * 0.36f);
        }
        g.ResetClip();

        float bw = Math.Max(1.05f, size / 22f);
        Color rimTop = isWarn ? Color.FromArgb(245, 234, 198, 138) : (isAttached ? Color.FromArgb(240, 214, 222, 240) : Color.FromArgb(195, 154, 162, 182));
        Color rimMid = isWarn ? Color.FromArgb(200, 178, 134, 78) : (isAttached ? Color.FromArgb(195, 128, 140, 172) : Color.FromArgb(150, 92, 98, 116));
        Color rimBot = isWarn ? Color.FromArgb(180, 92, 68, 40) : Color.FromArgb(200, 56, 62, 78);
        using (var rimBrush = new LinearGradientBrush(rect, rimTop, rimBot, 90f)) {
          var rcb = new ColorBlend();
          rcb.Positions = new float[] { 0f, 0.5f, 1f };
          rcb.Colors = new Color[] { rimTop, rimMid, rimBot };
          rimBrush.InterpolationColors = rcb;
          using (var pen = new Pen(rimBrush, bw)) {
            pen.Alignment = PenAlignment.Inset;
            g.DrawPath(pen, shell);
          }
        }
      }

      float tailEnd = size <= 18 ? 0.76f : 0.81f;
      var pts = new PointF[] {
        new PointF(size * 0.19f, size * 0.54f),
        new PointF(size * 0.33f, size * 0.54f),
        new PointF(size * 0.425f, size * 0.26f),
        new PointF(size * 0.545f, size * 0.745f),
        new PointF(size * 0.645f, size * 0.43f),
        new PointF(size * tailEnd, size * 0.54f)
      };
      float coreW = Math.Max(1.45f, size / 13.5f);
      Color glowC = isWarn ? Color.FromArgb(88, 223, 193, 150) : (isAttached ? Color.FromArgb(92, 154, 172, 224) : Color.FromArgb(50, 148, 156, 178));
      Color coreC = isWarn ? Color.FromArgb(255, 255, 241, 214) : (isAttached ? Color.FromArgb(255, 246, 248, 253) : Color.FromArgb(228, 186, 194, 212));

      using (var glowPen = new Pen(glowC, coreW * 2.25f)) {
        glowPen.StartCap = LineCap.Round; glowPen.EndCap = LineCap.Round; glowPen.LineJoin = LineJoin.Round;
        g.DrawLines(glowPen, pts);
      }
      using (var corePen = new Pen(coreC, coreW)) {
        corePen.StartCap = LineCap.Round; corePen.EndCap = LineCap.Round; corePen.LineJoin = LineJoin.Round;
        g.DrawLines(corePen, pts);
      }

      if (isAttached || isWarn) {
        float dotR = Math.Max(2.15f, size * 0.145f);
        float cx = size * 0.80f;
        float cy = size * 0.80f;
        float cutR = dotR + Math.Max(1.05f, size * 0.055f);
        using (var cutBrush = new SolidBrush(Color.FromArgb(255, 13, 15, 21))) {
          g.FillEllipse(cutBrush, cx - cutR, cy - cutR, cutR * 2f, cutR * 2f);
        }
        Color dotC = isWarn ? Color.FromArgb(255, 232, 182, 104) : Color.FromArgb(255, 86, 214, 146);
        using (var dotBrush = new SolidBrush(dotC)) {
          g.FillEllipse(dotBrush, cx - dotR, cy - dotR, dotR * 2f, dotR * 2f);
        }
        if (size >= 24) {
          float hiR = dotR * 0.32f;
          using (var hiBrush = new SolidBrush(Color.FromArgb(135, 255, 255, 255))) {
            g.FillEllipse(hiBrush, cx - dotR * 0.52f, cy - dotR * 0.54f, hiR * 2f, hiR * 2f);
          }
        }
      }
    }
    return bmp;
  }

  public static Icon CreateTrayIcon(int size, string state, out IntPtr hIconOut) {
    using (var bmp = CreateTrayIconBitmap(size, state)) {
      hIconOut = bmp.GetHicon();
      return Icon.FromHandle(hIconOut);
    }
  }

  // Unified 1.5px monochrome linear vector icons matching Codex Pulse 55-SVG set
  public static void DrawLinearIcon(Graphics g, string key, RectangleF box, Color color, float scale) {
    if (string.IsNullOrEmpty(key)) return;
    float x = box.X, y = box.Y, w = box.Width, h = box.Height;
    float sw = Math.Max(1.2f, 1.45f * scale);
    using (var pen = new Pen(color, sw)) {
      pen.StartCap = LineCap.Round;
      pen.EndCap = LineCap.Round;
      pen.LineJoin = LineJoin.Round;

      if (key == "sparkle") {
        // 4-point Pulse Atelier star
        var pts = new PointF[] {
          new PointF(x + w * 0.50f, y + h * 0.10f),
          new PointF(x + w * 0.61f, y + h * 0.39f),
          new PointF(x + w * 0.90f, y + h * 0.50f),
          new PointF(x + w * 0.61f, y + h * 0.61f),
          new PointF(x + w * 0.50f, y + h * 0.90f),
          new PointF(x + w * 0.39f, y + h * 0.61f),
          new PointF(x + w * 0.10f, y + h * 0.50f),
          new PointF(x + w * 0.39f, y + h * 0.39f)
        };
        g.DrawPolygon(pen, pts);
      } else if (key == "cat") {
        // Minimal cat silhouette head
        var pts = new PointF[] {
          new PointF(x + w * 0.20f, y + h * 0.44f),
          new PointF(x + w * 0.20f, y + h * 0.18f),
          new PointF(x + w * 0.40f, y + h * 0.32f),
          new PointF(x + w * 0.60f, y + h * 0.32f),
          new PointF(x + w * 0.80f, y + h * 0.18f),
          new PointF(x + w * 0.80f, y + h * 0.44f),
          new PointF(x + w * 0.78f, y + h * 0.72f),
          new PointF(x + w * 0.62f, y + h * 0.84f),
          new PointF(x + w * 0.38f, y + h * 0.84f),
          new PointF(x + w * 0.22f, y + h * 0.72f)
        };
        g.DrawPolygon(pen, pts);
        using (var br = new SolidBrush(color)) {
          float er = Math.Max(1.0f, w * 0.065f);
          g.FillEllipse(br, x + w * 0.37f - er, y + h * 0.56f - er, er * 2f, er * 2f);
          g.FillEllipse(br, x + w * 0.63f - er, y + h * 0.56f - er, er * 2f, er * 2f);
        }
      } else if (key == "optics") {
        // Inline/Floating bar layout frame
        using (var rr = RoundRect(new RectangleF(x + w * 0.12f, y + h * 0.20f, w * 0.76f, h * 0.60f), w * 0.14f)) {
          g.DrawPath(pen, rr);
        }
        g.DrawLine(pen, x + w * 0.25f, y + h * 0.62f, x + w * 0.75f, y + h * 0.62f);
        using (var br = new SolidBrush(color)) {
          float dr = Math.Max(1.0f, w * 0.06f);
          g.FillEllipse(br, x + w * 0.30f - dr, y + h * 0.40f - dr, dr * 2f, dr * 2f);
        }
      } else if (key == "refresh") {
        // Precision circular sync arc + arrow
        var arcR = new RectangleF(x + w * 0.16f, y + h * 0.16f, w * 0.68f, h * 0.68f);
        g.DrawArc(pen, arcR, -55, 275);
        g.DrawLine(pen, x + w * 0.68f, y + h * 0.14f, x + w * 0.79f, y + h * 0.31f);
        g.DrawLine(pen, x + w * 0.82f, y + h * 0.17f, x + w * 0.79f, y + h * 0.31f);
      } else if (key == "plug") {
        // Hot-attach lightning/link bolt
        var pts = new PointF[] {
          new PointF(x + w * 0.56f, y + h * 0.12f),
          new PointF(x + w * 0.24f, y + h * 0.54f),
          new PointF(x + w * 0.50f, y + h * 0.54f),
          new PointF(x + w * 0.44f, y + h * 0.88f),
          new PointF(x + w * 0.76f, y + h * 0.46f),
          new PointF(x + w * 0.50f, y + h * 0.46f)
        };
        g.DrawPolygon(pen, pts);
      } else if (key == "shortcut") {
        // Clean open-box + uniform-weight diagonal launch arrow
        var boxPts = new PointF[] {
          new PointF(x + w * 0.46f, y + h * 0.22f),
          new PointF(x + w * 0.18f, y + h * 0.22f),
          new PointF(x + w * 0.18f, y + h * 0.82f),
          new PointF(x + w * 0.78f, y + h * 0.82f),
          new PointF(x + w * 0.78f, y + h * 0.54f)
        };
        g.DrawLines(pen, boxPts);
        g.DrawLine(pen, x + w * 0.46f, y + h * 0.54f, x + w * 0.84f, y + h * 0.16f);
        g.DrawLine(pen, x + w * 0.60f, y + h * 0.16f, x + w * 0.84f, y + h * 0.16f);
        g.DrawLine(pen, x + w * 0.84f, y + h * 0.16f, x + w * 0.84f, y + h * 0.40f);
      } else if (key == "autostart") {
        // Sunrise / boot arc + vertical ray
        g.DrawLine(pen, x + w * 0.16f, y + h * 0.74f, x + w * 0.84f, y + h * 0.74f);
        g.DrawArc(pen, x + w * 0.26f, y + h * 0.46f, w * 0.48f, h * 0.48f, 180, 180);
        g.DrawLine(pen, x + w * 0.50f, y + h * 0.16f, x + w * 0.50f, y + h * 0.34f);
        g.DrawLine(pen, x + w * 0.24f, y + h * 0.30f, x + w * 0.34f, y + h * 0.40f);
        g.DrawLine(pen, x + w * 0.76f, y + h * 0.30f, x + w * 0.66f, y + h * 0.40f);
      } else if (key == "diag") {
        // Pulse waveform
        var pts = new PointF[] {
          new PointF(x + w * 0.10f, y + h * 0.54f),
          new PointF(x + w * 0.30f, y + h * 0.54f),
          new PointF(x + w * 0.42f, y + h * 0.22f),
          new PointF(x + w * 0.58f, y + h * 0.80f),
          new PointF(x + w * 0.70f, y + h * 0.42f),
          new PointF(x + w * 0.90f, y + h * 0.54f)
        };
        g.DrawLines(pen, pts);
      } else if (key == "folder") {
        var pts = new PointF[] {
          new PointF(x + w * 0.14f, y + h * 0.24f),
          new PointF(x + w * 0.42f, y + h * 0.24f),
          new PointF(x + w * 0.52f, y + h * 0.34f),
          new PointF(x + w * 0.86f, y + h * 0.34f),
          new PointF(x + w * 0.86f, y + h * 0.78f),
          new PointF(x + w * 0.14f, y + h * 0.78f)
        };
        g.DrawPolygon(pen, pts);
      } else if (key == "focus") {
        // 4 corner viewfinder brackets matching SVG focus icon
        g.DrawLines(pen, new PointF[] { new PointF(x + w * 0.36f, y + h * 0.16f), new PointF(x + w * 0.16f, y + h * 0.16f), new PointF(x + w * 0.16f, y + h * 0.36f) });
        g.DrawLines(pen, new PointF[] { new PointF(x + w * 0.64f, y + h * 0.16f), new PointF(x + w * 0.84f, y + h * 0.16f), new PointF(x + w * 0.84f, y + h * 0.36f) });
        g.DrawLines(pen, new PointF[] { new PointF(x + w * 0.16f, y + h * 0.64f), new PointF(x + w * 0.16f, y + h * 0.84f), new PointF(x + w * 0.36f, y + h * 0.84f) });
        g.DrawLines(pen, new PointF[] { new PointF(x + w * 0.64f, y + h * 0.84f), new PointF(x + w * 0.84f, y + h * 0.84f), new PointF(x + w * 0.84f, y + h * 0.64f) });
      } else if (key == "power") {
        g.DrawArc(pen, x + w * 0.18f, y + h * 0.20f, w * 0.64f, h * 0.64f, -52, 284);
        g.DrawLine(pen, x + w * 0.50f, y + h * 0.12f, x + w * 0.50f, y + h * 0.48f);
      }
    }
  }
}

public class PulseMenuMeta {
  public string IconKey;
  public string ShortcutText;
  public bool IsPrimary;
  public bool IsToggle;
  public bool IsDanger;
  public PulseMenuMeta(string iconKey, string shortcut, bool primary, bool toggle, bool danger) {
    IconKey = iconKey; ShortcutText = shortcut; IsPrimary = primary; IsToggle = toggle; IsDanger = danger;
  }
}

public class PulseHeaderControl : Control {
  public PulsePalette Palette;
  public float ScaleFactor = 1.0f;
  public string Version = "";
  public string State = "waiting";
  public string StatusBadge = "待机中";
  public string TodayValue = "0";
  public string TodaySub = "今日用量";
  public string QuotaLabel = "周额度";
  public string QuotaValue = "—";
  public string QuotaSub = "";
  public int QuotaPct = -1;
  private bool _hovered = false;
  private Font _fBrand;
  private Font _fVer;
  private Font _fBadge;
  private Font _fLabel;
  private Font _fMetric;
  private Font _fSub;

  public event EventHandler HeaderClicked;

  public PulseHeaderControl(PulsePalette palette, float scale) {
    Palette = palette;
    ScaleFactor = Math.Max(1.0f, scale);
    SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
    BackColor = palette.Surface;
    Cursor = Cursors.Hand;
    RebuildFonts();
    Size = new Size(S(304), S(100));
  }

  private int S(float v) { return (int)Math.Round(v * ScaleFactor); }

  private void RebuildFonts() {
    if (_fBrand != null) _fBrand.Dispose();
    if (_fVer != null) _fVer.Dispose();
    if (_fBadge != null) _fBadge.Dispose();
    if (_fLabel != null) _fLabel.Dispose();
    if (_fMetric != null) _fMetric.Dispose();
    if (_fSub != null) _fSub.Dispose();
    _fBrand = new Font("Microsoft YaHei UI", 12.5f * ScaleFactor, FontStyle.Bold, GraphicsUnit.Pixel);
    _fVer = new Font("Consolas", 10.0f * ScaleFactor, FontStyle.Regular, GraphicsUnit.Pixel);
    _fBadge = new Font("Microsoft YaHei UI", 10.5f * ScaleFactor, FontStyle.Regular, GraphicsUnit.Pixel);
    _fLabel = new Font("Microsoft YaHei UI", 10.0f * ScaleFactor, FontStyle.Regular, GraphicsUnit.Pixel);
    _fMetric = new Font("Consolas", 14.0f * ScaleFactor, FontStyle.Bold, GraphicsUnit.Pixel);
    _fSub = new Font("Consolas", 10.0f * ScaleFactor, FontStyle.Regular, GraphicsUnit.Pixel);
  }

  public void UpdateTheme(PulsePalette palette) {
    Palette = palette;
    BackColor = palette.Surface;
    Invalidate();
  }

  protected override void OnMouseEnter(EventArgs e) { _hovered = true; Invalidate(); base.OnMouseEnter(e); }
  protected override void OnMouseLeave(EventArgs e) { _hovered = false; Invalidate(); base.OnMouseLeave(e); }
  protected override void OnMouseUp(MouseEventArgs e) {
    if (e.Button == MouseButtons.Left && ClientRectangle.Contains(e.Location)) {
      var h = HeaderClicked;
      if (h != null) h(this, EventArgs.Empty);
    }
    base.OnMouseUp(e);
  }

  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics;
    g.SmoothingMode = SmoothingMode.AntiAlias;
    g.PixelOffsetMode = PixelOffsetMode.HighQuality;
    var pal = Palette;
    using (var bg = new SolidBrush(pal.Surface)) g.FillRectangle(bg, ClientRectangle);

    int fullW = (Parent != null && Parent.ClientSize.Width > 0) ? Parent.ClientSize.Width : Width;
    int offX = Left;
    var cardRect = new RectangleF(S(8) - offX, S(2), fullW - S(16) - 1, Height - S(4) - 1);
    using (var path = PulseGfx.RoundRect(cardRect, S(8))) {
      using (var fill = new SolidBrush(_hovered ? pal.CardHoverBg : pal.CardBg)) g.FillPath(fill, path);
      using (var border = new Pen(_hovered ? pal.HoverBorder : pal.CardBorder, 1f)) g.DrawPath(border, path);
      // Top sapphire specular hairline
      g.SetClip(path);
      using (var spec = new LinearGradientBrush(
        new RectangleF(cardRect.X, cardRect.Y, cardRect.Width, S(2)),
        Color.Transparent, Color.Transparent, 0f)) {
        var cb = new ColorBlend();
        cb.Positions = new float[] { 0f, 0.2f, 0.5f, 0.8f, 1f };
        cb.Colors = new Color[] { Color.Transparent, pal.Specular, pal.Specular, pal.Specular, Color.Transparent };
        spec.InterpolationColors = cb;
        g.FillRectangle(spec, cardRect.X, cardRect.Y, cardRect.Width, 1.2f);
      }
      g.ResetClip();
    }

    // Row 1: Mini pulse glyph + Brand + version pill + live state badge
    int innerLeft = (int)cardRect.X + S(11);
    int innerRight = (int)cardRect.Right - S(11);
    int row1Y = (int)cardRect.Y + S(10);
    var iconBox = new RectangleF(innerLeft, row1Y + S(2), S(14), S(14));
    PulseGfx.DrawLinearIcon(g, "diag", iconBox, pal.Accent, ScaleFactor);

    int brandX = innerLeft + S(19);
    TextRenderer.DrawText(g, "Codex Pulse", _fBrand, new Point(brandX, row1Y), pal.TextPrimary, TextFormatFlags.NoPadding);
    var brandSz = TextRenderer.MeasureText(g, "Codex Pulse", _fBrand, new Size(200, 30), TextFormatFlags.NoPadding);

    string verTxt = Version;
    var verSz = TextRenderer.MeasureText(g, verTxt, _fVer, new Size(80, 24), TextFormatFlags.NoPadding);
    var verRect = new RectangleF(brandX + brandSz.Width + S(6), row1Y + S(2), verSz.Width + S(8), S(15));
    using (var vp = PulseGfx.RoundRect(verRect, S(4))) {
      using (var vbg = new SolidBrush(pal.KbdBg)) g.FillPath(vbg, vp);
      using (var vbd = new Pen(pal.KbdBorder, 1f)) g.DrawPath(vbd, vp);
    }
    TextRenderer.DrawText(g, verTxt, _fVer, Rectangle.Round(verRect), pal.KbdText, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);

    // Right status pill
    Color dotCol = (State == "attached") ? pal.Good : ((State == "no-debug-port") ? pal.Warn : pal.TextMuted);
    var stSz = TextRenderer.MeasureText(g, StatusBadge, _fBadge, new Size(160, 24), TextFormatFlags.NoPadding);
    int pillW = stSz.Width + S(18);
    int pillH = S(18);
    var pillRect = new RectangleF(innerRight - pillW, row1Y + S(1), pillW, pillH);
    using (var pp = PulseGfx.RoundRect(pillRect, pillH * 0.5f)) {
      using (var pbg = new SolidBrush(Color.FromArgb(pal.IsLight ? 20 : 28, dotCol))) g.FillPath(pbg, pp);
      using (var pbd = new Pen(Color.FromArgb(pal.IsLight ? 60 : 72, dotCol), 1f)) g.DrawPath(pbd, pp);
    }
    float dr = S(3);
    using (var dbr = new SolidBrush(dotCol)) {
      g.FillEllipse(dbr, pillRect.X + S(6), pillRect.Y + (pillRect.Height - dr * 2f) * 0.5f, dr * 2f, dr * 2f);
    }
    var stTextRect = new Rectangle((int)Math.Round(pillRect.X + S(13)), (int)Math.Round(pillRect.Y), (int)Math.Round(pillRect.Width - S(16)), (int)Math.Round(pillRect.Height));
    TextRenderer.DrawText(g, StatusBadge, _fBadge, stTextRect, pal.IsLight ? pal.TextPrimary : Color.FromArgb(240, 234, 238, 246), TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);

    // Row 2: Two precision telemetry cells (aligned hero baseline!)
    int cellY = (int)cardRect.Y + S(36);
    int cellH = (int)cardRect.Bottom - cellY - S(9);
    int gap = S(7);
    int totalInnerW = innerRight - innerLeft;
    int cellW = (totalInnerW - gap) / 2;

    var leftCell = new RectangleF(innerLeft, cellY, cellW, cellH);
    var rightCell = new RectangleF(innerLeft + cellW + gap, cellY, totalInnerW - gap - cellW, cellH);
    int heroY = cellY + S(20);

    // Left cell: Today Tokens + Cost/Speed sub
    using (var lp = PulseGfx.RoundRect(leftCell, S(6))) {
      using (var lbg = new SolidBrush(pal.MetricBg)) g.FillPath(lbg, lp);
      using (var lbd = new Pen(pal.CardBorder, 1f)) g.DrawPath(lbd, lp);
    }
    TextRenderer.DrawText(g, "今日用量", _fLabel, new Point((int)leftCell.X + S(9), cellY + S(6)), pal.TextMuted, TextFormatFlags.NoPadding);
    TextRenderer.DrawText(g, TodayValue, _fMetric, new Point((int)leftCell.X + S(9), heroY), pal.TextPrimary, TextFormatFlags.NoPadding);
    if (!string.IsNullOrEmpty(TodaySub)) {
      var subRect = new Rectangle((int)leftCell.X + S(9), heroY + S(4), (int)leftCell.Width - S(17), S(14));
      TextRenderer.DrawText(g, TodaySub, _fSub, subRect, pal.TextMuted, TextFormatFlags.Right | TextFormatFlags.NoPadding);
    }

    // Right cell: Quota Label + Pct + 3px precision bar
    using (var rp = PulseGfx.RoundRect(rightCell, S(6))) {
      using (var rbg = new SolidBrush(pal.MetricBg)) g.FillPath(rbg, rp);
      using (var rbd = new Pen(pal.CardBorder, 1f)) g.DrawPath(rbd, rp);
    }
    TextRenderer.DrawText(g, QuotaLabel, _fLabel, new Point((int)rightCell.X + S(9), cellY + S(6)), pal.TextMuted, TextFormatFlags.NoPadding);
    Color qColor = pal.Accent;
    if (QuotaPct >= 0 && QuotaPct <= 8) qColor = pal.Crit;
    else if (QuotaPct >= 0 && QuotaPct <= 20) qColor = pal.Warn;
    var qValRect = new Rectangle((int)rightCell.X + S(9), heroY, (int)rightCell.Width - S(18), S(16));
    TextRenderer.DrawText(g, QuotaValue, _fMetric, qValRect, QuotaPct >= 0 ? pal.TextPrimary : pal.TextMuted, TextFormatFlags.Left | TextFormatFlags.NoPadding);
    if (!string.IsNullOrEmpty(QuotaSub)) {
      var qSubRect = new Rectangle((int)rightCell.X + S(9), heroY + S(4), (int)rightCell.Width - S(17), S(14));
      TextRenderer.DrawText(g, QuotaSub, _fSub, qSubRect, pal.TextMuted, TextFormatFlags.Right | TextFormatFlags.NoPadding);
    }

    var barRect = new RectangleF(rightCell.X + S(9), rightCell.Bottom - S(8), rightCell.Width - S(18), Math.Max(3f, S(3)));
    using (var tp = PulseGfx.RoundRect(barRect, barRect.Height * 0.5f)) {
      using (var tbg = new SolidBrush(pal.TrackBg)) g.FillPath(tbg, tp);
    }
    if (QuotaPct > 0) {
      float frac = Math.Max(0.03f, Math.Min(1.0f, QuotaPct / 100.0f));
      var fillRect = new RectangleF(barRect.X, barRect.Y, barRect.Width * frac, barRect.Height);
      using (var fp = PulseGfx.RoundRect(fillRect, barRect.Height * 0.5f)) {
        using (var fbr = new SolidBrush(qColor)) g.FillPath(fbr, fp);
      }
    }
  }
}

public class PulseAtelierRenderer : ToolStripRenderer {
  public PulsePalette Palette;
  public float ScaleFactor;
  private Font _fNormal;
  private Font _fBold;
  private Font _fKbd;

  public PulseAtelierRenderer(PulsePalette palette, float scale) {
    Palette = palette;
    ScaleFactor = Math.Max(1.0f, scale);
    _fNormal = new Font("Microsoft YaHei UI", 12.5f * ScaleFactor, FontStyle.Regular, GraphicsUnit.Pixel);
    _fBold = new Font("Microsoft YaHei UI", 13.0f * ScaleFactor, FontStyle.Regular, GraphicsUnit.Pixel);
    _fKbd = new Font("Consolas", 10.5f * ScaleFactor, FontStyle.Regular, GraphicsUnit.Pixel);
  }

  private int S(float v) { return (int)Math.Round(v * ScaleFactor); }

  protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e) {
    using (var br = new SolidBrush(Palette.Surface)) {
      e.Graphics.FillRectangle(br, e.AffectedBounds);
    }
    // Subtle top specular sheen line
    using (var spec = new LinearGradientBrush(
      new RectangleF(0, 0, Math.Max(4, e.AffectedBounds.Width), 2),
      Color.Transparent, Color.Transparent, 0f)) {
      var cb = new ColorBlend();
      cb.Positions = new float[] { 0f, 0.25f, 0.5f, 0.75f, 1f };
      cb.Colors = new Color[] { Color.Transparent, Palette.Specular, Palette.Specular, Palette.Specular, Color.Transparent };
      spec.InterpolationColors = cb;
      e.Graphics.FillRectangle(spec, 0, 0, e.AffectedBounds.Width, 1);
    }
  }

  protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e) {
    // Handled natively by Win11 DWM rounded border; draw nothing to avoid square corner artifacts
  }

  protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e) {
    var g = e.Graphics;
    int fullW = (e.ToolStrip != null && e.ToolStrip.ClientSize.Width > 0) ? e.ToolStrip.ClientSize.Width : e.Item.Width;
    int offX = e.Item.Bounds.X;
    int y = e.Item.ContentRectangle.Height / 2;
    int pad = S(14);
    int w = Math.Max(10, fullW - pad * 2);
    using (var lg = new LinearGradientBrush(new RectangleF(pad - offX, y, w, 1.5f), Color.Transparent, Color.Transparent, 0f)) {
      var cb = new ColorBlend();
      cb.Positions = new float[] { 0f, 0.14f, 0.86f, 1f };
      cb.Colors = new Color[] { Color.Transparent, Palette.SepColor, Palette.SepColor, Color.Transparent };
      lg.InterpolationColors = cb;
      g.FillRectangle(lg, pad - offX, y, w, 1);
    }
  }

  protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e) {
    var item = e.Item as ToolStripMenuItem;
    if (item == null) return;
    var g = e.Graphics;
    g.SmoothingMode = SmoothingMode.AntiAlias;
    var meta = item.Tag as PulseMenuMeta;
    bool isDanger = meta != null && meta.IsDanger;
    int fullW = (e.ToolStrip != null && e.ToolStrip.ClientSize.Width > 0) ? e.ToolStrip.ClientSize.Width : item.Width;
    int offX = item.Bounds.X;

    if (item.Selected && item.Enabled) {
      int padX = S(8);
      int padY = S(2);
      var r = new RectangleF(padX - offX, padY, fullW - padX * 2 - 1, item.Height - padY * 2);
      using (var path = PulseGfx.RoundRect(r, S(6))) {
        using (var bg = new SolidBrush(isDanger ? Palette.DangerHoverBg : Palette.HoverBg)) g.FillPath(bg, path);
        using (var bd = new Pen(isDanger ? Color.FromArgb(95, Palette.DangerText) : Palette.HoverBorder, 1f)) g.DrawPath(bd, path);
      }

      // Signature 2px x 14px Platinum-Silver vertical capsule pin aligned inside symmetric card inset
      float pinW = Math.Max(2.0f, 2.2f * ScaleFactor);
      float pinH = S(14);
      var pinRect = new RectangleF(r.X + S(2.5f), r.Y + (r.Height - pinH) * 0.5f, pinW, pinH);
      using (var pp = PulseGfx.RoundRect(pinRect, pinW * 0.5f)) {
        if (isDanger) {
          using (var pb = new SolidBrush(Palette.DangerText)) g.FillPath(pb, pp);
        } else {
          using (var pb = new LinearGradientBrush(pinRect, Palette.PinTop, Palette.PinBottom, 90f)) g.FillPath(pb, pp);
        }
      }
    }
  }

  protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e) {
    var item = e.Item as ToolStripMenuItem;
    if (item == null) return;
    var g = e.Graphics;
    g.SmoothingMode = SmoothingMode.AntiAlias;
    var meta = item.Tag as PulseMenuMeta;
    bool enabled = item.Enabled;
    bool hovered = item.Selected && enabled;
    bool isPrimary = meta != null && meta.IsPrimary;
    bool isToggle = meta != null && meta.IsToggle;
    bool isDanger = meta != null && meta.IsDanger;
    int fullW = (e.ToolStrip != null && e.ToolStrip.ClientSize.Width > 0) ? e.ToolStrip.ClientSize.Width : item.Width;
    int offX = item.Bounds.X;

    // 1. Left monochrome linear icon (exact same X = 19 as header card inner left)
    Color iconColor = !enabled ? Palette.TextDisabled
      : (isDanger ? (hovered ? Palette.DangerText : Palette.TextSecondary)
      : (isPrimary ? Palette.Accent
      : (hovered ? Palette.TextPrimary : Palette.TextSecondary)));

    if (meta != null && !string.IsNullOrEmpty(meta.IconKey)) {
      int iconSz = S(15);
      var iconBox = new RectangleF(S(19) - offX, (item.Height - iconSz) * 0.5f, iconSz, iconSz);
      PulseGfx.DrawLinearIcon(g, meta.IconKey, iconBox, iconColor, ScaleFactor);
    }

    // 2. Main label text (ClearType crisp Chinese rendering, aligned with header card brand column)
    Color textColor = !enabled ? Palette.TextDisabled
      : (isDanger && hovered ? Palette.DangerText
      : ((isPrimary || hovered) ? Palette.TextPrimary : Palette.TextSecondary));
    var font = isPrimary ? _fBold : _fNormal;
    int textLeft = S(42) - offX;
    int rightReserve = isToggle ? S(56) : (!string.IsNullOrEmpty(meta != null ? meta.ShortcutText : null) ? S(70) : S(19));
    int textRight = fullW - rightReserve - offX;
    var textRect = new Rectangle(textLeft, 0, Math.Max(40, textRight - textLeft), item.Height);
    TextRenderer.DrawText(g, item.Text, font, textRect, textColor, TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding);

    // 3. Right widget: Toggle Switch OR Recessed 1px Micro-Keycap (aligned with header card right edge)
    int rightEdge = fullW - S(19) - offX;
    if (isToggle) {
      int tw = S(30), th = S(16);
      var tr = new RectangleF(rightEdge - tw, (item.Height - th) * 0.5f, tw, th);
      using (var tp = PulseGfx.RoundRect(tr, th * 0.5f)) {
        using (var tbr = new SolidBrush(item.Checked ? Palette.ToggleTrackOn : Palette.ToggleTrackOff)) g.FillPath(tbr, tp);
        using (var tbd = new Pen(item.Checked ? Color.FromArgb(90, Palette.PinTop) : Palette.CardBorder, 1f)) g.DrawPath(tbd, tp);
      }
      float kd = th - S(4);
      float kx = item.Checked ? (tr.Right - kd - S(2)) : (tr.X + S(2));
      using (var kbr = new SolidBrush(Palette.ToggleKnob)) {
        g.FillEllipse(kbr, kx, tr.Y + S(2), kd, kd);
      }
    } else if (meta != null && !string.IsNullOrEmpty(meta.ShortcutText)) {
      string kbd = meta.ShortcutText;
      var kSz = TextRenderer.MeasureText(g, kbd, _fKbd, new Size(100, 24), TextFormatFlags.NoPadding);
      int kw = kSz.Width + S(10);
      int kh = S(18);
      var kr = new RectangleF(rightEdge - kw, (item.Height - kh) * 0.5f, kw, kh);
      using (var kp = PulseGfx.RoundRect(kr, S(4))) {
        using (var kbg = new SolidBrush(Palette.KbdBg)) g.FillPath(kbg, kp);
        using (var kbdPen = new Pen(hovered ? Palette.HoverBorder : Palette.KbdBorder, 1f)) g.DrawPath(kbdPen, kp);
      }
      TextRenderer.DrawText(g, kbd, _fKbd, Rectangle.Round(kr), enabled ? (hovered ? Palette.TextPrimary : Palette.KbdText) : Palette.TextDisabled, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
    }
  }

  protected override void OnRenderItemCheck(ToolStripItemImageRenderEventArgs e) { }
  protected override void OnRenderItemImage(ToolStripItemImageRenderEventArgs e) { }
}

public class PulseAtelierMenu : ContextMenuStrip {
  public PulsePalette Palette;
  public float ScaleFactor;
  public PulseAtelierMenu(PulsePalette palette, float scale) {
    Palette = palette;
    ScaleFactor = Math.Max(1.0f, scale);
    ShowImageMargin = false;
    ShowCheckMargin = false;
    DropShadowEnabled = false;
    AutoSize = false;
    LayoutStyle = ToolStripLayoutStyle.VerticalStackWithOverflow;
    BackColor = palette.Surface;
    Padding = new Padding(0, (int)Math.Round(6 * ScaleFactor), 0, (int)Math.Round(6 * ScaleFactor));
    Width = (int)Math.Round(304 * ScaleFactor);
    Renderer = new PulseAtelierRenderer(palette, ScaleFactor);
  }

  public void SyncExactSize() {
    int w = (int)Math.Round(304 * ScaleFactor);
    int h = Padding.Top + Padding.Bottom;
    foreach (ToolStripItem it in Items) {
      if (!it.Available) continue;
      var ch = it as ToolStripControlHost;
      if (ch != null && ch.Control != null) {
        ch.Control.Width = w;
        ch.Size = new Size(w, ch.Control.Height);
      } else {
        it.Size = new Size(w, it.Height);
      }
      h += it.Height;
    }
    Size = new Size(w, h);
  }

  public void ApplyPalette(PulsePalette palette) {
    Palette = palette;
    BackColor = palette.Surface;
    var r = Renderer as PulseAtelierRenderer;
    if (r != null) r.Palette = palette;
    if (IsHandleCreated) PulseWin32.ApplyWin11Chrome(Handle, palette.IsLight, palette.Border);
    Invalidate(true);
  }

  protected override void OnHandleCreated(EventArgs e) {
    base.OnHandleCreated(e);
    PulseWin32.ApplyWin11Chrome(Handle, Palette.IsLight, Palette.Border);
  }

  protected override void OnOpening(System.ComponentModel.CancelEventArgs e) {
    base.OnOpening(e);
    SyncExactSize();
    if (IsHandleCreated) PulseWin32.ApplyWin11Chrome(Handle, Palette.IsLight, Palette.Border);
  }
}

public class PulseDiagForm : Form {
  private PulsePalette _pal;
  private float _sc;
  private string[,] _rows;
  private string _copyPayload;
  private bool _copied = false;
  private Rectangle _closeRect;
  private Rectangle _copyRect;
  private Rectangle _okRect;
  private int _hoverBtn = 0; // 1=close, 2=copy, 3=ok

  public PulseDiagForm(PulsePalette pal, float scale, string title, string[,] rows, string copyPayload) {
    _pal = pal;
    _sc = Math.Max(1.0f, scale);
    _rows = rows;
    _copyPayload = copyPayload;
    FormBorderStyle = FormBorderStyle.None;
    StartPosition = FormStartPosition.CenterScreen;
    TopMost = true;
    ShowInTaskbar = false;
    BackColor = pal.Surface;
    Text = title;
    SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
    ClientSize = new Size(S(448), S(286));
    KeyPreview = true;
  }

  private int S(float v) { return (int)Math.Round(v * _sc); }

  protected override void OnHandleCreated(EventArgs e) {
    base.OnHandleCreated(e);
    PulseWin32.ApplyWin11Chrome(Handle, _pal.IsLight, _pal.Border);
  }

  protected override void OnKeyDown(KeyEventArgs e) {
    if (e.KeyCode == Keys.Escape || e.KeyCode == Keys.Enter) { Close(); return; }
    base.OnKeyDown(e);
  }

  protected override void OnMouseDown(MouseEventArgs e) {
    if (e.Button == MouseButtons.Left) {
      if (_closeRect.Contains(e.Location) || _okRect.Contains(e.Location)) { Close(); return; }
      if (_copyRect.Contains(e.Location)) {
        try { Clipboard.SetText(_copyPayload); _copied = true; Invalidate(); } catch {}
        return;
      }
      if (e.Y < S(46)) PulseWin32.DragMove(Handle);
    }
    base.OnMouseDown(e);
  }

  protected override void OnMouseMove(MouseEventArgs e) {
    int h = _closeRect.Contains(e.Location) ? 1 : (_copyRect.Contains(e.Location) ? 2 : (_okRect.Contains(e.Location) ? 3 : 0));
    if (h != _hoverBtn) {
      _hoverBtn = h;
      Cursor = h > 0 ? Cursors.Hand : Cursors.Default;
      Invalidate();
    }
    base.OnMouseMove(e);
  }

  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics;
    g.SmoothingMode = SmoothingMode.AntiAlias;
    using (var bg = new SolidBrush(_pal.Surface)) g.FillRectangle(bg, ClientRectangle);

    // Top specular line
    using (var spec = new LinearGradientBrush(new RectangleF(0, 0, Width, 2), Color.Transparent, Color.Transparent, 0f)) {
      var cb = new ColorBlend();
      cb.Positions = new float[] { 0f, 0.2f, 0.5f, 0.8f, 1f };
      cb.Colors = new Color[] { Color.Transparent, _pal.Specular, _pal.Specular, _pal.Specular, Color.Transparent };
      spec.InterpolationColors = cb;
      g.FillRectangle(spec, 0, 0, Width, 1);
    }

    int pad = S(18);
    PulseGfx.DrawLinearIcon(g, "diag", new RectangleF(pad, S(16), S(16), S(16)), _pal.Accent, _sc);
    using (var fTitle = new Font("Microsoft YaHei UI", 13.5f * _sc, FontStyle.Bold, GraphicsUnit.Pixel))
    using (var fKey = new Font("Microsoft YaHei UI", 11.5f * _sc, FontStyle.Regular, GraphicsUnit.Pixel))
    using (var fVal = new Font("Microsoft YaHei UI", 11.5f * _sc, FontStyle.Regular, GraphicsUnit.Pixel))
    using (var fBtn = new Font("Microsoft YaHei UI", 11.5f * _sc, FontStyle.Regular, GraphicsUnit.Pixel)) {
      TextRenderer.DrawText(g, Text, fTitle, new Point(pad + S(22), S(15)), _pal.TextPrimary, TextFormatFlags.NoPadding);

      _closeRect = new Rectangle(Width - pad - S(24), S(12), S(24), S(24));
      if (_hoverBtn == 1) {
        using (var cp = PulseGfx.RoundRect(_closeRect, S(5)))
        using (var cbr = new SolidBrush(_pal.HoverBg)) g.FillPath(cbr, cp);
      }
      using (var xp = new Pen(_hoverBtn == 1 ? _pal.TextPrimary : _pal.TextMuted, Math.Max(1.2f, 1.4f * _sc))) {
        int cx = _closeRect.X + _closeRect.Width / 2, cy = _closeRect.Y + _closeRect.Height / 2, d = S(4);
        g.DrawLine(xp, cx - d, cy - d, cx + d, cy + d);
        g.DrawLine(xp, cx + d, cy - d, cx - d, cy + d);
      }

      // Data panel
      var panelR = new RectangleF(pad, S(48), Width - pad * 2, S(178));
      using (var pp = PulseGfx.RoundRect(panelR, S(8))) {
        using (var pbg = new SolidBrush(_pal.CardBg)) g.FillPath(pbg, pp);
        using (var pbd = new Pen(_pal.CardBorder, 1f)) g.DrawPath(pbd, pp);
      }

      int rowCount = _rows.GetLength(0);
      int rowH = (int)Math.Round(panelR.Height / Math.Max(1, rowCount));
      for (int i = 0; i < rowCount; i++) {
        int ry = (int)panelR.Y + i * rowH;
        if (i > 0) {
          using (var sp = new Pen(_pal.SepColor, 1f)) g.DrawLine(sp, panelR.X + S(12), ry, panelR.Right - S(12), ry);
        }
        var kr = new Rectangle((int)panelR.X + S(14), ry, S(86), rowH);
        var vr = new Rectangle((int)panelR.X + S(104), ry, (int)panelR.Width - S(118), rowH);
        TextRenderer.DrawText(g, _rows[i, 0], fKey, kr, _pal.TextMuted, TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
        string val = _rows[i, 1] ?? "";
        var flags = TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | (val.Contains("\\") ? TextFormatFlags.PathEllipsis : TextFormatFlags.EndEllipsis);
        TextRenderer.DrawText(g, val, fVal, vr, _pal.TextPrimary, flags);
      }

      // Bottom buttons (clear primary platinum vs secondary outline hierarchy)
      int btnY = Height - S(46);
      int btnH = S(30);
      _okRect = new Rectangle(Width - pad - S(82), btnY, S(82), btnH);
      _copyRect = new Rectangle(_okRect.X - S(10) - S(124), btnY, S(124), btnH);

      using (var cp = PulseGfx.RoundRect(_copyRect, S(6))) {
        using (var cbg = new SolidBrush(_hoverBtn == 2 ? _pal.HoverBg : _pal.CardBg)) g.FillPath(cbg, cp);
        using (var cbd = new Pen(_copied ? _pal.Good : (_hoverBtn == 2 ? _pal.HoverBorder : _pal.CardBorder), 1f)) g.DrawPath(cbd, cp);
      }
      TextRenderer.DrawText(g, _copied ? "已复制诊断" : "复制诊断摘要", fBtn, _copyRect, _copied ? _pal.Good : _pal.TextSecondary, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);

      using (var op = PulseGfx.RoundRect(_okRect, S(6))) {
        Color okBg = _pal.IsLight
          ? (_hoverBtn == 3 ? Color.FromArgb(255, 44, 48, 58) : Color.FromArgb(255, 24, 26, 32))
          : (_hoverBtn == 3 ? Color.FromArgb(255, 250, 251, 254) : Color.FromArgb(255, 232, 235, 242));
        using (var obg = new SolidBrush(okBg)) g.FillPath(obg, op);
      }
      TextRenderer.DrawText(g, "完成", fBtn, _okRect, _pal.IsLight ? Color.White : Color.FromArgb(255, 18, 20, 26), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
    }
  }
}

public class PulseAtelierDialog : Form {
  private PulsePalette _pal;
  private float _sc;
  private string _ver;
  private string _lead;
  private string _detail;
  private string _note;
  private string _tone;
  private string _primaryText;
  private string _secondaryText;
  private Rectangle _closeRect;
  private Rectangle _secRect;
  private Rectangle _priRect;
  private int _hoverBtn = 0; // 1=close, 2=secondary, 3=primary
  public CheckBox Consent;
  public bool Requested;
  public bool UpdateRecovery;
  private int upgradeFocus, upgradePressed;
  private int UpgradeHit(Point p) {
    return _priRect.Contains(p) ? 3 : _secRect.Contains(p) ? 2 : _closeRect.Contains(p) ? 1 : 0;
  }
  protected override bool ProcessCmdKey(ref Message msg, Keys key) {
    if (_tone == "upgrade") {
      if (key == Keys.Tab || key == (Keys.Shift | Keys.Tab) || key == Keys.Left || key == Keys.Right) {
        upgradeFocus = upgradeFocus == 2 ? 3 : 2;
        Invalidate();
        return true;
      }
      if (key == Keys.Enter || key == Keys.Space) {
        if (upgradeFocus == 3) AcceptStep();
        else if (upgradeFocus == 2) Close();
        return true;
      }
    }
    return base.ProcessCmdKey(ref msg, key);
  }
  protected override void OnMouseUp(MouseEventArgs e) {
    if (_tone == "upgrade" && e.Button == MouseButtons.Left) {
      int hit = upgradePressed;
      upgradePressed = 0;
      Invalidate();
      if (hit != 0 && hit == UpgradeHit(e.Location)) {
        if (hit == 3) AcceptStep(); else Close();
        return;
      }
    }
    base.OnMouseUp(e);
  }
  protected override void OnMouseLeave(EventArgs e) {
    _hoverBtn = 0; Invalidate(); base.OnMouseLeave(e);
  }
  protected override bool ShowWithoutActivation { get { return UpdateRecovery; } }
  private bool busy, destructive;
  public void PrepareRestart() {
    Consent = new CheckBox {
      Text = "允许超时后强制结束（仅本次）", Checked = false,
      ForeColor = _pal.TextPrimary, BackColor = _pal.Surface, Cursor = Cursors.Hand,
      Font = new Font("Microsoft YaHei UI", S(12), FontStyle.Regular, GraphicsUnit.Pixel),
      Bounds = new Rectangle(S(20), S(141), S(410), S(36))
    };
    Controls.Add(Consent);
  }
  public void RestartStep(string lead, string detail, string note, string action, bool waiting) {
    Requested = false;
    Consent.Visible = false;
    busy = waiting;
    destructive = !waiting;
    _lead = lead; _detail = detail; _note = note; _primaryText = action;
    _hoverBtn = 0;
    Refresh();
  }
  private void AcceptStep() {
    if (busy) return;
    if (Consent != null) { Requested = true; return; }
    DialogResult = DialogResult.OK;
    Close();
  }

  public PulseAtelierDialog(PulsePalette pal, float scale, string title, string verTag, string lead, string detail, string note, string tone, string primaryText, string secondaryText) {
    _pal = pal;
    _sc = Math.Max(1.0f, scale);
    _ver = verTag ?? "";
    _lead = lead ?? "";
    _detail = detail ?? "";
    _note = note ?? "";
    _tone = tone ?? "warn";
    _primaryText = string.IsNullOrEmpty(primaryText) ? "确定" : primaryText;
    _secondaryText = secondaryText ?? "";
    FormBorderStyle = FormBorderStyle.None;
    StartPosition = FormStartPosition.CenterScreen;
    TopMost = true;
    ShowInTaskbar = false;
    BackColor = pal.Surface;
    Text = title ?? "Codex Pulse";
    SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
    bool hasNote = !string.IsNullOrEmpty(_note);
    ClientSize = new Size(S(464), hasNote ? S(254) : S(202));
    KeyPreview = true;
  }

  private int S(float v) { return (int)Math.Round(v * _sc); }

  protected override void OnHandleCreated(EventArgs e) {
    base.OnHandleCreated(e);
    PulseWin32.ApplyWin11Chrome(Handle, _pal.IsLight, _pal.Border);
  }

  protected override void OnKeyDown(KeyEventArgs e) {
    if (e.KeyCode == Keys.Escape) {
      DialogResult = DialogResult.Cancel;
      Close();
      return;
    }
    if (e.KeyCode == Keys.Enter) {
      if (!destructive && !UpdateRecovery && _tone != "upgrade") AcceptStep();
      return;
    }
    base.OnKeyDown(e);
  }

  protected override void OnMouseDown(MouseEventArgs e) {
    if (e.Button == MouseButtons.Left) {
      if (_tone == "upgrade") {
        upgradeFocus = 0;
        upgradePressed = UpgradeHit(e.Location);
        if (upgradePressed == 0 && e.Y < S(50)) PulseWin32.DragMove(Handle);
        Invalidate();
        return;
      }
      if (_closeRect.Contains(e.Location) || (!string.IsNullOrEmpty(_secondaryText) && _secRect.Contains(e.Location))) {
        DialogResult = DialogResult.Cancel;
        Close();
        return;
      }
      if (_priRect.Contains(e.Location)) {
        AcceptStep();
        return;
      }
      if (e.Y < S(50)) PulseWin32.DragMove(Handle);
    }
    base.OnMouseDown(e);
  }

  protected override void OnMouseMove(MouseEventArgs e) {
    int h = _closeRect.Contains(e.Location) ? 1 : ((!string.IsNullOrEmpty(_secondaryText) && _secRect.Contains(e.Location)) ? 2 : (_priRect.Contains(e.Location) ? 3 : 0));
    if (h != _hoverBtn) {
      _hoverBtn = h;
      Cursor = h > 0 ? Cursors.Hand : Cursors.Default;
      Invalidate();
    }
    base.OnMouseMove(e);
  }

  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics;
    g.SmoothingMode = SmoothingMode.AntiAlias;
    g.PixelOffsetMode = PixelOffsetMode.HighQuality;
    using (var bg = new SolidBrush(_pal.Surface)) g.FillRectangle(bg, ClientRectangle);

    // Subtle 1px inner border & top specular catchlight
    using (var bdr = new Pen(_pal.Border, 1f)) {
      g.DrawRectangle(bdr, 0, 0, Width - 1, Height - 1);
    }
    using (var spec = new LinearGradientBrush(new RectangleF(0, 0, Width, 2), Color.Transparent, Color.Transparent, 0f)) {
      var cb = new ColorBlend();
      cb.Positions = new float[] { 0f, 0.2f, 0.5f, 0.8f, 1f };
      cb.Colors = new Color[] { Color.Transparent, _pal.Specular, _pal.Specular, _pal.Specular, Color.Transparent };
      spec.InterpolationColors = cb;
      g.FillRectangle(spec, 0, 0, Width, 1);
    }

    int pad = S(20);
    Color toneCol = (_tone == "warn") ? _pal.Warn : _pal.Accent;
    var badgeRect = new RectangleF(pad, S(16), S(28), S(28));
    using (var bp = PulseGfx.RoundRect(badgeRect, S(7))) {
      using (var bbg = new SolidBrush(Color.FromArgb(_pal.IsLight ? 24 : 30, toneCol))) g.FillPath(bbg, bp);
      using (var bbd = new Pen(Color.FromArgb(_pal.IsLight ? 70 : 82, toneCol), 1f)) g.DrawPath(bbd, bp);
    }
    var icBox = new RectangleF(badgeRect.X + S(6), badgeRect.Y + S(6), S(16), S(16));
    PulseGfx.DrawLinearIcon(g, (_tone == "warn" || _tone == "upgrade") ? "refresh" : "diag", icBox, toneCol, _sc);

    using (var fTitle = new Font("Microsoft YaHei UI", 13.5f * _sc, FontStyle.Bold, GraphicsUnit.Pixel))
    using (var fVer = new Font("Consolas", 9.5f * _sc, FontStyle.Regular, GraphicsUnit.Pixel))
    using (var fLead = new Font("Microsoft YaHei UI", 12.5f * _sc, FontStyle.Bold, GraphicsUnit.Pixel))
    using (var fBody = new Font("Microsoft YaHei UI", 11.5f * _sc, FontStyle.Regular, GraphicsUnit.Pixel))
    using (var fBtn = new Font("Microsoft YaHei UI", 11.5f * _sc, FontStyle.Regular, GraphicsUnit.Pixel))
    using (var fBtnBold = new Font("Microsoft YaHei UI", 11.5f * _sc, FontStyle.Bold, GraphicsUnit.Pixel)) {
      int titleX = pad + S(36);
      TextRenderer.DrawText(g, Text, fTitle, new Point(titleX, S(21)), _pal.TextPrimary, TextFormatFlags.NoPadding);
      var tSz = TextRenderer.MeasureText(g, Text, fTitle, new Size(S(320), S(24)), TextFormatFlags.NoPadding);
      string verTxt = _ver;
      var vSz = TextRenderer.MeasureText(g, verTxt, fVer, new Size(S(64), S(18)), TextFormatFlags.NoPadding);
      var verRect = new RectangleF(titleX + tSz.Width + S(8), S(22), vSz.Width + S(10), S(17));
      using (var vp = PulseGfx.RoundRect(verRect, S(4))) {
        using (var vbg = new SolidBrush(_pal.KbdBg)) g.FillPath(vbg, vp);
        using (var vbd = new Pen(_pal.KbdBorder, 1f)) g.DrawPath(vbd, vp);
      }
      TextRenderer.DrawText(g, verTxt, fVer, Rectangle.Round(verRect), _pal.KbdText, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);

      _closeRect = new Rectangle(Width - pad - S(24), S(18), S(24), S(24));
      if (_hoverBtn == 1) {
        using (var cp = PulseGfx.RoundRect(_closeRect, S(5)))
        using (var cbr = new SolidBrush(_pal.HoverBg)) g.FillPath(cbr, cp);
      }
      using (var xp = new Pen(_hoverBtn == 1 ? _pal.TextPrimary : _pal.TextMuted, Math.Max(1.2f, 1.4f * _sc))) {
        int cx = _closeRect.X + _closeRect.Width / 2, cy = _closeRect.Y + _closeRect.Height / 2, d = S(4);
        g.DrawLine(xp, cx - d, cy - d, cx + d, cy + d);
        g.DrawLine(xp, cx + d, cy - d, cx - d, cy + d);
      }

      int contentW = Width - pad * 2;
      var leadRect = new Rectangle(pad, S(58), contentW, S(24));
      TextRenderer.DrawText(g, _lead, fLead, leadRect, _pal.TextPrimary, TextFormatFlags.WordBreak | TextFormatFlags.NoPadding);

      var detailRect = new Rectangle(pad, S(86), contentW, S(52));
      TextRenderer.DrawText(g, _detail, fBody, detailRect, _pal.TextSecondary, TextFormatFlags.WordBreak | TextFormatFlags.NoPadding);

      if (!string.IsNullOrEmpty(_note) && (Consent == null || !Consent.Visible)) {
        var noteCard = new RectangleF(pad, S(142), contentW, S(36));
        using (var np = PulseGfx.RoundRect(noteCard, S(8))) {
          using (var nbg = new SolidBrush(_pal.CardBg)) g.FillPath(nbg, np);
          using (var nbd = new Pen(_pal.CardBorder, 1f)) g.DrawPath(nbd, np);
        }
        float dr = S(3);
        using (var dbr = new SolidBrush(toneCol)) {
          g.FillEllipse(dbr, noteCard.X + S(12), noteCard.Y + (noteCard.Height - dr * 2f) * 0.5f, dr * 2f, dr * 2f);
        }
        var noteTxtRect = new Rectangle((int)noteCard.X + S(25), (int)noteCard.Y, (int)noteCard.Width - S(34), (int)noteCard.Height);
        TextRenderer.DrawText(g, _note, fBody, noteTxtRect, _pal.TextSecondary, TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding);
      }

      // Footer hairline + actions
      int sepY = Height - S(60);
      using (var sp = new Pen(_pal.SepColor, 1f)) {
        g.DrawLine(sp, pad, sepY, Width - pad, sepY);
      }

      int btnH = S(32);
      int btnY = Height - S(46);
      var priSz = TextRenderer.MeasureText(g, _primaryText, fBtnBold, new Size(S(260), btnH), TextFormatFlags.NoPadding);
      int priW = Math.Max(S(102), priSz.Width + S(28));
      _priRect = new Rectangle(Width - pad - priW, btnY, priW, btnH);

      if (!string.IsNullOrEmpty(_secondaryText)) {
        var secSz = TextRenderer.MeasureText(g, _secondaryText, fBtn, new Size(S(200), btnH), TextFormatFlags.NoPadding);
        int secW = Math.Max(S(84), secSz.Width + S(24));
        _secRect = new Rectangle(_priRect.X - S(10) - secW, btnY, secW, btnH);
        using (var spPath = PulseGfx.RoundRect(_secRect, S(7))) {
          using (var sbg = new SolidBrush(_hoverBtn == 2 ? _pal.HoverBg : _pal.CardBg)) g.FillPath(sbg, spPath);
          using (var sbd = new Pen(_hoverBtn == 2 ? _pal.HoverBorder : _pal.CardBorder, 1f)) g.DrawPath(sbd, spPath);
        }
        TextRenderer.DrawText(g, _secondaryText, fBtn, _secRect, _hoverBtn == 2 ? _pal.TextPrimary : _pal.TextSecondary, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
      } else {
        _secRect = Rectangle.Empty;
      }

      using (var op = PulseGfx.RoundRect(_priRect, S(7))) {
        Color okBg = _pal.IsLight
          ? (_hoverBtn == 3 ? Color.FromArgb(255, 44, 48, 58) : Color.FromArgb(255, 24, 26, 32))
          : (_hoverBtn == 3 ? Color.FromArgb(255, 250, 251, 254) : Color.FromArgb(255, 232, 235, 242));
        if (busy) okBg = _pal.TextMuted;
        using (var obg = new SolidBrush(okBg)) g.FillPath(obg, op);
      }
      if (_tone == "upgrade") {
        if (upgradePressed > 0 && upgradePressed == _hoverBtn) {
          Rectangle pressed = upgradePressed == 3 ? _priRect : upgradePressed == 2 ? _secRect : _closeRect;
          using (var path = PulseGfx.RoundRect(pressed, S(7)))
          using (var shade = new SolidBrush(Color.FromArgb(55, _pal.Accent))) g.FillPath(shade, path);
        }
        if (upgradeFocus > 0) {
          Rectangle ring = upgradeFocus == 3 ? _priRect : _secRect;
          ring.Inflate(S(3), S(3));
          using (var path = PulseGfx.RoundRect(ring, S(9)))
          using (var line = new Pen(_pal.Accent, S(1))) g.DrawPath(line, path);
        }
      }
      TextRenderer.DrawText(g, _primaryText, fBtnBold, _priRect, _pal.IsLight ? Color.White : Color.FromArgb(255, 18, 20, 26), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
    }
  }
}
"@

function Initialize-TrayUi {
if ("PulseWin32" -as [type]) { return }
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$windowSource = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'window-visibility.cs'))
Add-Type -TypeDefinition ($atelierCSharp + [Environment]::NewLine + $windowSource) -ReferencedAssemblies @('System.Windows.Forms.dll', 'System.Drawing.dll') -ErrorAction Stop
[PulseWin32]::EnableDpi()
[System.Windows.Forms.Application]::EnableVisualStyles()
$script:dpiScale = Get-DpiScale
}

function Get-DpiScale {
  try {
    $g = [System.Drawing.Graphics]::FromHwnd([IntPtr]::Zero)
    $s = [float]($g.DpiX / 96.0)
    $g.Dispose()
    if ($s -ge 1.0 -and $s -le 3.0) { return $s }
  } catch {}
  return [float]1.0
}

function Test-SystemUsesLightTheme {
  try {
    $v = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize' -Name 'SystemUsesLightTheme' -ErrorAction SilentlyContinue).SystemUsesLightTheme
    return ($v -eq 1)
  } catch { return $false }
}

$root = Split-Path -Parent $PSScriptRoot
$daemonScript = Join-Path $PSScriptRoot 'pulse-daemon.cjs'
$stateDir = Join-Path $env:LOCALAPPDATA 'CodexPulse'
$lockPath = Join-Path $stateDir 'daemon.json'
$runRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$runRegName = 'CodexPulse'

# Version 1.0.0 also exists in older installations. Do not route menu commands
# to a different release, including when a previous tray still owns the mutex.
function Test-PulseRelease($Record) {
  return ($Record -and [string]$Record.version -ceq $script:pulseVer -and [string]$Record.releaseId -ceq $script:pulseReleaseId)
}

function Get-DaemonPort {
  if (-not (Test-Path -LiteralPath $lockPath)) { return $null }
  try {
    $j = Get-Content -LiteralPath $lockPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not (Test-PulseRelease $j)) { return $null }
    # An interrupted shutdown can leave a dead port behind. Avoid both HTTP
    # timeouts while the new daemon is starting, without removing its lock.
    if ([int]$j.pid -le 0) { return $null }
    $owner = Get-Process -Id ([int]$j.pid) -ErrorAction Stop
    try {
      if ($owner.HasExited -or $owner.ProcessName -notlike 'node*') { return $null }
    } finally { $owner.Dispose() }
    return [int]$j.controlPort
  } catch { return $null }
}

function Invoke-DaemonAction([string]$cmd, [int]$timeoutSec = 3) {
  $p = Get-DaemonPort
  if (-not $p) { return $null }
  try {
    if ($cmd -eq 'prepareLaunch') {
      $ready = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:$p/ready" -TimeoutSec 1
      if (-not $ready.ok -or -not (Test-PulseRelease $ready)) { return $null }
    } elseif (-not (Get-DaemonStatus $p)) { return $null }
    return Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$p/action?cmd=$cmd" -TimeoutSec $timeoutSec
  } catch { return $null }
}

function Get-DaemonStatus([int]$p = (Get-DaemonPort)) {
  if (-not $p) { return $null }
  try {
    $st = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:$p/status" -TimeoutSec 2
    if ($st.ok -and (Test-PulseRelease $st)) { return $st }
    return $null
  } catch { return $null }
}

function Get-VerifiedCodexDesktopProcesses {
  $verified = @()
  try {
    # Skip WMI setup on a cold start only. Any candidate still needs full verification.
    if (-not [Diagnostics.Process]::GetProcessesByName('ChatGPT').Length -and
        -not [Diagnostics.Process]::GetProcessesByName('Codex').Length) { return }
    $curSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $curSess = (Get-Process -Id $PID).SessionId
    $aliasNorm = ''
    if ($env:LOCALAPPDATA) {
      $aliasNorm = (Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\chatgpt-desktop.exe').Replace('/', '\').ToLowerInvariant()
    }
    $rawProcs = @(Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe' OR Name='Codex.exe'" -ErrorAction Stop | Where-Object {
      $_.SessionId -eq $curSess -and $_.CommandLine -and $_.CommandLine -notmatch '(^|\s)(--type=|(?:app-server|mcp-server|exec|login|logout|--version|-V)(?:\s|$))'
    })
    if (-not $rawProcs.Count) { return }
    $validLocs = @()
    try {
      foreach ($loc in @(Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | ForEach-Object { $_.InstallLocation } | Where-Object { $_ })) {
        $nLoc = ([string]$loc).Trim().Replace('/', '\').TrimEnd('\').ToLowerInvariant()
        if ($nLoc -and $nLoc -match '^[a-z]:\\') { $validLocs += $nLoc }
      }
    } catch {}
    $winMap = @{}
    foreach ($gp in @(Get-Process -Name ChatGPT,Codex -ErrorAction SilentlyContinue)) {
      $winMap[[int]$gp.Id] = $gp
    }
    foreach ($p in $rawProcs) {
      if (-not $p -or [int]$p.SessionId -ne $curSess) { continue }
      $exe = [string]$p.ExecutablePath
      if (-not $exe) { continue }
      $normExe = $exe.Trim().Replace('/', '\').ToLowerInvariant()
      if ($normExe -notmatch '^[a-z]:\\') { continue }
      $pathOk = ($aliasNorm -and $normExe -eq $aliasNorm)
      if (-not $pathOk) {
        if ($validLocs.Count -gt 0) {
          foreach ($nLoc in $validLocs) {
            if ($normExe -eq "$nLoc\app\chatgpt.exe" -or $normExe -eq "$nLoc\app\codex.exe") {
              $pathOk = $true
              break
            }
          }
        } else {
          $pathOk = ($normExe -match '^[a-z]:\\program files\\windowsapps\\openai\.codex_[^\\]+\\app\\(chatgpt|codex)\.exe$')
        }
      }
      if (-not $pathOk) { continue }
      $cmdLine = [string]$p.CommandLine
      if ($cmdLine -match '(^|\s)(app-server|mcp-server|exec|login|logout|--version|-V)(\s|$)') { continue }
      $sidVal = ''
      try {
        $sidRes = Invoke-CimMethod -InputObject $p -MethodName GetOwnerSid -ErrorAction SilentlyContinue
        if ($sidRes -and $sidRes.ReturnValue -eq 0) { $sidVal = [string]$sidRes.Sid }
      } catch {}
      if (-not $sidVal -or -not $sidVal.Equals($curSid, [System.StringComparison]::OrdinalIgnoreCase)) { continue }
      $gpObj = if ($winMap.ContainsKey([int]$p.ProcessId)) { $winMap[[int]$p.ProcessId] } else { $null }
      if (-not $gpObj -or -not $p.CreationDate -or [math]::Abs(($gpObj.StartTime - $p.CreationDate).TotalMilliseconds) -gt 1) { continue }
      $hwnd = if ($gpObj) { $gpObj.MainWindowHandle } else { [IntPtr]::Zero }
      $createdKey = if ($p.CreationDate) { ([datetime]$p.CreationDate).ToUniversalTime().ToString('o') } else { '' }
      $verified += [pscustomobject]@{
        Pid = [int]$p.ProcessId
        Name = [string]$p.Name
        ExecutablePath = $exe
        NormPath = $normExe
        CommandLine = $cmdLine
        SessionId = [int]$p.SessionId
        OwnerSid = $sidVal
        CreationDate = $createdKey
        MainWindowHandle = $hwnd
        HasMainWindow = ($hwnd -ne [IntPtr]::Zero)
        IsBrowserMain = ($cmdLine -notmatch '(^|\s)--type=')
        HasDebugPort = ($cmdLine -match '--remote-debugging-port')
        ProcessObject = $gpObj
      }
    }
  } catch {}
  return @($verified)
}

function Test-CodexHasDebugPortFlag {
  foreach ($p in @(Get-VerifiedCodexDesktopProcesses | Where-Object { $_.IsBrowserMain })) {
    if ($p.HasDebugPort) { return $true }
  }
  return $false
}

function Show-AtelierDialog {
  param(
    [string]$Title = 'Codex Pulse',
    [string]$Lead = '',
    [string]$Detail = '',
    [string]$Note = '',
    [string]$Tone = 'warn',
    [string]$PrimaryText = '确定',
    [string]$SecondaryText = '',
    [bool]$AutoDismissOnAttach = $false,
    [PulsePalette]$Palette = $null,
    [string]$SaveShotPath = ''
  )
  $pal = $Palette
  if (-not $pal) {
    $sysLight = Test-SystemUsesLightTheme
    $stTheme = Get-DaemonStatus
    $tName = if ($stTheme -and $stTheme.theme) { [string]$stTheme.theme } else { '' }
    $pal = [PulsePalette]::ForTheme($tName, $sysLight)
  }
  $dlg = New-Object PulseAtelierDialog($pal, $script:dpiScale, $Title, $script:pulseDisplayVersion, $Lead, $Detail, $Note, $Tone, $PrimaryText, $SecondaryText)
  $watchTimer = $null
  try {
    if ($saveShotPath) {
      $dlg.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
      $dlg.Location = New-Object System.Drawing.Point(-2400, -2400)
      $dlg.Show()
      $dlg.Refresh()
      $bmp = New-Object System.Drawing.Bitmap($dlg.Width, $dlg.Height)
      $dlg.DrawToBitmap($bmp, (New-Object System.Drawing.Rectangle(0, 0, $dlg.Width, $dlg.Height)))
      $bmp.Save($saveShotPath, [System.Drawing.Imaging.ImageFormat]::Png)
      $bmp.Dispose()
      $dlg.Close()
      return $false
    }
    if ($AutoDismissOnAttach) {
      $watchTimer = New-Object System.Windows.Forms.Timer
      $watchTimer.Interval = 600
      $watchTimer.Add_Tick({
        $sNow = Get-DaemonStatus
        if ($sNow -and $sNow.attached) {
          $watchTimer.Stop()
          $dlg.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
          $dlg.Close()
        }
      })
      $watchTimer.Start()
    }
    $res = $dlg.ShowDialog()
    return ($res -eq [System.Windows.Forms.DialogResult]::OK)
  } finally {
    if ($watchTimer) {
      try { $watchTimer.Stop() } catch {}
      try { $watchTimer.Dispose() } catch {}
    }
    try { $dlg.Dispose() } catch {}
  }
}

function Wait-PulseRestartStep($Dialog, $Processes, [int]$TimeoutMs = 0) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  while ($Dialog.Visible) {
    [Windows.Forms.Application]::DoEvents()
    if (-not $Dialog.Visible) { break }
    if ($Processes.Count -and -not @($Processes | Where-Object { -not $_.ProcessObject.HasExited }).Count) { return 'gone' }
    if ($Dialog.Requested) { return 'yes' }
    if ($TimeoutMs -and $clock.ElapsedMilliseconds -ge $TimeoutMs) { return 'timeout' }
    Start-Sleep -Milliseconds 40
  }
  return 'cancel'
}

function New-PulseRestartDialog($Palette, [switch]$AfterUpdate) {
  if ($AfterUpdate) {
    $dlg = New-Object PulseAtelierDialog($Palette, $script:dpiScale, '恢复 Codex Pulse', $script:pulseDisplayVersion, 'Codex 已更新，需要重启一次', "请先保存草稿，等任务结束后再重启。`n取消后可继续工作，稍后用插件版快捷方式恢复。", '不会自动强制结束 Codex', 'warn', '重启并恢复 Pulse', '取消')
    $dlg.UpdateRecovery = $true
  } else {
    $dlg = New-Object PulseAtelierDialog($Palette, $script:dpiScale, '重启 Codex 并挂载 Pulse', $script:pulseDisplayVersion, '检测到普通版 Codex 正在运行', '请先保存工作。重启可能中断任务，强制结束会丢失未保存的内容。正常退出最多等待约 4 秒。', ' ', 'warn', '重启并挂载', '取消')
  }
  $dlg.PrepareRestart()
  if ($AfterUpdate) { $dlg.Consent.Visible = $false }
  return $dlg
}

function Set-PulseForceStep($Dialog, $Ids) {
  $Dialog.RestartStep('Codex 仍在后台运行', '强制结束可能中断任务并丢失未保存的内容。取消后不会强制结束任何进程。', "仅处理已核验的原桌面主进程  ·  PID $Ids", '强制结束并重启', $false)
}

function Test-PulseRecoveryNeeded($Status) {
  return ($Status.ok -and $Status.state -eq 'no-debug-port' -and $Status.needsRelaunch -and
    -not $Status.attached -and -not $Status.circuitOpen -and -not $Status.codexHasDebugFlag)
}

function Test-PulseSameDesktop($Current, $Original) {
  return ($Current.IsBrowserMain -and -not $Current.HasDebugPort -and $Current.Pid -eq $Original.Pid -and
    $Current.CreationDate -eq $Original.CreationDate -and $Current.NormPath -eq $Original.NormPath -and
    $Current.OwnerSid -eq $Original.OwnerSid -and $Current.SessionId -eq $Original.SessionId)
}

# Only compare a previously attached build with a verified running package.
# During an update /status may still name the previous package until reattachment.
function Update-PulseRecoveryState($Status) {
  if ($Status.attached -and $Status.state -eq 'attached') {
    $version = $null
    if ([version]::TryParse([string]$Status.codexVersion, [ref]$version) -and $version.Revision -ge 0) {
      $script:lastAttachedCodexVersion = $version
    }
    $script:recoveryRetries = 0
    return $false
  }
  if (-not $script:lastAttachedCodexVersion -or -not (Test-PulseRecoveryNeeded $Status)) { return $false }
  $mains = @(Get-VerifiedCodexDesktopProcesses | Where-Object IsBrowserMain)
  if ($mains.Count -ne 1 -or $mains[0].HasDebugPort) { return $false }
  if ($mains[0].NormPath -notmatch '\\openai\.codex_(\d+\.\d+\.\d+\.\d+)_[^\\]+\\app\\(?:chatgpt|codex)\.exe$') { return $false }
  $running = $null
  if (-not [version]::TryParse($Matches[1], [ref]$running) -or $running -le $script:lastAttachedCodexVersion) { return $false }
  if ($running -eq $script:lastRecoveryNotice) { return $true }
  if (-not $mains[0].HasMainWindow) {
    # The process can precede the first window. Retry on the existing tray timer.
    if ($script:recoveryRetries -ge 10) { return $false }
    $script:recoveryRetries++
    $script:notifiedNoPort = $false
    return $true
  }
  $script:lastRecoveryNotice = $running
  Invoke-SmoothRelaunchCodex -Known $mains -AfterUpdate | Out-Null
  return $true
}

function Invoke-SmoothRelaunchCodex([System.Windows.Forms.NotifyIcon]$notifyIcon = $null, $Known = $null, [switch]$AfterUpdate) {
  $st = Get-DaemonStatus
  if ($st.attached) { return $true }
  $mains = if ($null -ne $Known) { $Known } else { Get-VerifiedCodexDesktopProcesses }
  $original = @($mains | Where-Object { $_.IsBrowserMain -and $_.CreationDate -and $_.ProcessObject })
  if ($AfterUpdate -and ($original.Count -ne 1 -or -not $original[0].HasMainWindow -or
      -not (Test-PulseRecoveryNeeded $st))) { return $false }
  if (-not $original.Count -or @($original | Where-Object HasDebugPort).Count) {
    Invoke-DaemonAction 'fastPoll' | Out-Null
    return $false
  }
  $owner = $false
  $guard = [Threading.Mutex]::new($true,'Local\CodexPulseRestart',[ref]$owner)
  if (-not $owner -or $script:restarting) { if ($owner) { $guard.ReleaseMutex() }; $guard.Dispose(); return $false }
  $script:restarting = $true
  $dlg = $null
  try {
    $dlg = New-PulseRestartDialog ([PulsePalette]::ForTheme([string]$st.theme, (Test-SystemUsesLightTheme))) -AfterUpdate:$AfterUpdate
    $watch = @()
    if ($AfterUpdate) { $watch = $original }
    $dlg.Show()
    if ((Wait-PulseRestartStep $dlg $watch) -ne 'yes') { return $false }
    $auto = -not $AfterUpdate -and $dlg.Consent.Checked
    $dlg.RestartStep('准备重启', '正在确认官方启动入口和原窗口。', '取消可停止后续操作', '准备中…', $true)
    Initialize-PulseActivation
    $appId = Get-PulseCodexAppId
    if (-not $appId) { throw '找不到官方启动入口，请检查 Codex 桌面版是否已安装并注册。' }
    if ($AfterUpdate) {
      $current = @(Get-VerifiedCodexDesktopProcesses | Where-Object IsBrowserMain)
      if ($current.Count -ne 1 -or -not $current[0].HasMainWindow -or
          -not (Test-PulseSameDesktop $current[0] $original[0]) -or $original[0].ProcessObject.HasExited) { return $false }
      $original = $current
    }
    $latest = Get-DaemonStatus
    if ($latest.attached) { return $true }
    if ($AfterUpdate -and -not (Test-PulseRecoveryNeeded $latest)) { return $false }
    [Windows.Forms.Application]::DoEvents()
    if (-not $dlg.Visible) { return $false }
    $dlg.RestartStep('正在等待 Codex 退出', '已请求正常关闭，请稍候。', $(if ($auto) {'约 4 秒后将强制结束仍在运行的原进程'} else {'超时后由你决定是否强制结束'}), '等待中…', $true)
    foreach ($p in $original) {
      if ($p.HasMainWindow -and -not $p.ProcessObject.HasExited) { [void]$p.ProcessObject.CloseMainWindow() }
    }
    $result = Wait-PulseRestartStep $dlg $original 4000
    if ($result -eq 'timeout') {
      $alive = @($original | Where-Object { -not $_.ProcessObject.HasExited })
      if (-not $alive.Count) { $result = 'gone' }
      elseif ($auto) { $result = 'yes' }
      else {
        Set-PulseForceStep $dlg ($alive.Pid -join ', ')
        $result = Wait-PulseRestartStep $dlg $alive
      }
      if ($result -eq 'yes') {
        $dlg.RestartStep('正在核验原进程', '仅结束身份一致的原桌面主进程。', '独立 CLI 和其他实例不受影响', '核验中…', $true)
        $verified = @(Get-VerifiedCodexDesktopProcesses)
        [Windows.Forms.Application]::DoEvents()
        if (-not $dlg.Visible) { return $false }
        foreach ($p in $alive) {
          $match = @($verified | Where-Object { Test-PulseSameDesktop $_ $p })
          if ($p.ProcessObject.HasExited) { continue }
          if ($match.Count -ne 1) { throw '进程身份已变化，已停止重启。' }
          # Pin a handle and compare its creation time before terminating that exact instance.
          $target = $match[0].ProcessObject
          if (-not $target.Handle -or $target.StartTime -ne $p.ProcessObject.StartTime -or $target.HasExited) { throw '原进程已变化。' }
          $target.Kill()
        }
        $result = Wait-PulseRestartStep $dlg $original 3000
        if ($result -eq 'timeout') { throw '原进程未退出，请检查任务管理器。' }
      }
    }
    if ($result -ne 'gone') { return $false }
    if ($AfterUpdate -and @(Get-VerifiedCodexDesktopProcesses | Where-Object IsBrowserMain).Count) {
      Invoke-DaemonAction 'fastPoll' | Out-Null
      return $false
    }
    Invoke-DaemonAction 'prepareLaunch' | Out-Null
    Start-PulseDesktopClient -AppId $appId | Out-Null
    return $true
  } catch {
    if ($dlg -and $dlg.Visible) {
      $dlg.RestartStep('本次重启已停止', $_.Exception.Message, '请检查后再从插件版快捷方式启动。', '关闭', $false)
      Wait-PulseRestartStep $dlg @() | Out-Null
    }
    return $false
  } finally {
    if ($dlg) { $dlg.Dispose() }
    $script:restarting = $false
    $guard.ReleaseMutex()
    $guard.Dispose()
  }
}

function Test-AutoStartEnabled {
  try {
    $v = (Get-ItemProperty -Path $runRegPath -Name $runRegName -ErrorAction SilentlyContinue).$runRegName
    return [bool]$v
  } catch { return $false }
}

function Set-AutoStart([bool]$enable) {
  if ($enable) {
    $vbs = Join-Path $PSScriptRoot 'launch-tray.vbs'
    if (Test-Path -LiteralPath $vbs) {
      $cmd = "wscript.exe //nologo `"$vbs`""
    } else {
      $cmd = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -NoLaunchCodex"
    }
    Set-ItemProperty -Path $runRegPath -Name $runRegName -Value $cmd
  } else {
    Remove-ItemProperty -Path $runRegPath -Name $runRegName -ErrorAction SilentlyContinue
  }
}

# Build Atelier menu + header factory (reusable for live tray and visual QA preview)
function New-AtelierTrayUi([PulsePalette]$palette) {
  $sc = $script:dpiScale
  $menuW = [int][Math]::Round(304 * $sc)
  $rowH = [int][Math]::Round(34 * $sc)
  $sepH = [int][Math]::Round(10 * $sc)

  $menu = New-Object PulseAtelierMenu($palette, $sc)

  $headerCtrl = New-Object PulseHeaderControl($palette, $sc)
  $headerCtrl.Version = $script:pulseDisplayVersion
  $headerHost = New-Object System.Windows.Forms.ToolStripControlHost($headerCtrl)
  $headerHost.AutoSize = $false
  $headerHost.Size = $headerCtrl.Size
  $headerHost.Margin = [System.Windows.Forms.Padding]::Empty
  $headerHost.Padding = [System.Windows.Forms.Padding]::Empty

  function New-Item([string]$text, [string]$iconKey, [string]$kbd, [bool]$primary = $false, [bool]$toggle = $false, [bool]$danger = $false) {
    $mi = New-Object System.Windows.Forms.ToolStripMenuItem($text)
    $mi.AutoSize = $false
    $mi.Margin = [System.Windows.Forms.Padding]::Empty
    $mi.Padding = [System.Windows.Forms.Padding]::Empty
    $mi.Size = New-Object System.Drawing.Size($menuW, $rowH)
    $mi.Tag = New-Object PulseMenuMeta($iconKey, $kbd, $primary, $toggle, $danger)
    return $mi
  }

  function New-Sep {
    $sp = New-Object System.Windows.Forms.ToolStripSeparator
    $sp.AutoSize = $false
    $sp.Margin = [System.Windows.Forms.Padding]::Empty
    $sp.Size = New-Object System.Drawing.Size($menuW, $sepH)
    return $sp
  }

  $miOpen = New-Item '打开脉冲星台' 'sparkle' 'Alt+P' $true $false $false
  $miPets = New-Item '像素伙伴显隐' 'cat' 'Alt+M' $false $false $false
  $miBar = New-Item '状态条模式切换' 'optics' 'Alt+B' $false $false $false
  $miFocus = New-Item '沉浸专注模式' 'focus' '' $false $true $false
  $miFocus.CheckOnClick = $true
  $miQuota = New-Item '刷新官方配额' 'refresh' '同步' $false $false $false
  $miReattach = New-Item '重新挂载插件' 'plug' '热载' $false $false $false

  $miAuto = New-Item '开机静默自启动' 'autostart' '' $false $true $false
  $miAuto.CheckOnClick = $true
  $miAuto.Checked = Test-AutoStartEnabled
  $miShortcut = New-Item '创建桌面快捷方式' 'shortcut' '' $false $false $false
  $miDiag = New-Item '环境状态自检' 'diag' '' $false $false $false
  $miFolder = New-Item '打开插件目录' 'folder' '' $false $false $false

  $miExit = New-Item '退出 Codex Pulse' 'power' '' $false $false $true

  $menu.Items.AddRange(@(
    $headerHost,
    (New-Sep),
    $miOpen, $miPets, $miBar, $miFocus, $miQuota, $miReattach,
    (New-Sep),
    $miAuto, $miShortcut, $miDiag, $miFolder,
    (New-Sep),
    $miExit
  ))

  return @{
    Menu = $menu
    Header = $headerCtrl
    Open = $miOpen
    Pets = $miPets
    Bar = $miBar
    Focus = $miFocus
    Quota = $miQuota
    Reattach = $miReattach
    Auto = $miAuto
    Shortcut = $miShortcut
    Diag = $miDiag
    Folder = $miFolder
    Exit = $miExit
  }
}

function Show-AtelierDiagCard([PulsePalette]$palette, $st, [string]$saveShotPath = '') {
  $prefsFile = Join-Path $stateDir 'prefs.json'
  $prefsTxt = if (Test-Path -LiteralPath $prefsFile) {
    $fi = Get-Item -LiteralPath $prefsFile
    "已同步 ($([Math]::Round($fi.Length / 1KB, 1)) KiB · $($fi.LastWriteTime.ToString('MM-dd HH:mm')))"
  } else { '尚未生成（更改设置后自动同步）' }
  $autoTxt = if (Test-AutoStartEnabled) { '已开启 (静默)' } else { '未开启' }
  $dTxt = if ($st -and $st.ok) { "$($script:pulseDisplayVersion) · PID $($st.pid) · $($st.state)" } else { '未运行' }
  $winCnt = if ($st -and $st.attachedCount) { [int]$st.attachedCount } elseif ($st -and $st.attached) { 1 } else { 0 }
  $portTxt = if ($st -and $st.codexPort) { "127.0.0.1:$($st.codexPort) · 已挂载 $winCnt 窗" } else { '等待 Codex 调试端口' }
  $cxVerTxt = if ($st -and $st.codexVersion -and $st.codexVersion -ne 'unknown') { "OpenAI Codex v$($st.codexVersion)" } else { '等待客户端探测' }

  $rows = New-Object 'string[,]' 6, 2
  $rows[0, 0] = '托盘版本'; $rows[0, 1] = "Codex Pulse $($script:pulseDisplayVersion) (Atelier)"
  $rows[1, 0] = 'Codex 版本'; $rows[1, 1] = $cxVerTxt
  $rows[2, 0] = '后台守护'; $rows[2, 1] = $dTxt
  $rows[3, 0] = '挂载通道'; $rows[3, 1] = $portTxt
  $rows[4, 0] = '本机配置'; $rows[4, 1] = $prefsTxt
  $rows[5, 0] = '自启目录'; $rows[5, 1] = "$autoTxt · $root"

  $payload = "Codex Pulse $($script:pulseDisplayVersion)`r`nCodex 版本: $cxVerTxt`r`n后台守护: $dTxt`r`n挂载通道: $portTxt`r`n本机配置: $prefsTxt`r`n开机自启: $autoTxt`r`n插件目录: $root"
  $dlg = New-Object PulseDiagForm($palette, $script:dpiScale, "Codex Pulse $($script:pulseDisplayVersion) · 环境状态自检", $rows, $payload)
  if ($saveShotPath) {
    $dlg.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
    $dlg.Location = New-Object System.Drawing.Point(-2400, -2400)
    $dlg.Show()
    $dlg.Refresh()
    $bmp = New-Object System.Drawing.Bitmap($dlg.Width, $dlg.Height)
    $dlg.DrawToBitmap($bmp, (New-Object System.Drawing.Rectangle(0, 0, $dlg.Width, $dlg.Height)))
    $bmp.Save($saveShotPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $dlg.Close()
    $dlg.Dispose()
  } else {
    $dlg.ShowDialog() | Out-Null
    $dlg.Dispose()
  }
}

function Open-PulseDesktop {
  if ($DesktopLaunch -and -not $PreviewShot) {
    try {
      $mains = @(Get-VerifiedCodexDesktopProcesses | Where-Object IsBrowserMain)
      $active = $mains | Where-Object { $_.HasDebugPort -and $_.HasMainWindow } | Select-Object -First 1
      if ($active -and (New-Object -ComObject WScript.Shell).AppActivate([int]$active.Pid)) { return }
      if ($mains.Count -and -not @($mains | Where-Object HasDebugPort).Count) {
        Initialize-TrayUi
        Invoke-SmoothRelaunchCodex -Known $mains | Out-Null
        return
      }
      if ($active -and $active.CommandLine -match 'chatgpt-desktop\.exe') { return }
      Invoke-DaemonAction 'prepareLaunch' | Out-Null
      Start-PulseDesktopClient | Out-Null
    } catch {
      $shell = New-Object -ComObject WScript.Shell
      [void]$shell.Popup('未能启动官方 Codex，请检查 Codex 桌面版是否已安装并注册。Pulse 将继续在托盘待机。', 8, 'Codex Pulse', 48)
    }
  }
}

# Run as a separate UI helper before the tray mutex. Only explicit consent emits Install.
if ($ConfirmUpdate) {
  $ErrorActionPreference = 'Stop'
  if ($ConfirmUpdate -cnotmatch '^v\d{1,6}\.\d{1,6}(\.\d{1,6})?$') { throw '无效版本号' }
  Initialize-TrayUi
  $script:pulseDisplayVersion = $ConfirmUpdate
  $params = @{
    Title='更新 Codex Pulse'; Lead='下载并安装新版本？'; Tone='upgrade'
    Detail="只重启 Pulse，保留 Codex 窗口、草稿和个人设置。`n如果新版无法连接，将尝试恢复上一版。"
    Note='杀毒软件若拦截桌面快捷方式，更新可能失败。'
    PrimaryText='下载并安装'; SecondaryText='稍后再说'
  }
  if ($PreviewShot) {
    foreach ($name in 'midnight','paper') {
      $pal = [PulsePalette]::ForTheme($name, ($name -eq 'paper'))
      Show-AtelierDialog @params -Palette $pal -SaveShotPath (Join-Path $PreviewShot "update-$name.png") | Out-Null
    }
  } elseif (Show-AtelierDialog @params) {
    [Console]::Write('Install')
  }
  exit 0
}

# Offscreen QA snapshot mode (does not touch mutex, daemon, or live tray)
if ($PreviewShot) {
  Initialize-TrayUi
  New-Item -ItemType Directory -Path $PreviewShot -Force | Out-Null
  foreach ($variant in @(
    @{ Name = 'graphite_dark'; Theme = 'midnight'; Light = $false; State = 'attached'; Badge = '已挂载 2 窗'; Today = '482K'; Sub = '37.6 t/s'; QLabel = '周额度'; QVal = '80%'; QSub = '5天 18h'; QPct = 80; Focus = $false },
    @{ Name = 'charcoal_warn'; Theme = 'obsidian'; Light = $false; State = 'no-debug-port'; Badge = '需重启挂载'; Today = '1.2M'; Sub = '$3.40'; QLabel = '周额度'; QVal = '16%'; QSub = '1天 4h'; QPct = 16; Focus = $false },
    @{ Name = 'porcelain_light'; Theme = 'paper'; Light = $true; State = 'attached'; Badge = '已挂载 :54744'; Today = '482K'; Sub = '37.6 t/s'; QLabel = '5h 额度'; QVal = '88%'; QSub = '2h 14m'; QPct = 88; Focus = $true }
  )) {
    $pal = [PulsePalette]::ForTheme($variant.Theme, $variant.Light)
    $ui = New-AtelierTrayUi $pal
    $ui.Header.State = $variant.State
    $ui.Header.StatusBadge = $variant.Badge
    $ui.Header.TodayValue = $variant.Today
    $ui.Header.TodaySub = $variant.Sub
    $ui.Header.QuotaLabel = $variant.QLabel
    $ui.Header.QuotaValue = $variant.QVal
    $ui.Header.QuotaSub = $variant.QSub
    $ui.Header.QuotaPct = $variant.QPct
    $ui.Focus.Checked = [bool]$variant.Focus
    $ui.Auto.Checked = $true
    if ($variant.State -eq 'no-debug-port') {
      $ui.Open.Text = '平滑重启并挂载'
      $ui.Open.Tag.ShortcutText = '修复'
      $ui.Reattach.Visible = $false
      $ui.Pets.Enabled = $false
      $ui.Bar.Enabled = $false
      $ui.Focus.Enabled = $false
    }
    $ui.Menu.SyncExactSize()
    $ui.Menu.Show(-2200, -2200)
    $ui.Open.Select()
    $ui.Menu.Refresh()
    [System.Windows.Forms.Application]::DoEvents()
    $bmp = New-Object System.Drawing.Bitmap($ui.Menu.Width, $ui.Menu.Height)
    $ui.Menu.DrawToBitmap($bmp, (New-Object System.Drawing.Rectangle(0, 0, $ui.Menu.Width, $ui.Menu.Height)))
    $bmp.Save((Join-Path $PreviewShot ("tray_menu_" + $variant.Name + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $ui.Menu.Close()
    $ui.Menu.Dispose()
  }
  $diagPal = [PulsePalette]::ForTheme('midnight', $false)
  $mockSt = [pscustomobject]@{ ok = $true; version = $script:pulseVer; releaseId = $script:pulseReleaseId; pid = 24412; state = 'attached'; codexPort = 54744 }
  Show-AtelierDiagCard $diagPal $mockSt (Join-Path $PreviewShot 'tray_diag_graphite.png')
  foreach ($dVar in @(
    @{ Name = 'tray_dialog_relaunch_dark.png'; Pal = [PulsePalette]::ForTheme('midnight', $false) },
    @{ Name = 'tray_dialog_relaunch_light.png'; Pal = [PulsePalette]::ForTheme('paper', $true) }
  )) {
    $dlg = New-PulseRestartDialog $dVar.Pal
    $dlg.StartPosition = 'Manual'
    $dlg.Location = [Drawing.Point]::new(-2400,-2400)
    $dlg.Show()
    foreach ($phase in 'relaunch','exit') {
      if ($phase -eq 'exit') { Set-PulseForceStep $dlg '30560' }
      $dlg.Refresh()
      $bmp = [Drawing.Bitmap]::new($dlg.Width,$dlg.Height)
      $bmpPath = Join-Path $PreviewShot ($dVar.Name.Replace('relaunch',$phase))
      $dlg.DrawToBitmap($bmp,$dlg.ClientRectangle)
      $bmp.Save($bmpPath,[Drawing.Imaging.ImageFormat]::Png)
      $bmp.Dispose()
    }
    $dlg.Dispose()
  }
  exit 0
}

# Single-instance tray mutex
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\CodexPulseTrayV4Mutex', [ref]$createdNew)
if (-not $createdNew) {
  if ($DesktopLaunch) {
    Open-PulseDesktop
    exit 0
  }
  Initialize-TrayUi
  $st = Get-DaemonStatus
  if ($st -and $st.ok) {
    if ($st.attached) {
      Invoke-DaemonAction 'open' | Out-Null
    } elseif (Test-CodexHasDebugPortFlag) {
      Invoke-DaemonAction 'fastPoll' | Out-Null
    } elseif ($st.state -eq 'no-debug-port' -or $st.needsRelaunch) {
      Invoke-SmoothRelaunchCodex | Out-Null
    } else {
      if ($NoLaunchCodex) {
        Invoke-DaemonAction 'fastPoll' | Out-Null
      } else {
        $rr = Invoke-DaemonAction 'reattach'
        if ($rr -and $rr.reason -eq 'already-running-without-debug-port' -and -not (Test-CodexHasDebugPortFlag)) {
          Invoke-SmoothRelaunchCodex | Out-Null
        }
      }
    }
  }
  exit 0
}

$script:nodeRuntimeFailed = $false
$script:nodeRuntimePrompted = $false

function Test-NodeRuntime {
  $candidates = @()
  try {
    $cmd = Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd -and $cmd.Source -and (Test-Path -LiteralPath $cmd.Source)) { $candidates += $cmd.Source }
  } catch {}
  foreach ($p in @(
    (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
  )) {
    if ($p -and (Test-Path -LiteralPath $p) -and ($candidates -notcontains $p)) { $candidates += $p }
  }
  $bestPath = $null
  $bestVer = ''
  $bestMajor = 0
  foreach ($exe in $candidates) {
    try {
      $verOut = (& $exe -v 2>$null | Select-Object -First 1)
      $ver = ([string]$verOut).Trim()
      if ($ver -match '^v(\d+)') {
        $maj = [int]$Matches[1]
        if ($maj -ge 22) {
          return @{ Ok = $true; Path = $exe; Version = $ver; Major = $maj }
        }
        if ($maj -gt $bestMajor) {
          $bestPath = $exe; $bestVer = $ver; $bestMajor = $maj
        }
      }
    } catch {}
  }
  return @{ Ok = $false; Path = $bestPath; Version = $bestVer; Major = $bestMajor }
}

function Test-DaemonLockProcessAlive {
  if (-not (Test-Path -LiteralPath $lockPath)) { return @{ Alive = $false; Pid = 0; Port = 0 } }
  try {
    $j = Get-Content -LiteralPath $lockPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $dpid = [int]$j.pid
    $dport = [int]$j.controlPort
    if ($dpid -le 0) { return @{ Alive = $false; Pid = 0; Port = $dport } }
    $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$dpid" -ErrorAction SilentlyContinue
    if ($cim -and ([string]$cim.Name) -like 'node*' -and ([string]$cim.CommandLine) -like '*pulse-daemon.cjs*') {
      return @{ Alive = $true; Pid = $dpid; Port = $dport }
    }
  } catch {}
  return @{ Alive = $false; Pid = 0; Port = 0 }
}

function Start-HiddenDaemon([switch]$DeferVisibility) {
  if (Get-DaemonStatus) { return $null }
  if ((Test-DaemonLockProcessAlive).Alive) { return $null }
  $nr = Test-NodeRuntime
  if (-not $nr.Ok) {
    Initialize-TrayUi
    $script:nodeRuntimeFailed = $true
    if (-not $script:nodeRuntimePrompted) {
      $script:nodeRuntimePrompted = $true
      $leadMsg = if ($nr.Version) { "当前检测到 Node.js $($nr.Version)，低于最低要求 (v22+)" } else { '未在本机检测到 Node.js 运行环境' }
      $dlgRes = Show-AtelierDialog `
        -Title '需要 Node.js 22 或更高版本' `
        -Lead $leadMsg `
        -Detail 'Codex Pulse 后台挂载守护依赖 Node.js 22+ 原生 WebSocket（零第三方依赖）。安装完成后重新双击启动即可自动挂载。' `
        -Note '可在 Windows 终端执行：winget install OpenJS.NodeJS.LTS' `
        -Tone 'warn' `
        -PrimaryText '复制 winget 命令' `
        -SecondaryText '稍后再说'
      if ($dlgRes) {
        try { [System.Windows.Forms.Clipboard]::SetText('winget install OpenJS.NodeJS.LTS') } catch {}
      }
    }
    return $null
  }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $nr.Path
  $argsList = @("`"$daemonScript`"", '--silent')
  if ($NoLaunchCodex) { $argsList += '--attach-only' }
  $psi.Arguments = ($argsList -join ' ')
  $psi.WorkingDirectory = $root
  $psi.UseShellExecute = $false
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.EnvironmentVariables['PULSE_TRAY_VISIBILITY'] = '1'
  $psi.CreateNoWindow = $true
  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  try {
    $child = [System.Diagnostics.Process]::Start($psi)
    if (-not $DeferVisibility) {
      Initialize-TrayUi
      [CodexPulse.WindowVisibility]::Start($child)
    }
    return $child
  } catch { return $null }
}

# Dynamic DPI-crisp 3-state tray icon cache with clean DestroyIcon lifecycle
$script:iconCache = @{}
$script:iconHandles = @{}
$script:curIconState = ''

function Get-StateTrayIcon([string]$state) {
  $key = if ($state -eq 'attached') { 'attached' } elseif ($state -eq 'no-debug-port') { 'warning' } else { 'waiting' }
  if ($script:iconCache.ContainsKey($key)) { return $script:iconCache[$key] }
  $sz = [int][Math]::Max(16, [Math]::Min(48, [Math]::Round(16 * $script:dpiScale)))
  if ($sz -lt 20 -and $script:dpiScale -gt 1.1) { $sz = 24 }
  $hOut = [IntPtr]::Zero
  $ic = [PulseGfx]::CreateTrayIcon($sz, $key, [ref]$hOut)
  $script:iconCache[$key] = $ic
  $script:iconHandles[$key] = $hOut
  return $ic
}

function Dispose-TrayIcons {
  foreach ($k in @($script:iconCache.Keys)) {
    try { $script:iconCache[$k].Dispose() } catch {}
  }
  foreach ($k in @($script:iconHandles.Keys)) {
    try { if ($script:iconHandles[$k] -ne [IntPtr]::Zero) { [PulseWin32]::DestroyIcon($script:iconHandles[$k]) | Out-Null } } catch {}
  }
  $script:iconCache.Clear()
  $script:iconHandles.Clear()
}

if ($DesktopLaunch) { $NoLaunchCodex = $true }
# Prepare the daemon first. Compile the tray UI while the packaged client
# starts. The native-client restart prompt initializes its own UI on demand.
$script:daemonProc = Start-HiddenDaemon -DeferVisibility
if ($script:nodeRuntimeFailed) {
  try { $mutex.ReleaseMutex() } catch {}
  try { $mutex.Dispose() } catch {}
  exit 1
}
Open-PulseDesktop
Initialize-TrayUi
if ($script:daemonProc -and -not $script:daemonProc.HasExited) {
  [CodexPulse.WindowVisibility]::Start($script:daemonProc)
}
$script:lastState = ''
$script:lastThemeKey = ''
$script:notifiedNoPort = $false
$script:lastAttachedCodexVersion = $null
$script:lastRecoveryNotice = $null
$script:recoveryRetries = 0

$initPalette = [PulsePalette]::ForTheme('', (Test-SystemUsesLightTheme))
$script:curPalette = $initPalette
$ui = New-AtelierTrayUi $initPalette

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = Get-StateTrayIcon 'waiting'
$script:curIconState = 'waiting'
$tray.Text = "Codex Pulse $($script:pulseDisplayVersion) · 脉冲星台静默待机"
$tray.ContextMenuStrip = $ui.Menu
$tray.Visible = $true

$invokePrimary = {
  $st = Get-DaemonStatus
  if ($st -and $st.attached) {
    Invoke-DaemonAction 'open' | Out-Null
  } elseif ($st -and ($st.state -eq 'no-debug-port' -or $st.needsRelaunch)) {
    Invoke-SmoothRelaunchCodex $tray | Out-Null
  } else {
    $r = Invoke-DaemonAction 'reattach'
    if ($r -and $r.reason -eq 'already-running-without-debug-port') {
      Invoke-SmoothRelaunchCodex $tray | Out-Null
    } else {
      $tray.ShowBalloonTip(3000, "Codex Pulse $($script:pulseDisplayVersion)", '正在拉起官方 Codex，窗口打开后将自动挂载插件...', [System.Windows.Forms.ToolTipIcon]::Info)
    }
  }
}

$ui.Header.add_HeaderClicked({
  $ui.Menu.Close()
  & $invokePrimary
})
$ui.Open.Add_Click($invokePrimary)
$ui.Pets.Add_Click({ Invoke-DaemonAction 'togglePets' | Out-Null })
$ui.Bar.Add_Click({ Invoke-DaemonAction 'toggleBar' | Out-Null })
$ui.Focus.Add_Click({ Invoke-DaemonAction 'toggleFocus' | Out-Null })
$ui.Quota.Add_Click({
  Invoke-DaemonAction 'refreshQuota' | Out-Null
  $tray.ShowBalloonTip(2000, "Codex Pulse $($script:pulseDisplayVersion)", '已触发官方配额实时同步。', [System.Windows.Forms.ToolTipIcon]::Info)
})
$ui.Reattach.Add_Click({
  $st = Get-DaemonStatus
  if (-not $st) {
    $script:daemonProc = Start-HiddenDaemon
    return
  }
  if ($st.state -eq 'no-debug-port' -or $st.needsRelaunch) {
    Invoke-SmoothRelaunchCodex $tray | Out-Null
    return
  }
  $r = Invoke-DaemonAction 'reattach'
  if ($r -and $r.reason -eq 'already-running-without-debug-port') {
    Invoke-SmoothRelaunchCodex $tray | Out-Null
  } elseif ($r -and $r.action -eq 'launched') {
    $tray.ShowBalloonTip(3000, "Codex Pulse $($script:pulseDisplayVersion)", '已拉起官方 Codex，正在自动挂载插件...', [System.Windows.Forms.ToolTipIcon]::Info)
  } elseif ($r -and $r.action -eq 'attached') {
    $msgAtt = if ($r.reloaded) { '已热重载最新构建并重新挂载官方 Codex！' } else { '已重新挂载官方 Codex 页面！' }
    $tray.ShowBalloonTip(2500, "Codex Pulse $($script:pulseDisplayVersion)", $msgAtt, [System.Windows.Forms.ToolTipIcon]::Info)
  }
})
$ui.Shortcut.Add_Click({
  try {
    $lnk = Install-PulseDesktopShortcut -InstallRoot $root -StateDir $stateDir
    $tray.ShowBalloonTip(4000, "Codex Pulse $($script:pulseDisplayVersion)", "已创建桌面快捷方式，双击可同时启动 Codex 与插件。", [System.Windows.Forms.ToolTipIcon]::Info)
  } catch {
    $tray.ShowBalloonTip(4000, "Codex Pulse $($script:pulseDisplayVersion)", '未能创建桌面快捷方式。请检查桌面写入权限和杀毒软件的拦截记录。', [System.Windows.Forms.ToolTipIcon]::Warning)
  }
})
$ui.Auto.Add_Click({ Set-AutoStart $ui.Auto.Checked })
$ui.Folder.Add_Click({ Start-Process explorer.exe "`"$root`"" })
$ui.Diag.Add_Click({
  $st = Get-DaemonStatus
  Show-AtelierDiagCard $script:curPalette $st
})
$ui.Exit.Add_Click({
  Invoke-DaemonAction 'exit' 5 | Out-Null
  if ($script:daemonProc -and -not $script:daemonProc.HasExited) {
    $gracefulExited = $false
    try { $gracefulExited = $script:daemonProc.WaitForExit(3000) } catch {}
    if (-not $gracefulExited -and -not $script:daemonProc.HasExited) {
      try { $script:daemonProc.Kill() } catch {}
    }
  }
  $tray.Visible = $false
  $tray.Dispose()
  Dispose-TrayIcons
  [System.Windows.Forms.Application]::Exit()
})

$script:daemonFailStreak = 0
function Update-TrayStatus([bool]$allowBalloon = $true) {
  if ($script:restarting) { return }
  $st = Get-DaemonStatus
  $sysLight = Test-SystemUsesLightTheme
  $themeName = if ($st -and $st.theme) { [string]$st.theme } else { '' }
  $tKey = "$themeName|$sysLight"
  if ($tKey -ne $script:lastThemeKey) {
    $script:lastThemeKey = $tKey
    $script:curPalette = [PulsePalette]::ForTheme($themeName, $sysLight)
    $ui.Menu.ApplyPalette($script:curPalette)
    $ui.Header.UpdateTheme($script:curPalette)
  }

  $ui.Auto.Checked = Test-AutoStartEnabled

  if ($st -and $st.ok) {
    $script:daemonFailStreak = 0
    $tok = [double]($st.todayTokens)
    $tokM = if ($tok -ge 1000000) { "{0:N1}M" -f ($tok / 1000000.0) } elseif ($tok -ge 1000) { "{0:N0}K" -f ($tok / 1000.0) } else { "$([int]$tok)" }
    $curState = if ($st.state) { [string]$st.state } elseif ($st.attached) { 'attached' } else { 'waiting' }

    if ($curState -ne $script:curIconState) {
      $script:curIconState = $curState
      $tray.Icon = Get-StateTrayIcon $curState
    }

    if ($curState -eq 'attached') {
      $attCnt = if ($st.attachedCount) { [int]$st.attachedCount } else { 1 }
      $conn = if ($attCnt -gt 1) { "已挂载 $attCnt 窗" } else { "已挂载 :$($st.codexPort)" }
      $ui.Open.Text = '打开脉冲星台'
      $ui.Open.Tag.ShortcutText = 'Alt+P'
      $ui.Reattach.Text = '重新挂载插件'
      $ui.Reattach.Visible = $true
      $ui.Pets.Enabled = $true
      $ui.Bar.Enabled = $true
      $ui.Focus.Enabled = $true
      $ui.Focus.Checked = [bool]($st.focusMode)
      $script:notifiedNoPort = $false
      if ($allowBalloon -and $script:lastState -ne 'attached' -and $script:lastState -ne '') {
        $tray.ShowBalloonTip(2800, "Codex Pulse $($script:pulseDisplayVersion) 已挂载", "按 Alt+P 打开脉冲星台 · $($st.quotaLabel)", [System.Windows.Forms.ToolTipIcon]::Info)
      }
      Update-PulseRecoveryState $st | Out-Null
    } elseif ($curState -eq 'no-debug-port') {
      $conn = '需重启挂载'
      $ui.Open.Text = '平滑重启并挂载'
      $ui.Open.Tag.ShortcutText = '修复'
      $ui.Reattach.Visible = $false
      $ui.Pets.Enabled = $false
      $ui.Bar.Enabled = $false
      $ui.Focus.Enabled = $false
      if ($allowBalloon -and -not $script:notifiedNoPort) {
        $script:notifiedNoPort = $true
        if (-not (Update-PulseRecoveryState $st)) {
          $tray.ShowBalloonTip(5000, "Codex Pulse $($script:pulseDisplayVersion) · 未开启插件端口", '请保存草稿，右键 Pulse 托盘图标，选择「平滑重启并挂载」。', [System.Windows.Forms.ToolTipIcon]::Warning)
        }
      }
    } else {
      $conn = '静默待机'
      $ui.Open.Text = '启动官方 Codex'
      $ui.Open.Tag.ShortcutText = '拉起'
      $ui.Reattach.Visible = $false
      $ui.Pets.Enabled = $false
      $ui.Bar.Enabled = $false
      $ui.Focus.Enabled = $false
      $script:notifiedNoPort = $false
    }

    # Update Atelier Header telemetry
    $ui.Header.State = $curState
    $ui.Header.StatusBadge = $conn
    $ui.Header.TodayValue = $tokM
    $spd = [double]($st.speed)
    $cost = [double]($st.todayCostUsd)
    $sessCost = [double]($st.sessionCostUsd)
    $curKey = [string]$st.currency
    $curSym = switch ($curKey) { 'cny' { '¥' } 'eur' { '€' } 'jpy' { '¥' } default { '$' } }
    $curMul = switch ($curKey) { 'cny' { 7.24 } 'eur' { 0.92 } 'jpy' { 154.0 } default { 1.0 } }
    $fmtTrayCost = {
      param([double]$usd)
      $v = $usd * $curMul
      if ($curKey -eq 'jpy') { return ("{0}{1:N0}" -f $curSym, [Math]::Round($v)) }
      if ($v -ge 100) { return ("{0}{1:N1}" -f $curSym, $v) }
      return ("{0}{1:N2}" -f $curSym, $v)
    }
    $ui.Header.TodaySub = if ($spd -gt 0.5) { "{0:N1} t/s" -f $spd } elseif ($cost -gt 0.004) { (& $fmtTrayCost $cost) } elseif ($sessCost -gt 0.004) { "会话 $(& $fmtTrayCost $sessCost)" } elseif ($st.todayRequests -gt 0) { "$($st.todayRequests) 次" } else { '待机' }
    $qWin = if ($st.quotaWindowLabel) { [string]$st.quotaWindowLabel } else { '周额度' }
    $ui.Header.QuotaLabel = $qWin
    $qCd = ''
    $qWinArr = @($st.quotaWindows)
    if ($qWinArr.Count -gt 0 -and $qWinArr[0].countdown) {
      $qCd = [string]$qWinArr[0].countdown
    } elseif ($st.quotaResetLabel) {
      $qCd = ([string]$st.quotaResetLabel -replace '^[^·]*·\s*', '' -replace '\s*后重置$', '')
    }
    $ui.Header.QuotaSub = $qCd
    if ($null -ne $st.quotaPercent) {
      $qPct = [int][Math]::Round([double]$st.quotaPercent)
      $ui.Header.QuotaPct = $qPct
      $ui.Header.QuotaValue = "$qPct%"
    } else {
      $ui.Header.QuotaPct = -1
      $ui.Header.QuotaValue = '—'
    }
    $ui.Header.Invalidate()

    if ($allowBalloon -and $st.alerts) {
      $ackedIds = New-Object System.Collections.Generic.List[string]
      foreach ($al in @($st.alerts)) {
        if ($al -and $al.body) {
          $icon = if ($al.level -eq 'warning') { [System.Windows.Forms.ToolTipIcon]::Warning } else { [System.Windows.Forms.ToolTipIcon]::Info }
          $ttl = if ($al.title) { [string]$al.title } else { "Codex Pulse $($script:pulseDisplayVersion)" }
          try {
            $tray.ShowBalloonTip(4500, $ttl, [string]$al.body, $icon)
            if ($al.id) { [void]$ackedIds.Add([string]$al.id) }
          } catch {}
        }
      }
      if ($ackedIds.Count -gt 0) {
        $idsCsv = [Uri]::EscapeDataString(($ackedIds -join ','))
        [void](Invoke-DaemonAction "ackAlerts&ids=$idsCsv" 2)
      }
    }

    $script:lastState = $curState
    $tip = "Codex Pulse $($script:pulseDisplayVersion)`n$conn · 今日 $tokM`n$($st.quotaLabel)"
    if ($tip.Length -gt 63) { $tip = $tip.Substring(0, 63) }
    $tray.Text = $tip
  } else {
    $script:daemonFailStreak += 1
    $handleExited = ($null -ne $script:daemonProc) -and ($script:daemonProc.HasExited)
    $lockInfo = Test-DaemonLockProcessAlive
    $lockAlive = [bool]$lockInfo.Alive
    $confirmedDead = $handleExited -and (-not $lockAlive)
    $shouldRestart = (-not $lockAlive) -and ($confirmedDead -or ($script:daemonFailStreak -ge 3))
    $ui.Header.State = 'waiting'
    $ui.Header.StatusBadge = if ($shouldRestart) { '启动守护中' } else { '同步中' }
    $ui.Header.TodayValue = '—'
    $ui.Header.TodaySub = ''
    $ui.Header.QuotaValue = '—'
    $ui.Header.QuotaSub = ''
    $ui.Header.QuotaPct = -1
    $ui.Header.Invalidate()
    if ($shouldRestart) {
      $script:daemonFailStreak = 0
      $script:daemonProc = Start-HiddenDaemon
    }
  }
}

$ui.Menu.Add_Opening({
  Update-TrayStatus $false
  $ui.Menu.SyncExactSize()
})
$tray.Add_DoubleClick($invokePrimary)

# Fast initial check after daemon boots, then calm 3s status sync
$bootTimer = New-Object System.Windows.Forms.Timer
$bootTimer.Interval = 1500
$bootTimer.Add_Tick({
  $bootTimer.Stop()
  $bootTimer.Dispose()
  Update-TrayStatus $true
})
$bootTimer.Start()

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 3000
$timer.Add_Tick({ Update-TrayStatus $true })
$timer.Start()

[System.Windows.Forms.Application]::Run()
$timer.Stop()
Dispose-TrayIcons
try { $mutex.ReleaseMutex() } catch {}
$mutex.Dispose()
