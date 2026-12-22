// Test only: presses real keys (virtual key + scan code) and switches Windows input methods.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Keys {
  [StructLayout(LayoutKind.Sequential)] struct KI { public ushort vk, scan; public uint flags, time; public IntPtr extra; public int p1, p2; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public KI k; }
  [DllImport("user32", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32")] static extern uint MapVirtualKey(uint c, uint t);
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32")] static extern uint GetCurrentThreadId();
  [DllImport("user32")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32")] static extern IntPtr GetKeyboardLayout(uint t);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr LoadKeyboardLayout(string id, uint f);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [StructLayout(LayoutKind.Sequential)] struct GTI { public int size, flags; public IntPtr active, focus, capture, menuOwner, moveSize, caret; public int l, t, r, b; }
  [DllImport("user32")] static extern bool GetGUIThreadInfo(uint t, ref GTI i);
  [DllImport("imm32")] static extern IntPtr ImmGetDefaultIMEWnd(IntPtr h);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint ms, out IntPtr r);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, StringBuilder l, uint f, uint ms, out IntPtr r);
  static IntPtr Focus() { var i = new GTI(); i.size = Marshal.SizeOf(typeof(GTI)); GetGUIThreadInfo(0, ref i); return i.focus; }
  static long Ime(int what, int value) { IntPtr r; var h = ImmGetDefaultIMEWnd(Focus()); return SendMessageTimeout(h, 0x283, new IntPtr(what), new IntPtr(value), 2, 2000, out r) == IntPtr.Zero ? -1 : r.ToInt64(); }
  static string Mode() { return "open=" + Ime(5, 0) + " mode=" + Ime(1, 0); }
  [DllImport("user32")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);

  [StructLayout(LayoutKind.Sequential)] public struct PROFILE { public uint type; public ushort lang; public Guid clsid, profile, cat; public IntPtr hklSub; public uint caps; public IntPtr hkl; public uint flags; }
  [ComImport, Guid("71C6E74D-0F28-11D8-A82A-00065B84435C"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IEnumP {
    void Clone(out IEnumP e);
    [PreserveSig] int Next(uint n, out PROFILE p, out uint got);
    void Reset();
    void Skip(uint n);
  }
  [ComImport, Guid("71C6E74C-0F28-11D8-A82A-00065B84435C"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMgr {
    [PreserveSig] int Activate(uint type, ushort lang, ref Guid clsid, ref Guid profile, IntPtr hkl, uint flags);
    [PreserveSig] int Deactivate(uint type, ushort lang, ref Guid clsid, ref Guid profile, IntPtr hkl, uint flags);
    [PreserveSig] int GetProfile(uint type, ushort lang, ref Guid clsid, ref Guid profile, IntPtr hkl, out PROFILE p);
    [PreserveSig] int Enum(ushort lang, out IEnumP e);
    [PreserveSig] int Release(ref Guid clsid, uint flags);
    [PreserveSig] int Reg();
    [PreserveSig] int Unreg();
    [PreserveSig] int Active(ref Guid cat, out PROFILE p);
  }

  static INPUT K(ushort vk, bool up) {
    uint f = up ? 2u : 0u;
    if ((vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E || vk == 0x5B || vk == 0xA5) f |= 1;
    return new INPUT { type = 1, k = new KI { vk = vk, scan = (ushort)MapVirtualKey(vk, 0), flags = f } };
  }
  static void Send(params INPUT[] i) {
    if (SendInput((uint)i.Length, i, Marshal.SizeOf(typeof(INPUT))) != i.Length) Console.Error.WriteLine("SendInput refused " + Marshal.GetLastWin32Error());
  }

  // Where each character sits on a US keyboard; 256 means with Shift.
  static readonly Dictionary<char, int> us = Make();
  static Dictionary<char, int> Make() {
    var d = new Dictionary<char, int>();
    for (char c = 'a'; c <= 'z'; c++) { d[c] = c - 32; d[(char)(c - 32)] = (c - 32) | 256; }
    string s = "0123456789", t = ")!@#$%^&*(";
    for (int i = 0; i < 10; i++) { d[s[i]] = 48 + i; d[t[i]] = (48 + i) | 256; }
    int[] vk = { 0xBA, 0xBB, 0xBC, 0xBD, 0xBE, 0xBF, 0xC0, 0xDB, 0xDC, 0xDD, 0xDE };
    s = ";=,-./`[\\]'"; t = ":+<_>?~{|}\"";
    for (int i = 0; i < 11; i++) { d[s[i]] = vk[i]; d[t[i]] = vk[i] | 256; }
    d[' '] = 32;
    return d;
  }
  static ushort Name(string n) {
    switch (n) {
      case "enter": return 13; case "esc": return 27; case "back": return 8; case "tab": return 9; case "space": return 32;
      case "shift": return 0x10; case "ctrl": return 0x11; case "alt": return 0x12; case "altgr": return 0xA5; case "win": return 0x5B;
      case "caps": return 0x14; case "insert": return 0x2D; case "delete": return 0x2E; case "home": return 0x24; case "end": return 0x23;
      case "left": return 0x25; case "up": return 0x26; case "right": return 0x27; case "down": return 0x28;
      case "hangul": return 0x15; case "f6": return 0x75; case "f10": return 0x79; case "f12": return 0x7B;
    }
    return (ushort)(us[n[0]] & 255);
  }
  static string Show(PROFILE p) {
    return p.type + " " + p.lang.ToString("x4") + " " + p.clsid.ToString("B") + " " + p.profile.ToString("B") + " hkl=" + p.hkl.ToString("x") + " flags=" + p.flags;
  }

  static string Do(IMgr mgr, string c, string a, ref int gap) {
    if (c == "gap") gap = int.Parse(a);
    else if (c == "type")
      foreach (char ch in a) {
        int v = us[ch]; bool sh = (v & 256) != 0; ushort k = (ushort)(v & 255);
        if (sh) Send(K(0x10, false));
        Send(K(k, false));
        if (gap > 0) Thread.Sleep(Math.Min(gap / 2, 20));
        Send(K(k, true));
        if (sh) Send(K(0x10, true));
        if (gap > 0) Thread.Sleep(gap);
      }
    else if (c == "press")
      foreach (var combo in a.Split(' ')) {
        var ks = combo.Split('+');
        foreach (var k in ks) { Send(K(Name(k), false)); Thread.Sleep(15); }
        for (int i = ks.Length - 1; i >= 0; i--) { Send(K(Name(ks[i]), true)); Thread.Sleep(10); }
        Thread.Sleep(gap);
      }
    else if (c == "front") {
      var h = new IntPtr(long.Parse(a));
      uint pid; uint them = GetWindowThreadProcessId(GetForegroundWindow(), out pid), me = GetCurrentThreadId();
      AttachThreadInput(me, them, true); ShowWindow(h, 5); SetForegroundWindow(h); AttachThreadInput(me, them, false);
      Thread.Sleep(300);
      return (GetForegroundWindow() == h).ToString();
    } else if (c == "native") {
      string before = Mode(); Ime(6, 1); Ime(2, (int)Math.Max(0, Ime(1, 0)) | 1); Thread.Sleep(200);
      return before + " -> " + Mode();
    } else if (c == "text") {
      var s = new StringBuilder(4000); IntPtr r;
      SendMessageTimeout(Focus(), 0x0D, new IntPtr(4000), s, 2, 3000, out r);
      return s.ToString();
    } else if (c == "window") {
      var h = GetForegroundWindow(); var s = new StringBuilder(200); GetWindowText(h, s, 200);
      uint pid; uint t = GetWindowThreadProcessId(h, out pid);
      return s + " pid=" + pid + " layout=" + GetKeyboardLayout(t).ToString("x");
    } else if (c == "tips") {
      string r = ""; IEnumP e; mgr.Enum(0, out e); PROFILE p; uint got;
      while (e.Next(1, out p, out got) == 0 && got == 1) if (p.type == 1 || (p.flags & 2) != 0) r += Show(p) + " | ";
      return r;
    } else if (c == "active") {
      var cat = new Guid("34745C63-B2F0-4784-8B67-5E12C8701A31"); PROFILE p; mgr.Active(ref cat, out p);
      return Show(p);
    } else if (c == "tip") {
      var q = a.Split(' '); var x = new Guid(q[1]); var y = new Guid(q[2]);
      return "0x" + mgr.Activate(1, Convert.ToUInt16(q[0], 16), ref x, ref y, IntPtr.Zero, 0x20000000 | 1 | 4).ToString("x");
    } else if (c == "layout") {
      var hkl = LoadKeyboardLayout(a, 1); var z = Guid.Empty;
      int hr = mgr.Activate(2, (ushort)((long)hkl & 0xffff), ref z, ref z, hkl, 0x20000000 | 1 | 4);
      PostMessage(GetForegroundWindow(), 0x50, IntPtr.Zero, hkl);
      return hkl.ToString("x") + " 0x" + hr.ToString("x");
    } else return "unknown";
    return "ok";
  }

  [STAThread] static void Main() {
    Console.InputEncoding = new UTF8Encoding(false); Console.OutputEncoding = new UTF8Encoding(false);
    var mgr = (IMgr)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("33C53A50-F456-4884-B049-85FD643ECFED")));
    string line; int gap = 45;
    while ((line = Console.ReadLine()) != null) {
      line = line.TrimStart('\ufeff'); int cut = line.IndexOf(' '); string r;
      try { r = Do(mgr, cut < 0 ? line : line.Substring(0, cut), cut < 0 ? "" : line.Substring(cut + 1), ref gap); }
      catch (Exception e) { r = "error " + e.Message; }
      Console.WriteLine(r.Replace("\n", " "));
    }
  }
}
