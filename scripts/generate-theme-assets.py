"""Regenerate the theme-aware Hoppin brand assets (requires Pillow).

Approved route-shaped h identity (Dec 30 2026); one geometry for all variants.
Native resource names match Expo's prebuild conventions. No builds are run.
"""
from pathlib import Path
import json
from math import hypot
from bisect import bisect_left
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'
IOS = ROOT / 'ios/HoppinDev/Images.xcassets'
ANDROID = ROOT / 'android/app/src/main/res'
LANCZOS = Image.Resampling.LANCZOS
# Launcher colors are independent of splash surface colors.
PRIMARY = dict(background='#165745', ink='#F9F3E6', destination='#F2B777')
LIGHT = dict(background='#F6F4ED', ink='#165745', destination='#D76B2D')
DARK = dict(background='#111C18', ink='#C8E8CF', destination='#F2B777')
TINTED = dict(background='#181818', ink='#F2F2F2', destination='#F2F2F2')
MONO = dict(background='#000000', ink='#FFFFFF', destination='#FFFFFF')
S = 3

def draw_route(draw, point, factor, ink, destination, hole, weight=9.2):
    """Shared SVG-equivalent route geometry, including an actual hollow origin."""
    def circ(x,y,r,fill):
        draw.ellipse((*point(x-r,y-r),*point(x+r,y+r)),fill=fill)
    def segment(points):
        draw.line([point(x,y) for x,y in points],fill=ink,width=max(1,round(weight*factor)))
        for x,y in points: circ(x,y,weight/2,ink)
    segment([(34,27),(34,75)])
    ctrl=[(34,55),(34,35),(70,36),(70,56)]
    curve=[]
    for i in range(121):
        t=i/120
        curve.append(tuple((1-t)**3*ctrl[0][j]+3*(1-t)**2*t*ctrl[1][j]+3*(1-t)*t*t*ctrl[2][j]+t**3*ctrl[3][j] for j in (0,1)))
    segment(curve+[(70,75)])
    circ(34,25.5,8.7,ink)
    circ(34,25.5,3.6,hole)
    circ(70,75,7.4,destination)

def logo(palette, extent=1024, scale=1.0, background=False):
    side=extent*S
    im=Image.new('RGBA',(side,side),palette['background'] if background else (0,0,0,0))
    mark=Image.new('RGBA',(side,side),(0,0,0,0))
    factor=side/100*scale
    point=lambda x,y: ((x-50)*factor+side/2,(y-50)*factor+side/2)
    draw_route(ImageDraw.Draw(mark),point,factor,palette['ink'],palette['destination'],(0,0,0,0))
    im.alpha_composite(mark)
    return im.resize((extent,extent),LANCZOS)

def wordmark(dark=False, include_layout=False, include_period=True):
    # Wordmark approved in Avenir Next Demi Bold. Use a rasterized logo asset,
    # not font distribution or system-font-dependent browser text rendering.
    font_path='/System/Library/Fonts/Avenir Next.ttc'
    size=165
    font=ImageFont.truetype(font_path,size*S,index=2)
    surface='#C8E8CF' if dark else '#165745'
    ending='#F4A55F' if dark else '#D76B2D'
    canvas=Image.new('RGBA',(850*S,220*S),(0,0,0,0))
    draw=ImageDraw.Draw(canvas)
    factor=size/91
    baseline=150
    x=20-(34-8.7)*factor
    y=baseline-81.7*factor
    point=lambda px,py: ((x+px*factor)*S,(y+py*factor)*S)
    draw_route(draw,point,factor*S,surface,surface,(0,0,0,0),weight=10.6)
    right=x+(70+7.4)*factor
    start=right+size*.075
    draw.text((start*S,baseline*S),'oppin',font=font,fill=surface,anchor='ls')
    end=start+draw.textlength('oppin',font=font)/S
    radius=size*.060; cx=end+radius+size*.065; cy=baseline-radius
    draw.ellipse(((cx-radius)*S,(cy-radius)*S,(cx+radius)*S,(cy+radius)*S),fill=ending)
    rect=canvas.getbbox()
    if not include_period:
        draw.rectangle(((cx-radius-1)*S,(cy-radius-1)*S,(cx+radius+1)*S,(cy+radius+1)*S),fill=(0,0,0,0))
    cropped=canvas.crop(rect)
    # Preserve approved proportions across palette variants and platforms.
    rendered=cropped.resize((1200,round(cropped.height*1200/cropped.width)),LANCZOS)
    if not include_layout:return rendered
    origin=(x+34*factor,y+25.5*factor)
    first=(x+70*factor,y+75*factor)
    waypoint=(start+(draw.textlength('opp',font=font)+draw.textlength('i',font=font)/2)/S,baseline-size*.645)
    dest=(cx,cy)
    return rendered, dict(origin=origin,first=first,waypoint=waypoint,dest=dest,size=size,scale=factor,bounds=tuple(n/S for n in rect))

def journey_geometry(layout):
    """Approved Dec 30 refined-arrivals route. Generate vector marks in
    the exact crop used by the clean wordmark; intermediate dots remain green."""
    a,h,b,c=(layout[k] for k in ('origin','first','waypoint','dest'))
    size=layout['size'];u=layout['scale'];s=size/165
    A=lambda x,y:(a[0]+x*s,a[1]+y*s)
    H=lambda x,y:(h[0]+x*s,h[1]+y*s)
    B=lambda x,y:(b[0]+x*s,b[1]+y*s)
    C=lambda x,y:(c[0]+x*s,c[1]+y*s)
    legs=[
        [[a,A(21,-24),A(42,-10),A(42,17)],[A(42,17),A(43,59),H(-32,-36),h]],
        [[h,H(38,42.75),H(65,-51),H(132,-47)],[H(132,-47),H(196,-42),H(237,-5),B(-79,65)],[B(-79,65),B(-22,43),B(-24,10),b]],
        [[b,B(12,-5),B(28,-16),B(38,7)],[B(38,7),B(56,50),C(-45,-8),c]],
    ]
    def sample(segs):
        points=[]
        for q in segs:
            for i in range(301):
                t=i/300
                points.append(tuple((1-t)**3*q[0][k]+3*(1-t)**2*t*q[1][k]+3*(1-t)*t*t*q[2][k]+t**3*q[3][k] for k in (0,1)))
        return points
    def at(points,dist,target):
        j=max(1,min(len(points)-1,bisect_left(dist,target)))
        a,b=points[j-1],points[j]
        ratio=(target-dist[j-1])/(dist[j]-dist[j-1]) if dist[j]>dist[j-1] else 0
        return tuple(a[k]+ratio*(b[k]-a[k]) for k in (0,1))
    rad=2.5*s;dash=8.7*s;gap=13*s
    nodes=[(a,8.7*u),(h,7.4*u),(b,size*.070),(c,size*.060)]
    prev_dot=False;marks=[];motion=[];travel=0
    for j,leg in enumerate(legs):
        pts=sample(leg);dist=[0.]
        for z,w in zip(pts,pts[1:]):dist.append(dist[-1]+hypot(w[0]-z[0],w[1]-z[1]))
        for distance in range(0,int(dist[-1]),2):
            motion.append((travel+distance,at(pts,dist,distance)))
        motion.append((travel+dist[-1],pts[-1]))
        dot=not prev_dot
        target=nodes[j][1]+rad+2*s+(0 if dot else dash/2)
        positions=[]
        while True:
            half=0 if dot else dash/2
            if target+half+rad+2*s+nodes[j+1][1]>dist[-1]:break
            positions.append([target,dot])
            target+=half+rad*2+gap+(dash/2 if dot else 0)
            dot=not dot
        if not positions:continue
        last_dot=positions[-1][1]
        desired=dist[-1]-nodes[j+1][1]-rad-2*s-(0 if last_dot else dash/2)
        extra=desired-positions[-1][0]
        tail=min(3,len(positions))
        for k in range(tail):positions[len(positions)-tail+k][0]+=extra*(k+1)/tail
        for pos,is_dot in positions:
            points=[at(pts,dist,pos)] if is_dot else [at(pts,dist,pos-dash/2+dash*t/8) for t in range(9)]
            marks.append((is_dot,points,travel+pos+(0 if is_dot else dash/2)+rad))
        prev_dot=last_dot
        travel+=dist[-1]
    # Include negative space around the actual artwork, not a second copy
    # of the logo. Coordinates are stable regardless of font on the device.
    l,t,r,bot=layout['bounds']
    allpts=[point for _,points,_ in marks for point in points]
    margin=2
    left=min(l,min(x-rad-margin for x,y in allpts))
    top=min(t,min(y-rad-margin for x,y in allpts))
    right=max(r,max(x+rad+margin for x,y in allpts))
    bottom=max(bot,max(y+rad+margin for x,y in allpts))
    # The leader is larger than the sparse route marks; include room for its
    # full radius so it cannot clip when it crests either of the two arches.
    leader_radius=size*.060
    motion_pts=[p for _,p in motion]
    top=min(top,min(y-leader_radius-margin for x,y in motion_pts))
    bottom=max(bottom,max(y+leader_radius+margin for x,y in motion_pts))
    left=min(left,min(x-leader_radius-margin for x,y in motion_pts))
    right=max(right,max(x+leader_radius+margin for x,y in motion_pts))
    factor=1200/(r-l)
    f=lambda x:round(x,3)
    point=lambda xy:(f((xy[0]-left)*factor),f((xy[1]-top)*factor))
    output=[]
    for dot,points,distance in marks:
        ps=[point(p) for p in points]
        if dot:output.append({'kind':'dot','cx':ps[0][0],'cy':ps[0][1],'r':f(rad*factor)})
        else:output.append({'kind':'dash','d':'M'+' L'.join(f'{x} {y}' for x,y in ps),'strokeWidth':f(2*rad*factor)})
        output[-1]['distance']=f(distance*factor)
    return {'motion':[{'distance':f(d*factor),'x':point(p)[0],'y':point(p)[1]} for d,p in motion],
            'length':f(travel*factor),'originRadius':f(3.6*u*factor),'destinationRadius':f(size*.060*factor),
            'width':f((right-left)*factor),'height':f((bottom-top)*factor),
            'base':{'x':f((l-left)*factor),'y':f((t-top)*factor),'width':1200,'height':f((bot-t)*factor)},
            'marks':output}

def write_json(path, value):
    path.write_text(json.dumps(value, indent=2)+'\n')

def color_set(hex_color, dark=False):
    entry = {'idiom': 'universal', 'color': {'color-space': 'srgb', 'components': {'alpha': '1.000', **{name: f'{int(hex_color[i:i+2],16)/255:.6f}' for name,i in [('red',1),('green',3),('blue',5)]}}}}
    if dark: entry['appearances'] = [{'appearance':'luminosity','value':'dark'}]
    return entry

def variant(filename, appearance=None):
    item={'filename':filename, 'idiom':'universal', 'platform':'ios','size':'1024x1024'}
    if appearance: item['appearances'] = [{'appearance':'luminosity','value':appearance}]
    return item

ASSETS.mkdir(exist_ok=True)
wordmark_light,wordmark_layout=wordmark(include_layout=True)
(ASSETS/'brand').mkdir(exist_ok=True)
write_json(ASSETS/'brand'/'journey-route.json',journey_geometry(wordmark_layout))
for dark_mode in (False,True):
    wordmark(dark_mode,include_period=False).save(ASSETS/'brand'/('journey-base-dark.png' if dark_mode else 'journey-base-light.png'),optimize=True)
light = logo(PRIMARY, background=True).convert('RGB')
dark = logo(DARK)
tinted = logo(TINTED, background=True).convert('RGB')
adaptive = logo(PRIMARY, scale=.735)
mono = logo(MONO, scale=.735)
splash_light = logo(LIGHT, extent=1024)
splash_dark = logo(DARK, extent=1024)
for name,im in [('wordmark-light.png',wordmark_light),('wordmark-dark.png',wordmark(True)),('icon.png',light),('icon-dark.png',dark),('icon-tinted.png',tinted),('adaptive-icon.png',adaptive),('adaptive-icon-monochrome.png',mono),('splash.png',splash_light),('splash-dark.png',splash_dark)]:
    im.save(ASSETS/name,optimize=True)

if IOS.exists():
    icons = IOS/'AppIcon.appiconset'
    entries=[]
    for filename,im,appearance in [
        ('App-Icon-1024x1024@1x.png',light,None),
        ('App-Icon-dark-1024x1024@1x.png',dark,'dark'),
        ('App-Icon-tinted-1024x1024@1x.png',tinted,'tinted')]:
        im.save(icons/filename,optimize=True); entries.append(variant(filename,appearance))
    info={'version':1,'author':'expo'}
    write_json(icons/'Contents.json',{'images':entries,'info':info})
    write_json(IOS/'SplashScreenBackground.colorset/Contents.json',{'colors':[color_set(LIGHT['background']),color_set(DARK['background'],True)],'info':info})
    images=IOS/'SplashScreenLogo.imageset'
    entries=[]
    for variant_im,appearance,name in [(splash_light,None,'image'),(splash_dark,'dark','image-dark')]:
        for scale in [1,2,3]:
            filename=f'{name}{"@"+str(scale)+"x" if scale>1 else ""}.png'
            variant_im.resize((200*scale,200*scale),LANCZOS).save(images/filename,optimize=True)
            item={'idiom':'universal','filename':filename,'scale':f'{scale}x'}
            if appearance: item['appearances']=[{'appearance':'luminosity','value':appearance}]
            entries.append(item)
    write_json(images/'Contents.json',{'images':entries,'info':info})
    # Storyboard uses the named asset (with appearances); update IB's default
    # fallback named color so its source preview and runtime agree.
    storyboard=IOS.parent/'SplashScreen.storyboard'
    import re
    xml=storyboard.read_text()
    xml=re.sub(r'(<namedColor name="SplashScreenBackground">\s*)<color[^>]*/>',r'\g<1><color alpha="1.000" blue="0.929412" green="0.956863" red="0.964706" customColorSpace="sRGB" colorSpace="custom"/>',xml)
    storyboard.write_text(xml)

if ANDROID.exists():
    for density,mult in [('mdpi',1),('hdpi',1.5),('xhdpi',2),('xxhdpi',3),('xxxhdpi',4)]:
        mip=ANDROID/f'mipmap-{density}'
        for name,im in [('ic_launcher_foreground.webp',adaptive),('ic_launcher_monochrome.webp',mono)]:
            im.resize((int(108*mult),)*2,LANCZOS).save(mip/name,lossless=True)
        for name,round_icon in [('ic_launcher.webp',False),('ic_launcher_round.webp',True)]:
            size=int(48*mult)
            im=light.resize((size,size),LANCZOS).convert('RGBA')
            if round_icon:
                mask=Image.new('L',(size*S,size*S)); ImageDraw.Draw(mask).ellipse((0,0,size*S-1,size*S-1),fill=255)
                im.putalpha(mask.resize((size,size),LANCZOS))
            im.save(mip/name,lossless=True)
        for night,im in [(False,splash_light),(True,splash_dark)]:
            folder=ANDROID/f'drawable-{"night-" if night else ""}{density}'
            folder.mkdir(exist_ok=True)
            canvas_size=int(288*mult); logo_size=int(200*mult)
            canvas=Image.new('RGBA',(canvas_size,canvas_size))
            canvas.alpha_composite(im.resize((logo_size,logo_size),LANCZOS),((canvas_size-logo_size)//2,)*2)
            canvas.save(folder/'splashscreen_logo.png',optimize=True)
    for name in ['ic_launcher.xml','ic_launcher_round.xml']:
        f=ANDROID/'mipmap-anydpi-v26'/name
        s=f.read_text()
        if '<monochrome' not in s:
            s=s.replace('</adaptive-icon>','    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n</adaptive-icon>')
        f.write_text(s)
    # Use actual Hoppin semantic scheme colors in the launch window and native
    # controls; keep the normal launcher icon background identical in both modes.
    (ANDROID/'values/colors.xml').write_text('<resources>\n  <color name="splashscreen_background">#F6F4ED</color>\n  <color name="iconBackground">#165745</color>\n  <color name="colorPrimary">#17634B</color>\n</resources>\n')
    (ANDROID/'values-night/colors.xml').write_text('<resources>\n  <color name="splashscreen_background">#111C18</color>\n  <color name="colorPrimary">#B9E5C9</color>\n</resources>\n')
