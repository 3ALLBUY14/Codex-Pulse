// Runs on a worker in the existing Windows tray. Only geometry and covered
// flags for the requested Codex process leave the worker. No titles or pixels.
namespace CodexPulse {
  using System;
  using System.Collections.Generic;
  using System.Drawing;
  using System.IO;
  using System.Runtime.InteropServices;
  using System.Text;
  using System.Threading;
  using System.Windows.Forms;

  public static class WindowVisibility {
    [StructLayout(LayoutKind.Sequential)]
    struct Rect {
      public int L, T, R, B;
      public Rectangle Bounds { get { return Rectangle.FromLTRB(L,T,R,B); } }
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Pt { public int X,Y; }
    delegate bool Visitor(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visitor f, IntPtr data);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder name, int max);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rect r);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Pt pt);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int index);
    [DllImport("user32.dll")] static extern bool GetLayeredWindowAttributes(IntPtr h, out uint key, out byte alpha, out uint flags);
    [DllImport("user32.dll")] static extern int GetWindowRgn(IntPtr h, IntPtr region);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int l, int t, int r, int b);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out Rect value,int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out int value,int size);

    static bool Cloaked(IntPtr h) {
      int value;
      return DwmGetWindowAttribute(h,14,out value,4)==0 && value!=0;
    }

    static bool Opaque(IntPtr h) {
      int ex=GetWindowLong(h,-20);
      if ((ex & 0x20)!=0) return false; // click-through overlays
      if ((ex & 0x80000)==0) return true;
      uint key,flags; byte alpha;
      return GetLayeredWindowAttributes(h,out key,out alpha,out flags) && (flags&3)==2 && alpha==255;
    }

    // Subtract only opaque pixels in front of the client area. DWM frame
    // bounds exclude invisible resize borders. Respect non-rectangular windows.
    static bool Covered(Rectangle area, List<IntPtr> above) {
      using (var visible=new Region(area))
      using (var desk=new Region(Rectangle.Empty))
      using (var matrix=new System.Drawing.Drawing2D.Matrix()) {
        foreach (var screen in Screen.AllScreens) desk.Union(screen.Bounds);
        visible.Intersect(desk);
        foreach (var h in above) {
          Rect outer,frame;
          if (!GetWindowRect(h,out outer) || !area.IntersectsWith(outer.Bounds) || !Opaque(h) || Cloaked(h)) continue;
          if (DwmGetWindowAttribute(h,9,out frame,16)!=0) frame=outer;
          if (!area.IntersectsWith(frame.Bounds)) continue;
          var region=CreateRectRgn(0,0,0,0);
          if (region==IntPtr.Zero) continue;
          try {
            int kind=GetWindowRgn(h,region);
            if (kind==0) visible.Exclude(frame.Bounds);
            else if (kind>1) {
              using (var cut=Region.FromHrgn(region)) {
                cut.Translate(outer.L,outer.T);
                cut.Intersect(frame.Bounds);
                visible.Exclude(cut);
              }
            }
          } finally { DeleteObject(region); }
          if (visible.GetRegionScans(matrix).Length==0) return true;
        }
        return visible.GetRegionScans(matrix).Length==0;
      }
    }

    public static string Sample(uint target) {
      var rows=new List<string>();
      var above=new List<IntPtr>();
      IntPtr front=GetForegroundWindow();
      EnumWindows(delegate(IntPtr h, IntPtr data) {
        if (!IsWindowVisible(h) || IsIconic(h)) return true;
        uint pid;
        GetWindowThreadProcessId(h,out pid);
        if (pid==target) {
          var name=new StringBuilder(64);
          GetClassName(h,name,name.Capacity);
          if (name.ToString()!="Chrome_WidgetWin_1" || (GetWindowLong(h,-20)&0x080000a0)!=0) return true;
          Rect r; Pt pt=new Pt();
          if (GetClientRect(h,out r) && r.R>=200 && r.B>=120 && ClientToScreen(h,ref pt)) {
            var area=new Rectangle(pt.X,pt.Y,r.R,r.B);
            // A disappearing window must not invalidate every other window.
            bool covered=false;
            try { covered=Cloaked(h) || Covered(area,above); } catch (ExternalException) { }
            rows.Add(String.Format(System.Globalization.CultureInfo.InvariantCulture,
              "[{0},{1},{2},{3},{4},{5},{6}]",pt.X,pt.Y,r.R,r.B,GetDpiForWindow(h),covered?1:0,h==front?1:0));
          }
        }
        above.Add(h);
        return true;
      },IntPtr.Zero);
      return "["+String.Join(",",rows.ToArray())+"]";
    }

    public static void Serve(TextReader fromNode,TextWriter toNode) {
      try {
        try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
        string line;
        while ((line=fromNode.ReadLine())!=null) {
          uint pid;
          if (!line.StartsWith("PULSE_VIEW ") || !UInt32.TryParse(line.Substring(11),out pid) || pid==0) continue;
          string state;
          try { state=Sample(pid); } catch { state="[]"; }
          toNode.WriteLine("PULSE_VIEW "+pid+" "+state);
          toNode.Flush();
        }
      } catch (IOException) { } catch (ObjectDisposedException) { } catch (InvalidOperationException) { }
    }

    public static void Start(System.Diagnostics.Process child) {
      var reader=child.StandardOutput;
      var writer=child.StandardInput;
      var worker=new Thread(new ThreadStart(delegate { Serve(reader,writer); }));
      worker.IsBackground=true;
      worker.Start();
    }
  }
}
