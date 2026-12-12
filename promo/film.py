"""Render the 20-second Screenshot Studio launch film at 1080p."""
import subprocess
import sys
from functools import cache
from pathlib import Path
import skia as sk

ROOT = Path(__file__).resolve().parent
INK, BLUE, LIGHT, NAVY = 0xff121337, 0xff4353de, 0xffeff1ff, 0xff10102d
WHITE, LIME = 0xffffffff, 0xffdcff78
surf = sk.Surface(1920,1080)
c = surf.getCanvas()
rect = sk.Rect.MakeXYWH
sample = sk.SamplingOptions(sk.FilterMode.kLinear, sk.MipmapMode.kLinear)
raw = ['01-every-key.png','10-graph-amber.png','11-convert-amber.png']
cards = ['01-every-key.jpg','02-graph.jpg','03-convert.jpg']
wifi = ['01-home.jpg','02-coverage.jpg','03-channels.jpg']

def ease(t,start,d):
    x = min(1,max(0,(t-start)/d))
    return x*x*x*(10+x*(-15+6*x))

def pop(t,start,d):
    return 1-(1-min(1,max(0,(t-start)/d)))**4

@cache
def img(name):
    return sk.Image.open(str(ROOT/'art'/name)).makeRasterImage().withDefaultMipmaps()

@cache
def face(style):
    path = '/System/Library/Fonts/Menlo.ttc' if style=='Mono' else f'/Library/Fonts/SF-Pro-Display-{style}.otf'
    return sk.Typeface.MakeFromFile(path)

def label(s,x,y,size,color=INK,style='Bold',align=.5,tracking=-.035):
    font=sk.Font(face(style),size)
    font.setSubpixel(True)
    font.setLinearMetrics(True)
    font.setHinting(sk.FontHinting.kNone)
    widths=font.getWidths(font.textToGlyphs(s))
    x-=align*(sum(widths)+(len(s)-1)*size*tracking)
    paint=sk.Paint(Color=color,AntiAlias=True)
    for char,w in zip(s,widths):
        c.drawString(char,x,y,font,paint)
        x+=w+size*tracking

def box(x,y,w,h,r,color):
    c.drawRoundRect(rect(x,y,w,h),r,r,sk.Paint(Color=color,AntiAlias=True))

def card(name,x,y,w,angle=0,r=24,shadow=True):
    a=img(name)
    h=w*a.height()/a.width()
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    dst=rect(-w/2,-h/2,w,h)
    if shadow:
        p=sk.Paint(Color=0x36100945,AntiAlias=True)
        p.setMaskFilter(sk.MaskFilter.MakeBlur(sk.BlurStyle.kNormal_BlurStyle,22))
        c.drawRoundRect(rect(-w/2+3,-h/2+20,w-6,h-4),r,r,p)
    c.clipRRect(sk.RRect.MakeRectXY(dst,r,r),True)
    c.drawImageRect(a,dst,sample)
    c.restore()

@cache
def field(a,b):
    return sk.Paint(Shader=sk.GradientShader.MakeRadial((1170,490),1270,[a,b]))

@cache
def backdrop(a,b):
    layer=sk.Surface(1920,1080)
    layer.getCanvas().drawPaint(field(a,b))
    return layer.makeImageSnapshot()

def bg(a,b):
    c.drawImage(backdrop(a,b),0,0)

def brand(x,y):
    card('icon.png',x+32,y,64,0,14,False)
    label('Screenshot Studio',x+82,y+15,45,INK,'Bold',0)

def heading(s,t,start,color=INK):
    c.save()
    c.clipRect(rect(0,0,1920,166))
    label(s,960,135+142*(1-pop(t,start,.58)),103,color)
    c.restore()

def intro(t):
    bg(WHITE,0xffe2e7ff)
    q=ease(t,1.88,.74)
    c.save()
    c.translate(-1000*q,0)
    brand(124,164)
    for i,line in enumerate(['Start with','your own','screenshots.']):
        top=307+i*144
        c.save()
        c.clipRect(rect(0,top,1000,153))
        label(line,116,top+118+155*(1-pop(t,-.24+i*.135,.65)),137,BLUE if i==2 else INK,'Bold',0,-.045)
        c.restore()
    c.restore()
    heading('Create store-ready artwork.',t,2.35)
    for i in [0,2,1]:
        d=i-1
        k=pop(t,-.16+.1*abs(d),1.05)
        x=(1380+d*(230*k+10*t))*(1-q)+(960+480*d)*q
        y=(534+abs(d)*50+110*(1-k)-10*t)*(1-q)+615*q
        w=(368+6*t-abs(d)*50)*(1-q)+316*q
        angle=(d*(13*k+1.6*t)-3+2*k)*(1-q)
        reveal=ease(t,2.38+.11*i,.71)
        size=444+10*ease(t,3.1,2.9)
        edge=y-435+870*reveal
        if reveal<1:
            c.save()
            if reveal: c.clipRect(rect(0,edge,1920,1080))
            card(raw[i],x,y,w,angle)
            c.restore()
        if reveal:
            c.save()
            if reveal<1: c.clipRect(rect(0,0,1920,edge))
            card(cards[i],x,y,size)
            c.restore()
            if reveal<1: box(x-size/2-7,edge-5,size+14,10,5,BLUE)

def themes(t):
    bg(0xff41439c,NAVY)
    heading('Pick a theme.',t,5.81,WHITE)
    for i,name in enumerate(wifi):
        x=960+480*(i-1)
        for j,theme in enumerate(['aurora','paper','porcelain']):
            if j and t<6+1.22*j: continue
            v=ease(t,6+1.22*j+.065*i,.48) if j else 1
            if j<2 and t>=6+1.22*(j+1)+.065*i+.48: continue
            c.save()
            if v<1: c.clipRect(rect(x-237,160,474,900*v))
            card(theme+'/'+name,x,615,454)
            c.restore()

def languages(t):
    bg(0xfffffcf6,0xffffd896)
    heading('Show your app in their language.',t,9.78)
    for i,locale in enumerate(['de-DE','zh-CN','ja-JP']):
        u=pop(t,9.85+.14*i,.84)
        x=960+(i-1)*494
        y=648+(1-u)*950
        card(locale+'.jpg',x,y,430+9*ease(t,10,4))
        label(['German','Chinese','Japanese'][i],x,y-412,38,INK,'Semibold',.5,-.012)

def store(t):
    bg(WHITE,LIGHT)
    u=pop(t,13.78,.8)
    c.save()
    c.translate(-850*(1-u),0)
    brand(130,170)
    for i,line in enumerate(['Preview your','Google Play','listing.']):
        label(line,119,435+i*137,136,BLUE if i==1 else INK,'Bold',0,-.045)
    c.restore()
    w=848+36*ease(t,14,3)
    card('editor-store.jpg',1385+1100*(1-u),540,w,5*(1-u),42)

def close(t):
    bg(0xff626df9,0xff303dbe)
    p=pop(t,16.82,.65)
    card('icon.png',340,210+150*(1-p),140,0,30)
    label('Screenshot Studio',452,262+150*(1-p),146,WHITE,'Bold',0,-.04)
    c.save()
    c.clipRect(rect(0,310,1920,145))
    y=375+155*(1-pop(t,17.08,.55))
    box(531,y-51,858,102,27,NAVY)
    label('npx screenshot-studio demo',960,y+16,47,LIME,'Mono',.5,0)
    c.restore()
    for i,name in enumerate(['QuietGuard.jpg','aurora/01-home.jpg','Keepout.jpg',cards[0],'Wordkeep.jpg']):
        d=i-2
        v=pop(t,17+.09*abs(d),.96)
        card(name,960+d*(392+4*(t-17)),855+d*d*26+850*(1-v)-13*(t-17),378,d*4*v)

def render(t):
    if t<6.32: intro(t)
    for start,scene,color in [(6,themes,BLUE),(10,languages,LIME),(14,store,BLUE),(17,close,LIME)]:
        if t<start-.32: break
        if t>=start+4.32 and start!=14: continue
        if t>=17.32 and start==14: continue
        if t<start+.32:
            c.save()
            y=1100-1250*ease(t,start-.32,.64)
            c.rotate(-4,960,540)
            box(-100,y,2200,1400,0,color)
            c.clipRect(rect(-100,y+68,2200,1400))
            c.rotate(4,960,540)
            scene(t)
            c.restore()
        else: scene(t)
    return surf.makeImageSnapshot()

if __name__=='__main__':
    if '--preview' in sys.argv:
        from PIL import Image
        sheet=Image.new('RGB',(1440,1080))
        for i,t in enumerate([0,1.5,2.75,4,6.6,8,9.4,12,15,16.96,17.5,19.8]):
            frame=Image.fromarray(render(t).toarray(colorType=sk.ColorType.kRGBA_8888_ColorType))
            sheet.paste(frame.resize((480,270)),(480*(i%3),270*(i//3)))
        sheet.save(ROOT/'preview.jpg',quality=94)
    else:
        fps=30
        args=['ffmpeg','-y','-loglevel','error','-f','image2pipe','-vcodec','mjpeg','-r',str(fps),'-i','-',
              '-i',str(ROOT/'score.wav'),'-vf','scale=out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
              '-c:v','libx264','-threads','4','-preset','veryfast','-crf','15','-c:a','aac','-b:a','256k','-movflags','+faststart',str(ROOT/'Screenshot-Studio.mp4')]
        with subprocess.Popen(args,stdin=subprocess.PIPE) as proc:
            for i in range(20*fps):
                if i%60==0: print(i,flush=True)
                proc.stdin.write(bytes(render(i/fps).encodeToData(sk.kJPEG,97)))
            proc.stdin.close()
            sys.exit(proc.wait())
