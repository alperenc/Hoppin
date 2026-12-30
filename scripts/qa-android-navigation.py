"""Exercise the offline Hoppin QA build on the existing generic Android emulator.
Never run against a device containing the live-backend build.
"""
import os, re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
adb = str(Path.home() / 'Library/Android/sdk/platform-tools/adb')
serial = os.environ.get('HOPPIN_QA_EMULATOR', 'emulator-5554')
assert serial.startswith('emulator-'), 'Only an emulator may be used'
def cmd(*args):
    return subprocess.check_output([adb, '-s', serial, *args], timeout=60)
def dump():
    for _ in range(4):
        cmd('shell','rm','-f','/sdcard/hoppin-nav.xml')
        output=cmd('shell','uiautomator','dump','/sdcard/hoppin-nav.xml')
        if b'dumped to' in output:
            return ET.fromstring(cmd('shell','cat','/sdcard/hoppin-nav.xml'))
        time.sleep(1)
    raise RuntimeError('No fresh emulator UI hierarchy')
def nodes():
    return list(dump().iter('node'))
def find(label, entries):
    return next((n for n in entries if label.casefold() in ((n.get('text') or '').casefold(), (n.get('content-desc') or '').casefold())), None)
def wait(label, seconds=60):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        entries=nodes()
        match=find(label,entries)
        if match is not None: return match
        time.sleep(.3)
    raise AssertionError(f'Missing {label!r}: {[(n.get("text"),n.get("content-desc")) for n in entries if n.get("text") or n.get("content-desc")]}')
def tap(label):
    node=wait(label)
    x1,y1,x2,y2=map(int,re.findall(r'\d+',node.get('bounds')))
    cmd('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2))
def back():
    cmd('shell','input','keyevent','4')
def snap(name):
    path=Path('docs/qa')/f'android-nav-{name}.png'
    path.write_bytes(cmd('exec-out','screencap','-p'))
def check(label):
    wait(label); print('PASS', label, flush=True)
if os.environ.get('HOPPIN_QA_RESUME_DISCARD') != '1':
    check('Your passport totals')
    tap('Create a new passport stamp')
    check('New stamp')
    tap('Close check-in')
    check('Your passport totals')
    tap('Create a new passport stamp')
    tap('Cloud Lift IPA')
    cmd('shell','input','text','QA%sdraft')
    back()  # hide keyboard before navigating
    tap('Close check-in')
    check('Discard this stamp?'); snap('checkin-discard')
tap('Keep editing')
check('QA draft')
back()
check('Discard this stamp?')
tap('Discard')
check('Your passport totals')
tap('Trails')
check('Your trails')
tap('Create trail')
check('Create a trail')
tap('Close trail composer')
check('Your trails')
tap('Create trail')
check('Create a trail')
fields=[n for n in nodes() if n.get('class')=='android.widget.EditText']; assert fields, 'Trail composer title missing'
x1,y1,x2,y2=map(int,re.findall(r'\d+',fields[0].get('bounds'))); cmd('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2))
cmd('shell','input','text','QA')
back()
tap('Close trail composer')
check('Discard this trail?'); snap('trail-discard')
tap('Keep editing')
check('Create a trail')
back()
check('Discard this trail?')
tap('Discard')
check('Your trails')
print('All offline Android modal checks completed',flush=True)
