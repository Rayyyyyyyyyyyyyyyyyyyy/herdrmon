"""ELF object of the scripts -> C: bytes, with every pointer an index into gPtrs."""
import struct
b=open('scripts.elf','rb').read(); shoff=struct.unpack_from('<I',b,32)[0]; n=struct.unpack_from('<H',b,48)[0]
sh=[struct.unpack_from('<10I',b,shoff+40*i) for i in range(n)]; sn=struct.unpack_from('<H',b,50)[0]
st=lambda o:b[o:b.index(b'\0',o)].decode()
name=lambda s:st(sh[sn][4]+s[0]); idx={name(s):i for i,s in enumerate(sh)}
di=idx['script_data']; data=bytearray(b[sh[di][4]:sh[di][4]+sh[di][5]])
sy=sh[idx['.symtab']]; so=sh[sy[6]][4]; syms=[struct.unpack_from('<IIIBBH',b,sy[4]+16*i) for i in range(sy[5]//16)]
ptrs=['0']; seen={}; ext=set(); rel=sh[idx['.relscript_data']]
for i in range(rel[5]//8):
    off,info=struct.unpack_from('<II',b,rel[4]+8*i); s=syms[info>>8]; assert info&255==2,info&255
    add=struct.unpack_from('<I',data,off)[0]
    if s[5]==di: k=f'(void *)(gScript + {s[1]+add})'
    else: k=f'(void *)&{st(so+s[0])}'; ext.add(st(so+s[0])); assert add==0
    if k not in seen: seen[k]=len(ptrs); ptrs.append(k)
    struct.pack_into('<I',data,off,seen[k])
tab={st(so+s[0]):s[1] for s in syms if s[5]==di}
o='#include <stdint.h>\n'+''.join(f'extern char {e}[];\n' for e in sorted(ext))+f'const unsigned char gScript[{len(data)}] __attribute__((aligned(4))) = {{{",".join(map(str,data))}}};\n'
o+='void *const gPtrs[] = {\n'+',\n'.join(p if p=='0' else p.replace('(void *)&','(void *)') for p in ptrs)+'};\n'
o+=f'const int gMovesOffset = {tab["gBattleAnims_Moves"]};\nconst unsigned short gMovesWithQuietBGM[] = {{0xFFFF}};\nconst unsigned char *const gBattleAnims_StatusConditions[1], *const gBattleAnims_General[1], *const gBattleAnims_Special[1], *const gBattleAnims_Moves[1];\n'
open('build/scripts.c','w').write(o)
