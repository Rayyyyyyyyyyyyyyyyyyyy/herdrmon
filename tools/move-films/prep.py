"""Unpack a clean copy of the sources into build/, patched to run natively."""
import re,os,sys,subprocess,shutil,struct
R=sys.argv[1]; B='build'
shutil.rmtree(B,ignore_errors=True); os.makedirs(B)
p=subprocess.run(['git','-C',R,'archive','HEAD','src','include','data/battle_anim_scripts.s','asm/macros','asm/macros.inc','constants'],stdout=subprocess.PIPE,check=True)
subprocess.run(['tar','x','-C',B],input=p.stdout,check=True)
rd=lambda f:open(f'{B}/{f}').read()
def wr(f,s): open(f'{B}/{f}','w').write(s)
def sub(f,*prs):
    s=rd(f)
    for a,b in prs:
        assert a in s,(f,a); s=s.replace(a,b)
    wr(f,s)
wr('include/constants/map_groups.h',''); wr('include/constants/layouts.h',''); wr('include/constants/map_event_ids.h','')
s=rd('include/gba/defines.h'); s=re.sub(r'__attribute__\(\(section\("[^"]*"\)\)\)','',s)
s=s.replace('0x5000000','((uintptr_t)hwPltt)').replace('0x6000000','((uintptr_t)hwVram)').replace('0x7000000','((uintptr_t)hwOam)')
s=s.replace('#define GUARD_GBA_DEFINES_H','#define GUARD_GBA_DEFINES_H\n#include <stdint.h>\nextern unsigned char hwPltt[],hwVram[],hwOam[],hwReg[];',1); wr('include/gba/defines.h',s)
sub('include/gba/io_reg.h',('#define REG_BASE 0x4000000','#define REG_BASE ((uintptr_t)hwReg)'))
s=rd('include/gba/macro.h'); s=re.sub(r'#define DmaSetUnchecked\(.*?\n\}\n','#define DmaSetUnchecked(n, src, dest, control) hwDma((const void *)(src), (void *)(dest), (control))\nvoid hwDma(const void *, void *, unsigned);\n',s,flags=re.S); wr('include/gba/macro.h',s)
sub('include/global.h',('#if defined(__APPLE__)','#define INCGFX_U8(...) {0}\n#define INCGFX_U16(...) {0}\n#define INCGFX_U32(...) {0}\n#if defined(__APPLE__)'),
 ('#define T1_READ_PTR(ptr) (u8 *) T1_READ_32(ptr)','extern void *const gPtrs[];\n#define PTR32(v) ((void *)(((uintptr_t)hwReg & ~0xffffffffull) | (u32)(v)))\n#define T1_READ_PTR(ptr) (u8 *) gPtrs[T1_READ_32(ptr)]'),
 ('#define T2_READ_PTR(ptr) (void *) T2_READ_32(ptr)','#define T2_READ_PTR(ptr) (void *) gPtrs[T2_READ_32(ptr)]'))
s=rd('src/battle_anim.c'); s=s.replace('(const struct SpriteTemplate *)(T2_READ_32(sBattleAnimScriptPtr))','T2_READ_PTR(sBattleAnimScriptPtr)').replace('(TaskFunc)T2_READ_32(sBattleAnimScriptPtr)','(TaskFunc)T2_READ_PTR(sBattleAnimScriptPtr)')
# The Pokemon stay sprites: no copy of them in a background layer.
for c in ('monbg','clearmonbg','monbg_static','clearmonbg_static'): s=s.replace(f'    Cmd_{c}, ',f'    Rec_skip2, ')
s=s.replace('static void (*const sScriptCmdTable','static void Rec_skip2(void) { sBattleAnimScriptPtr += 2; }\n\nstatic void (*const sScriptCmdTable'); wr('src/battle_anim.c',s)
sub('src/task.c',('(TaskFunc)((u16)(gTasks[taskId].data[followupFuncIndex]) | (gTasks[taskId].data[followupFuncIndex + 1] << 16))','(TaskFunc)PTR32((u16)(gTasks[taskId].data[followupFuncIndex]) | (gTasks[taskId].data[followupFuncIndex + 1] << 16))'))
sub('src/battle_anim_mons.c',('u32 callback = (u16)sprite->data[6] | (sprite->data[7] << 16);','void *callback = PTR32((u16)sprite->data[6] | ((u16)sprite->data[7] << 16));'),('return (void *)((u16)lo | ((u16)hi << 16))','return PTR32((u16)lo | ((u16)hi << 16))'))
s=rd('src/battle_anim_normal.c'); s=re.sub(r'\*\(u16 \*\)\(sprite->sShakePtrLo \| \(sprite->sShakePtrHi << 16\)\)','*(u16 *)PTR32((u16)sprite->sShakePtrLo | ((u16)sprite->sShakePtrHi << 16))',s); wr('src/battle_anim_normal.c',s)
# scripts: enums as constants, then a normal ELF assembly turned into C
shutil.copytree(f'{B}/include',f'{B}/ainc')
for d,_,fs in os.walk(f'{B}/ainc'):
    for f in fs:
        q=f'{d}/{f}'; t=open(q).read()
        def en(m):
            out,prev=[],None
            for e in re.sub(r'//.*|/\*.*?\*/','',m[1],flags=re.S).split(','):
                e=e.strip()
                if not e or e.startswith('#'): continue
                n,_,v=e.partition('='); n=n.strip(); out.append(f'#define {n} ({v.strip() or (f"{prev}+1" if prev else 0)})'); prev=n
            return '\n'.join(out)+'\n'
        t2=re.sub(r'(?:typedef )?enum(?:\s+__attribute__\(\([^)]*\)\))?\s*\w*\s*\{(.*?)\}\s*\w*\s*;',en,t,flags=re.S)
        if t2!=t: open(q,'w').write(t2)
s=rd('data/battle_anim_scripts.s')
s=re.sub(r'\.include "([^"]*)"',r'#include "\1"',s); s=re.sub(r'^(\w+)::',r'.global \1\n\1:',s,flags=re.M); s=re.sub(r'@.*','',s); wr('data/battle_anim_scripts.s',s)
s=rd('asm/macros/battle_anim_script.inc'); s=re.sub(r'(?m)^\s*@.*$','',s); wr('asm/macros/battle_anim_script.inc',s)
wr('asm/macros.inc',''); wr('constants/constants.inc','')
s=rd('src/battle_anim.c')
s=re.sub(r'(static void LoadMoveBg\(u16 bgId\)\n\{)',r'\1\n    extern int recBg; recBg = bgId;',s)
s=re.sub(r'(static void Cmd_choosetwoturnanim\(void\)\n\{)',r'\1\n    sBattleAnimScriptPtr = T2_READ_PTR(sBattleAnimScriptPtr + 5); return;',s); wr('src/battle_anim.c',s)
s=rd('src/battle_anim_mons.c'); s,n=re.subn(r'(void AnimLoadCompressedBgTilemap(?:HandleContest)?\([^)]*const void \*(\w+)[^)]*\)\n\{)',r'\1\n    extern const void *recLayer; recLayer = \2;',s)
s,k=re.subn(r'(void ClearBattleAnimBg\(u32 \w+\)\n\{)',r'\1\n    extern const void *recLayer; recLayer = 0;',s); assert (n,k)==(2,1); wr('src/battle_anim_mons.c',s)
