import AppKit
import ApplicationServices
print("trusted:", AXIsProcessTrusted())
let name = CommandLine.arguments[1]
guard let app = NSWorkspace.shared.runningApplications.first(where: { $0.localizedName == name }) else { print("not running"); exit(1) }
let root = AXUIElementCreateApplication(app.processIdentifier)
func get(_ e: AXUIElement, _ a: String) -> Any? {
  var v: CFTypeRef?
  return AXUIElementCopyAttributeValue(e, a as CFString, &v) == .success ? v : nil
}
var n = 0
func walk(_ e: AXUIElement, _ d: Int) {
  if d > 40 || n > 400 { return }
  n += 1
  let s = ["AXRole", "AXSubrole", "AXTitle", "AXDescription", "AXValue"].map { a in get(e, a).map { String(String(describing: $0).prefix(70)) } ?? "" }
  if s[0] != "AXMenuBar" {
    print(String(repeating: " ", count: d) + s.joined(separator: " | "))
    for c in (get(e, "AXChildren") as? [AXUIElement]) ?? [] { walk(c, d + 1) }
  }
}
walk(root, 0)   // the first read wakes WebKit's accessibility
sleep(2); n = 0
print("=== second read"); walk(root, 0)
