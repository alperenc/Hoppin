"""Native audit of the generic Android emulator. Use audit APKs only.

Screenshots, visible accessibility labels and target sizes in both appearances.
The signed-out case does not invoke OAuth or submit credentials. The demo case
only enters disposable drafts; never run this against a physical device.
"""
import json, os, re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path

adb = str(Path.home() / "Library/Android/sdk/platform-tools/adb")
serial = os.environ.get("HOPPIN_QA_EMULATOR", "emulator-5554")
assert serial.startswith("emulator-")
app = "com.hoppin.app.dev"
out = Path(os.environ.get("HOPPIN_AUDIT_OUTPUT", "docs/qa/comprehensive/android"))
out.mkdir(parents=True, exist_ok=True)
mode = os.environ.get("HOPPIN_AUDIT_MODE", "offline")
assert mode in ("auth", "offline", "add-actions")
appearance=os.environ.get("HOPPIN_AUDIT_APPEARANCE","light")
assert appearance in ("light","dark")

def run(*args, timeout=65):
    return subprocess.check_output([adb, "-s", serial, *args], timeout=timeout)

def ui():
    for _ in range(3):
        run("shell", "rm", "-f", "/sdcard/hoppin-audit.xml")
        try:
            result = run("shell", "uiautomator", "dump", "/sdcard/hoppin-audit.xml", timeout=30)
            if b"dumped to" in result:
                tree=ET.fromstring(run("shell","cat","/sdcard/hoppin-audit.xml"))
                anr=next((n for n in tree.iter("node") if "isn't responding" in (n.get("text") or "")),None)
                if anr is not None:
                    wait_btn=next((n for n in tree.iter("node") if (n.get("text") or "").casefold()=="wait"),None)
                    if wait_btn is not None:
                        x1,y1,x2,y2=map(int,re.findall(r"\d+",wait_btn.get("bounds")))
                        run("shell","input","tap",str((x1+x2)//2),str((y1+y2)//2))
                        print("Emulator System UI stalled; waited without counting a screenshot",flush=True)
                        time.sleep(4);continue
                return tree
        except (subprocess.TimeoutExpired, subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError("Could not capture fresh Android accessibility tree")

def label(node):
    return (node.get("content-desc") or node.get("text") or "").strip()

def xy(node):
    return tuple(map(int, re.findall(r"\d+", node.get("bounds", ""))))

def find(text, *, contains=False, minutes=1, scroll=False):
    deadline = time.monotonic() + minutes * 60
    while time.monotonic() < deadline:
        tree = ui()
        exact = [n for n in tree.iter("node") if (text.casefold() in label(n).casefold() if contains else label(n).casefold() == text.casefold()) and n.get("bounds")]
        if exact:
            return next((n for n in exact if n.get("clickable") == "true"), exact[0])
        if scroll:
            run("shell", "input", "swipe", "540", "650" if scroll == "down" else "1810", "540", "1810" if scroll == "down" else "650", "380")
        time.sleep(0.3)
    raise AssertionError("Missing " + text)

def tap(text, **kw):
    node = find(text, **kw)
    x1,y1,x2,y2 = xy(node)
    run("shell","input","tap",str((x1+x2)//2),str((y1+y2)//2))

def back():
    run("shell", "input", "keyevent", "4")

density = int(re.findall(r"\d+", run("shell", "wm", "density").decode())[-1])
def audit(name, appearance):
    tree = ui()
    assert any(n.get("package")==app for n in tree.iter("node")), "Hoppin not in foreground"
    screenshot = out / f"{mode}-{name}-{appearance}.png"
    screenshot.write_bytes(run("exec-out", "screencap", "-p"))
    # Verify the rendered background, not just the system toggle or filename.
    # A stale native forced-dark resource once made both passes dark.
    from PIL import Image
    with Image.open(screenshot) as image:
        colors = image.convert('RGB').getcolors(image.width * image.height)
        histogram = {color: count for count, color in colors}
        light_bg, dark_bg = histogram.get((246,244,237),0), histogram.get((17,28,24),0)
        expected, opposite = (light_bg,dark_bg) if appearance == 'light' else (dark_bg,light_bg)
        assert expected > max(opposite, image.width*image.height*.005),             f"Rendered appearance mismatch on {name}: requested {appearance}, light pixels {light_bg}, dark pixels {dark_bg}"
    findings = []
    for n in tree.iter("node"):
        if n.get("package") != app: continue
        if n.get("class") == "android.widget.EditText" and not label(n):
            findings.append({"issue": "unlabeled edit text", "bounds": n.get("bounds")})
        if n.get("clickable") == "true" and n.get("enabled") == "true":
            content = label(n) or " ".join(label(c) for c in n.iter("node") if c is not n and label(c))
            if not content:
                findings.append({"issue":"unlabeled clickable", "bounds":n.get("bounds")})
            b = xy(n)
            if len(b)==4:
                w,h=(b[2]-b[0])*160/density,(b[3]-b[1])*160/density
                if (w < 47 or h < 47) and w>0 and h>0:
                    findings.append({"issue":"small visible clickable", "label":content,"dp":[round(w,1), round(h,1)]})
    record = {"screen":name,"appearance":appearance,"verified_palette_pixels":{"light":light_bg,"dark":dark_bg},"visible_labels":[label(n) for n in tree.iter("node") if n.get("package")==app and label(n)],"findings":findings}
    (out / f"{mode}-{name}-{appearance}.json").write_text(json.dumps(record, indent=2, ensure_ascii=False))
    print(f"CAPTURE {mode} {name} {appearance}: {len(findings)} candidate accessibility findings",flush=True)

def capture(name):
    time.sleep(.4); audit(name,appearance)

def verify_add_action(name, action_label):
    from PIL import Image
    node = find(action_label)
    assert node.get("enabled") == "true" and node.get("clickable") == "true", "Add action not enabled"
    x1,y1,x2,y2 = xy(node)
    assert min((x2-x1)*160/density,(y2-y1)*160/density) >= 55, "Material FAB must retain its 56dp target"
    capture(name)
    with Image.open(out / f"{mode}-{name}-{appearance}.png") as image:
        w,h = image.size
    cx,cy = (x1+x2)/(2*w),(y1+y2)/(2*h)
    rail = os.environ.get("HOPPIN_AUDIT_EXPECT_RAIL") == "1"
    if rail:
        assert cx < .18 and cy < .4, f"FAB must be at the rail, got {cx:.2f},{cy:.2f}"
    else:
        assert cx > .7 and cy > .6, f"FAB must sit near the bottom trailing edge, got {cx:.2f},{cy:.2f}"
    print(f"Verified {name} FAB position ({cx:.2f}, {cy:.2f}); {'rail' if rail else 'compact'}", flush=True)

def verify_rail_destinations():
    if os.environ.get("HOPPIN_AUDIT_EXPECT_RAIL") != "1":
        return
    tree = ui()
    for title in ("Passport", "Trails", "Discover", "Profile"):
        node = next((n for n in tree.iter("node")
                     if n.get("content-desc") == title and n.get("clickable") == "true"
                     and n.get("enabled") == "true"), None)
        assert node is not None, f"Rail destination {title} missing"
        x1,y1,x2,y2 = xy(node)
        w,h = (x2-x1)*160/density, (y2-y1)*160/density
        assert min(w,h) >= 48, f"Rail destination {title} clipped: {w:.1f} × {h:.1f}dp"
        print(f"Verified {title} destination {w:.1f} × {h:.1f}dp", flush=True)

def reset_app():
    run("shell","am","force-stop",app)
    run("shell","am","start","-n",app+"/.MainActivity")

try:
    run("shell","cmd","uimode","night","yes")
    appearance="dark"
    reset_app()
    try:
        find("Collect moments. Discover places.",minutes=.15)
        tap("Start my passport",scroll=True)
    except AssertionError:
        pass
    find("Your passport totals",minutes=1)
    tap("Create a new passport stamp")
    find("New stamp")
    tap("Beer name")
    run("shell","input","text","QA%sLager")
    back()
    tap("City",scroll=True)
    run("shell","input","text","Berlin")
    # Tap the actual matching hint, not the preview line.
    tap("Berlin, Germany",scroll=True)
    # Keyboard may already have dismissed; don't leave the draft on Back.
    find("Save stamp")
    tap("More details",contains=True,scroll=True)
    tap("Rate 5 out of 5",scroll=True)
    capture("beer-five-stars")
    tap("Save stamp")
    find("Stamp saved",minutes=1)
    capture("beer-confirmation")
    tap("Celebrate with a virtual pour")
    find("Pour manually",minutes=1)
    capture("pour-start")
    tap("Pour manually")
    find("100%",minutes=1)
    capture("pour-complete")
    tap("Back to check-in")
    find("Stamp saved")
    print("PASS Android beer stamp, confirmation, virtual pour and return",flush=True)
except Exception:
    capture("last-failure")
    print([label(n) for n in ui().iter("node") if n.get("package")==app and label(n)],flush=True)
    raise
finally:
    run("shell","cmd","uimode","night","no")
