// Local helper for the K1 San Diego sim: serves the page on http://localhost:8377 and
// turns the sim's steering torque into DirectInput constant force on the wheel.
// Built by "Play K1 Sim.cmd" with the C# compiler that ships with Windows.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

static class DI
{
    [DllImport("dinput8.dll")]
    public static extern int DirectInput8Create(IntPtr hinst, uint ver, ref Guid iid, out IDirectInput8 di, IntPtr outer);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr GetModuleHandle(string n);
    [DllImport("winmm.dll")] public static extern uint timeBeginPeriod(uint ms);
    public static Guid IID_DI8 = new Guid("BF798031-483A-4DA2-AA99-5D64ED369700");
    public static Guid ConstantForce = new Guid("13541C20-8E33-11D0-9AD0-00A0C9A06E35");
    public static Guid SysKeyboard = new Guid("6F1D2B61-D5A0-11CF-BFC7-444553540000");

    [UnmanagedFunctionPointer(CallingConvention.StdCall)] public delegate int EnumCb(IntPtr d, IntPtr p);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct DeviceInstance
    {
        public uint size; public Guid instance, product; public uint devType;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string instanceName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string productName;
        public Guid ffDriver; public ushort usagePage, usage;
    }
    [StructLayout(LayoutKind.Sequential)] public struct ObjFormat { public IntPtr guid; public uint ofs, type, flags; }
    [StructLayout(LayoutKind.Sequential)] public struct DataFormat { public uint size, objSize, flags, dataSize, numObjs; public IntPtr objs; }
    [StructLayout(LayoutKind.Sequential)] public struct PropDword { public uint size, headerSize, obj, how, data; }
    [StructLayout(LayoutKind.Sequential)]
    public struct Effect
    {
        public uint size, flags, duration, samplePeriod, gain, triggerButton, triggerRepeat, cAxes;
        public IntPtr axes, direction, envelope; public uint cbSpecific; public IntPtr specific; public uint startDelay;
    }

    [ComImport, Guid("BF798031-483A-4DA2-AA99-5D64ED369700"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IDirectInput8
    {
        [PreserveSig] int CreateDevice(ref Guid g, out IDirectInputDevice8 dev, IntPtr outer);
        [PreserveSig] int EnumDevices(uint cls, [MarshalAs(UnmanagedType.FunctionPtr)] EnumCb cb, IntPtr p, uint flags); // COM would otherwise pass an object
    }

    [ComImport, Guid("54D41081-DC15-4833-A41B-748F73A38179"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IDirectInputDevice8
    {
        [PreserveSig] int GetCapabilities(IntPtr c);
        [PreserveSig] int EnumObjects(IntPtr cb, IntPtr p, uint f);
        [PreserveSig] int GetProperty(IntPtr prop, IntPtr h);
        [PreserveSig] int SetProperty(IntPtr prop, ref PropDword h);
        [PreserveSig] int Acquire();
        [PreserveSig] int Unacquire();
        [PreserveSig] int GetDeviceState(uint cb, IntPtr data);
        [PreserveSig] int GetDeviceData(uint cb, IntPtr d, IntPtr n, uint f);
        [PreserveSig] int SetDataFormat(ref DataFormat f);
        [PreserveSig] int SetEventNotification(IntPtr h);
        [PreserveSig] int SetCooperativeLevel(IntPtr hwnd, uint f);
        [PreserveSig] int GetObjectInfo(IntPtr o, uint a, uint b);
        [PreserveSig] int GetDeviceInfo(ref DeviceInstance d);
        [PreserveSig] int RunControlPanel(IntPtr h, uint f);
        [PreserveSig] int Initialize(IntPtr h, uint v, ref Guid g);
        [PreserveSig] int CreateEffect(ref Guid g, ref Effect e, out IDirectInputEffect fx, IntPtr outer);
        [PreserveSig] int EnumEffects(IntPtr cb, IntPtr p, uint t);
        [PreserveSig] int GetEffectInfo(IntPtr i, ref Guid g);
        [PreserveSig] int GetForceFeedbackState(out uint s);
        [PreserveSig] int SendForceFeedbackCommand(uint c);
    }

    [ComImport, Guid("E7E1F7C0-88D2-11D0-9AD0-00A0C9A06E35"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IDirectInputEffect
    {
        [PreserveSig] int Initialize(IntPtr h, uint v, ref Guid g);
        [PreserveSig] int GetEffectGuid(out Guid g);
        [PreserveSig] int GetParameters(IntPtr e, uint f);
        [PreserveSig] int SetParameters(ref Effect e, uint f);
        [PreserveSig] int Start(uint n, uint f);
        [PreserveSig] int Stop();
    }
}

/* Steering force = a smoothed main force + bumps. The page sends "main,b1,b2,..." once per frame; each b is 4 ms of bump. */
class Mix
{
    readonly Queue<float> q = new Queue<float>(); float target, cur, bump; double due;
    static float Lim(float f, float m) { return float.IsNaN(f) ? 0 : Math.Max(-m, Math.Min(m, f)); }
    public static float[] Parse(string s)
    {
        var p = s.Split(','); var v = new float[p.Length];
        for (int i = 0; i < p.Length; i++) if (!float.TryParse(p[i], NumberStyles.Float, CultureInfo.InvariantCulture, out v[i])) return null;
        return v;
    }
    public void Set(float[] v)
    {
        lock (q) { target = Lim(v[0], 1); for (int i = 1; i < v.Length; i++) q.Enqueue(Lim(v[i], .6f)); while (q.Count > 14) q.Dequeue(); } // never run more than 56 ms late
    }
    public float Next(double ms, bool stale)
    {
        lock (q)
        {
            if (stale) { target = 0; bump = 0; q.Clear(); }
            if (q.Count > 0 && ms - due > 12) due = ms;
            while (q.Count > 0 && ms >= due) { bump = q.Dequeue(); due += 4; }
            if (q.Count == 0 && ms - due > 12) bump *= .7f; // nothing new: fade out instead of sticking
            cur += (target - cur) * 0.45f; if (Math.Abs(cur) < 0.0005f) cur = 0; if (Math.Abs(bump) < 0.0005f) bump = 0;
            return Lim(cur + bump, 1);
        }
    }
    // checks the mixing with no wheel involved
    public static bool Test()
    {
        var m = new Mix(); bool ok = Parse("status") == null && Parse("0.5,x") == null && Parse("0.2,-0.1").Length == 2; double t = 1000; int n = 0; float lo = 9, hi = -9, x = 0;
        for (int f = 0; f < 60; f++) { m.Set(new float[] { .5f, .2f, .2f, -.2f, -.2f }); for (int i = 0; i < 4; i++, t += 4) { x = m.Next(t, false); if (f > 5) { lo = Math.Min(lo, x); hi = Math.Max(hi, x); n++; } } }
        ok &= Math.Abs(hi - .7f) < .01 && Math.Abs(lo - .3f) < .01; for (int i = 0; i < 25; i++, t += 4) x = m.Next(t, false); ok &= Math.Abs(x - .5f) < .01; // bumps fade, main force stays
        for (int i = 0; i < 30; i++, t += 4) x = m.Next(t, true); ok &= x == 0; m.Set(new float[] { 5, 9, float.NaN }); for (int i = 0; i < 30; i++, t += 4) { x = m.Next(t, false); ok &= x <= 1; }
        Console.WriteLine("Force mixing " + (ok ? "OK" : "FAILED") + ", " + lo.ToString("0.00") + " to " + hi.ToString("0.00")); return ok;
    }
}

class Wheel
{
    public string Name = ""; public string Error = "";
    DI.IDirectInput8 di; DI.IDirectInputDevice8 dev; DI.IDirectInputEffect fx; DI.Effect e; IntPtr mag; IntPtr hwnd;
    Mix mix = new Mix(); long lastMsg; int lastSent = int.MinValue;
    public volatile bool Ready; public volatile bool Quit = false;

    public Wheel(IntPtr h) { hwnd = h; }
    public void Set(float[] v) { mix.Set(v); Interlocked.Exchange(ref lastMsg, Stopwatch.GetTimestamp()); }

    static void Check(int hr, string what) { if (hr < 0) throw new Exception(what + " failed (0x" + hr.ToString("X8") + ")"); }

    static DI.DataFormat OneAxisFormat()
    {
        var o = new DI.ObjFormat { guid = IntPtr.Zero, ofs = 0, type = 0x80000000u | 0x00FFFF00u | 3u, flags = 0 };
        IntPtr p = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(DI.ObjFormat))); Marshal.StructureToPtr(o, p, false);
        return new DI.DataFormat { size = (uint)Marshal.SizeOf(typeof(DI.DataFormat)), objSize = (uint)Marshal.SizeOf(typeof(DI.ObjFormat)), flags = 1, dataSize = 4, numObjs = 1, objs = p };
    }

    void Prop(int id, uint v) { var p = new DI.PropDword { size = 20, headerSize = 16, obj = 0, how = 0, data = v }; dev.SetProperty(new IntPtr(id), ref p); }

    public static List<KeyValuePair<Guid, string>> List(DI.IDirectInput8 di)
    {
        var L = new List<KeyValuePair<Guid, string>>();
        // read the fields straight from DirectInput's memory: it must not be written back to
        DI.EnumCb cb = delegate(IntPtr d, IntPtr p) { L.Add(new KeyValuePair<Guid, string>((Guid)Marshal.PtrToStructure(new IntPtr(d.ToInt64() + 4), typeof(Guid)), Marshal.PtrToStringUni(new IntPtr(d.ToInt64() + 40 + 520)))); return 1; };
        di.EnumDevices(4, cb, IntPtr.Zero, 0x101); GC.KeepAlive(cb); return L; // game controllers, attached, force feedback
    }

    void Open()
    {
        if (di == null) Check(DI.DirectInput8Create(DI.GetModuleHandle(null), 0x0800, ref DI.IID_DI8, out di, IntPtr.Zero), "Starting DirectInput");
        var L = List(di); if (L.Count == 0) { Error = ""; return; }
        var pick = L[0]; foreach (var q in L) if (System.Text.RegularExpressions.Regex.IsMatch(q.Value, "wheel|racing|G2\\d|G9\\d\\d|PRO|moza|fanatec|simagic|simucube|T\\d{3}|TMX|TS-|TX", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) { pick = q; break; }
        Guid g = pick.Key; Check(di.CreateDevice(ref g, out dev, IntPtr.Zero), "Opening " + pick.Value);
        var f = OneAxisFormat(); Check(dev.SetDataFormat(ref f), "Reading the wheel axis");
        Check(dev.SetCooperativeLevel(hwnd, 1 | 8), "Taking control of force feedback");
        Prop(9, 0); Prop(7, 10000);                   // built-in centring spring off, device gain 100%
        Check(dev.Acquire(), "Acquiring the wheel");
        IntPtr ax = Marshal.AllocHGlobal(4), dr = Marshal.AllocHGlobal(4); mag = Marshal.AllocHGlobal(4);
        Marshal.WriteInt32(ax, 0); Marshal.WriteInt32(dr, 0); Marshal.WriteInt32(mag, 0);
        e = new DI.Effect { size = (uint)Marshal.SizeOf(typeof(DI.Effect)), flags = 0x12, duration = 0xFFFFFFFF, samplePeriod = 0, gain = 10000, triggerButton = 0xFFFFFFFF, triggerRepeat = 0, cAxes = 1, axes = ax, direction = dr, envelope = IntPtr.Zero, cbSpecific = 4, specific = mag, startDelay = 0 };
        Guid c = DI.ConstantForce; Check(dev.CreateEffect(ref c, ref e, out fx, IntPtr.Zero), "Creating the force effect");
        Check(fx.Start(1, 0), "Starting the force effect");
        Name = pick.Value; Error = ""; lastSent = int.MinValue; Ready = true; Console.WriteLine("  Force feedback on: " + Name);
    }

    void Close() { Ready = false; try { if (fx != null) { fx.Stop(); Marshal.ReleaseComObject(fx); } if (dev != null) { dev.Unacquire(); Marshal.ReleaseComObject(dev); } } catch { } fx = null; dev = null; Name = ""; }

    public void Run()
    {
        DI.timeBeginPeriod(1); int fails = 0;
        while (!Quit)
        {
            if (!Ready)
            {
                try { Open(); } catch (Exception x) { if (Error != x.Message) Console.WriteLine("  Force feedback: " + x.Message); string m = x.Message; Close(); Error = m; }
                if (!Ready) { for (int i = 0; i < 20 && !Quit; i++) Thread.Sleep(100); continue; }
            }
            // Safety: if the page stops talking for 0.2 s, let the wheel go slack
            double age = (Stopwatch.GetTimestamp() - Interlocked.Read(ref lastMsg)) / (double)Stopwatch.Frequency;
            int v = (int)(mix.Next(Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency, age > 0.2) * 10000);
            if (v != lastSent)
            {
                Marshal.WriteInt32(mag, v); int hr = fx.SetParameters(ref e, 0x100);
                if (hr < 0) { dev.Acquire(); hr = fx.Start(1, 0); if (hr < 0 && ++fails > 25) { Console.WriteLine("  Wheel disconnected."); Close(); fails = 0; continue; } }
                else { lastSent = v; fails = 0; }
            }
            Thread.Sleep(3);
        }
        Close();
    }

    // Exercises the DirectInput bindings without a wheel, using the system keyboard device
    public static int SelfTest(IntPtr hwnd)
    {
        DI.IDirectInput8 d; Check(DI.DirectInput8Create(DI.GetModuleHandle(null), 0x0800, ref DI.IID_DI8, out d, IntPtr.Zero), "DirectInput8Create");
        var ls = List(d); Console.WriteLine("DirectInput OK, force feedback devices: " + ls.Count); foreach (var q in ls) Console.WriteLine("  " + q.Value + "  " + q.Key);
        DI.IDirectInputDevice8 k; Guid g = DI.SysKeyboard; Check(d.CreateDevice(ref g, out k, IntPtr.Zero), "CreateDevice");
        var inf = new DI.DeviceInstance(); inf.size = (uint)Marshal.SizeOf(typeof(DI.DeviceInstance)); Check(k.GetDeviceInfo(ref inf), "GetDeviceInfo");
        Console.WriteLine("Device info: " + inf.productName + " (struct " + inf.size + ")");
        var f = OneAxisFormat(); Console.WriteLine("SetDataFormat 0x" + k.SetDataFormat(ref f).ToString("X8") + "  SetCooperativeLevel 0x" + k.SetCooperativeLevel(hwnd, 2 | 8).ToString("X8") + "  Acquire 0x" + k.Acquire().ToString("X8"));
        IntPtr z = Marshal.AllocHGlobal(4); Marshal.WriteInt32(z, 0);
        var e = new DI.Effect { size = (uint)Marshal.SizeOf(typeof(DI.Effect)), flags = 0x12, duration = 0xFFFFFFFF, gain = 10000, triggerButton = 0xFFFFFFFF, cAxes = 1, axes = z, direction = z, cbSpecific = 4, specific = z };
        DI.IDirectInputEffect x; Guid c = DI.ConstantForce; Console.WriteLine("CreateEffect on keyboard 0x" + k.CreateEffect(ref c, ref e, out x, IntPtr.Zero).ToString("X8") + " (an error is expected) effect struct " + e.size);
        return 0;
    }
}

static class Program
{
    const string Url = "http://localhost:8377/";
    static string rootDir; static Wheel wheel;

    static async Task Socket(HttpListenerContext c)
    {
        // only our own page may drive the wheel
        if (c.Request.Headers["Origin"] != "http://localhost:8377") { c.Response.StatusCode = 403; c.Response.Close(); return; }
        var ws = (await c.AcceptWebSocketAsync(null)).WebSocket; var buf = new byte[256]; string sent = null;
        try
        {
            while (ws.State == WebSocketState.Open)
            {
                string s = "{\"ready\":" + (wheel.Ready ? "true" : "false") + ",\"name\":\"" + Esc(wheel.Name) + "\",\"error\":\"" + Esc(wheel.Error) + "\"}";
                if (s != sent) { sent = s; await ws.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(s)), WebSocketMessageType.Text, true, CancellationToken.None); }
                var r = await ws.ReceiveAsync(new ArraySegment<byte>(buf), CancellationToken.None);
                if (r.MessageType == WebSocketMessageType.Close) break;
                float[] v = Mix.Parse(Encoding.ASCII.GetString(buf, 0, r.Count)); if (v != null) wheel.Set(v);
            }
        }
        catch { }
        wheel.Set(new float[] { 0 }); try { ws.Dispose(); } catch { }
    }
    static string Esc(string s) { return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\0", ""); }

    static void File_(HttpListenerContext c)
    {
        string p = Uri.UnescapeDataString(c.Request.Url.AbsolutePath).TrimStart('/'); if (p == "") p = "index.html";
        string full = Path.GetFullPath(Path.Combine(rootDir, p.Replace('/', '\\'))), ext = Path.GetExtension(full).ToLowerInvariant();
        string mime = ext == ".html" ? "text/html; charset=utf-8" : ext == ".js" ? "text/javascript; charset=utf-8" : ext == ".css" ? "text/css; charset=utf-8" : null;
        try
        {
            if (mime == null || !full.StartsWith(rootDir + "\\", StringComparison.OrdinalIgnoreCase) || !File.Exists(full)) c.Response.StatusCode = 404;
            else { byte[] b = File.ReadAllBytes(full); c.Response.ContentType = mime; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = b.Length; c.Response.OutputStream.Write(b, 0, b.Length); }
        }
        catch { }
        try { c.Response.Close(); } catch { }
    }

    static async Task Serve(HttpListener l)
    {
        while (l.IsListening)
        {
            HttpListenerContext c; try { c = await l.GetContextAsync(); } catch { break; }
            if (c.Request.IsWebSocketRequest) { var _ = Socket(c); } else File_(c);
        }
    }

    [STAThread]
    static int Main(string[] a)
    {
        rootDir = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..")).TrimEnd('\\');
        var form = new Form { ShowInTaskbar = false }; IntPtr h = form.Handle; // hidden owner window that DirectInput requires
        if (Array.IndexOf(a, "--mixtest") >= 0) return Mix.Test() ? 0 : 1; // no wheel involved
        if (Array.IndexOf(a, "--selftest") >= 0) return Wheel.SelfTest(h);
        var l = new HttpListener(); l.Prefixes.Add(Url);
        try { l.Start(); }
        catch (Exception) { Console.WriteLine("The sim is already running (port 8377 is in use). Opening it."); if (Array.IndexOf(a, "--no-browser") < 0) Process.Start(Url); return 0; }
        wheel = new Wheel(h); var t = new Thread(wheel.Run) { IsBackground = true, Priority = ThreadPriority.AboveNormal }; t.SetApartmentState(ApartmentState.MTA); t.Start();
        Task.Run(() => Serve(l));
        Console.WriteLine("K1 San Diego practice sim\n\n  Open:  " + Url + "\n  Keep this window open while you drive. Close it to quit.\n");
        if (Array.IndexOf(a, "--no-browser") < 0) Process.Start(Url);
        Application.Run(); return 0;
    }
}
