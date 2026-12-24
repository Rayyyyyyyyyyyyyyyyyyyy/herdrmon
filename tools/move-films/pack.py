"""films.jsonl -> one small file: which pictures the films need, and every film as numbers."""
import json,re,gzip,collections,glob,math,subprocess,sys
rd=lambda f:open('build/'+f).read()
gfx={}
for f in ['src/graphics.c']+glob.glob('build/src/battle_anim*.c'):
    t=open(f if f.startswith('build') else 'build/'+f).read()
    for n,a in re.findall(r'const u\d+ (g\w+)\[\] = (?:INCGFX|INCBIN)_U\d+\(([^)]*)\)',t):
        p=re.findall(r'"([^"]*)"',a); gfx[n]=p
h=rd('src/data/battle_anim.h')
tagno={}
for n,v in re.findall(r'#define (ANIM_TAG_\w+)\s+\(?ANIM_SPRITES_START \+ (\d+)\)?',rd('include/constants/battle_anim.h')): tagno[n]=10000+int(v)
pic={tagno[t]:g for g,t in re.findall(r'\{(gBattleAnimSpriteGfx_\w+),\s*\w+,\s*(ANIM_TAG_\w+)\}',h)}
pal={tagno[t]:g for g,t in re.findall(r'\{(g\w+),\s*(ANIM_TAG_\w+)\}',h)}
bgs=re.findall(r'\[(BG_\w+)\]\s*=\s*\{(\w+),\s*(\w+),\s*(\w+)\}',h); bgno={n:int(v) for n,v in re.findall(r'#define (BG_\w+)\s+(\d+)',rd('include/constants/battle_anim.h'))}
P='graphics/battle_anims/'
short=lambda g:gfx[g][0].removeprefix(P)
backs=[None]*(max(bgno.values())+1)
for n,i,p,m in bgs: backs[bgno[n]]=[short(i),short(p),short(m)]
# The second background layer: its map -> image and palette. Layers cut to a Pokemon's outline stay out.
LAYERS={'gBattleAnimBgTilemap_SurfPlayer':['backgrounds/water.png']*2,'gBattleAnimBgTilemap_SurfOpponent':['backgrounds/water.png']*2,
 'gBattleAnimBgTilemap_ScaryFacePlayer':['backgrounds/scary_face.png']*2,'gBattleAnimBgTilemap_ScaryFaceOpponent':['backgrounds/scary_face.png']*2,
 'gBattleAnimBgTilemap_Attract':['backgrounds/attract.png']*2,'gBattleAnimBgTilemap_Sandstorm':['backgrounds/sandstorm_brew.png','sprites/flying_dirt.png'],
 'gBattleAnimFogTilemap':['../weather/fog_horizontal.png','../weather/fog.pal']}
layer={k:len(backs)+i for i,k in enumerate(LAYERS)}
for k,(i,p) in LAYERS.items(): backs.append([i,p,short(k)])
names={int(v):n.lower() for n,v in re.findall(r'#define MOVE_(\w+)\s+(\d+)',rd('include/constants/moves.h'))}
looks={}; L=[json.loads(l) for l in open('films.jsonl') if l.startswith('{')]
def shape(m):
    """[scale x 64, matrix or flip]: one picture serves every size and the 32 nearest turns."""
    if isinstance(m,int): return 64,m
    a,b,c,d=m; det=a*d-b*c
    if not det: return None
    # The texture matrix, inverted: how the picture lies on the screen.
    i=[d*256/det,-b*256/det,-c*256/det,a*256/det]
    if not b and not c and a==d>0: return round(64*256/a),0
    k=max(math.hypot(i[0],i[2]),math.hypot(i[1],i[3])); 
    if k>8: return None
    u=[v/k for v in i]
    if abs(math.hypot(u[0],u[2])-math.hypot(u[1],u[3]))<.06 and abs(u[0]*u[1]+u[2]*u[3])<.06:
        r=round(math.atan2(u[2],u[0])*16/math.pi)*math.pi/16; f=1 if u[0]*u[3]-u[1]*u[2]>0 else -1
        u=[math.cos(r),-f*math.sin(r),math.sin(r),f*math.cos(r)]
    return round(64*k),tuple(round(v*16) for v in u)
def tint(t,turning):
    b,w=t
    if turning and b==w==0: return 0 # a backdrop's palette going round, not a fade
    if (b,w)==(0,32767): return 0
    ch=lambda v,i:(v>>(5*i))&31; k=sum(1-(ch(w,i)-ch(b,i))/31 for i in range(3))/3
    if k<=0.02: return 0
    if k>1: return 0
    c=[min(31,round(ch(b,i)/k)) for i in range(3)]
    return [''.join('%02x'%(v*255//31) for v in c),round(k*16)]
def wave(f):
    if f['l'] not in layer: return 0
    a=f['l1'][2] if 'Surf' in f['l'] else min(16,f['eva']) if f['cnt']&2 and (f['cnt']>>6)&3==1 else 16
    return [layer[f['l']],f['l1'][0]%512,f['l1'][1]%256,a]+(f['l1'][3:] if 'Surf' in f['l'] else [0,112]) if a else 0
films=collections.defaultdict(lambda:[None,None]); lost=collections.Counter()
for x in L:
    out=[]
    for f in x['f']:
        a0=f['m'][0][4],f['m'][1][4]; ss=[]
        for s in sorted(f['s'],key=lambda s:-(s[7]*256+s[8])):
            if s[9]==2: continue
            q=shape(s[6])
            if not q: lost[x['move']]+=1; continue
            tag=s[0]
            if tag>1 and tag not in pic: lost[('tag',tag)]+=1; continue
            key=(tag,s[11] if s[11] in pal else tag,s[1],s[2],s[3],q[1]); z=s[7]*256+s[8]
            li=looks.setdefault(key,len(looks)); alpha=min(16,f['eva']) if s[9]==1 and f['cnt']&0x3f00 else 16
            if not alpha or not q[0]: continue
            ss.append([li,s[4],s[5],q[0],alpha,2 if z<=a0[0] else 1 if z<=a0[1] else 0])
        ms=[]
        for m,(hx,hy) in zip(f['m'],((72,80),(176,40))):
            q=(1,1)
            if not isinstance(m[3],int):
                a,b,c,d=m[3]
                q=(0,0) if not a*d-b*c else (256/a,256/d) if not b and not c and a>0 and d>0 else (256/math.hypot(a,c),)*2
            v=0 if m[2]==0 else min(16,f['eva']) if m[2]==2 else 16
            ms.append([m[0]-hx,m[1]-hy,round(q[0]*64),round(q[1]*64),v])
        ms=[0 if m==[0,0,64,64,16] else m for m in ms]
        fr=[f['bg'],f['bx']%256 if f['bg']>=0 else f['bx'],f['by']%256 if f['bg']>=0 else f['by'],f['y'],tint(f['t'][0],f['bg']>=0),wave(f),*ms,ss]
        out.append(fr)
    films[names[x['move']]][x['by']]=out
# Sheets the game puts together from several pictures.
mk=subprocess.run(['git','-C',sys.argv[1],'show','HEAD:graphics_file_rules.mk'],capture_output=True,text=True).stdout.replace('\\\n',' ')
def parts(f):
    if not f.endswith('.4bpp'): return f
    return ['sprites/'+x.split('/')[-1].replace('.4bpp','.png') for x in re.search(r'SPRGFXDIR\)/'+re.escape(f.split('/')[-1])+r'\s*:\s*(.*)',mk)[1].split()]
used=sorted({k[0] for k in looks if k[0]>1}|{k[1] for k in looks if k[1]>1})
data={'pics':{t:[parts(short(pic[t])) if t in pic else None,short(pal[t]) if t in pal else None] for t in used},'backs':backs,'looks':[list(k) for k in looks],'films':films}
b=json.dumps(data,separators=(',',':')).encode(); open(sys.argv[2],'wb').write(gzip.compress(b,9,mtime=0))
print(f'{len(films)} moves, {len(looks)} looks of {len(used)} pictures; left out: {dict(lost)}')
# The sounds, by song name; cries apart, their song being the Pokemon that uses the move.
songs={int(v):n.lower() for n,v in re.findall(r'#define ((?:SE|MUS)_\w+)\s+(\d+)',rd('include/constants/songs.h'))}
modes=dict(enumerate(re.findall(r'\bCRY_MODE_(\w+)',rd('include/constants/sound.h'))))
sounds=collections.defaultdict(lambda:[None,None])
for x in L:
    sounds[names[x['move']]][x['by']]=[[t,p,modes[s].lower() if p==3 else {-1:'pan',-2:'stop'}.get(s) or songs[s],pan] for t,p,s,pan in x['heard']]
open(sys.argv[3],'w').write('{\n'+',\n'.join(f'{json.dumps(m)}: {json.dumps(by,separators=(",",":"))}' for m,by in sounds.items())+'\n}\n')
