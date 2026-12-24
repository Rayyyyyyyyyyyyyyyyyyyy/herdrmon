"""The changes the cutscene needs on top of tools/move-films/prep.py, in build/, to run natively."""
import re
def sub(f,*prs):
    s=open(f'build/{f}').read()
    for a,b,n in prs:
        s,k=re.subn(a,b,s); assert k==n,(f,a,k)
    open(f'build/{f}','w').write(s)
# Nothing interrupts these loops here, so they copy what they wait for themselves.
sub('src/rayquaza_scene.c',(r'(while \(FreeTempTileDataBuffersIfPossible\(\)\))\s*;',r'\1 ProcessDma3Requests();',5),
 (r'(#include "rayquaza_scene.h"\n)',r'\1void ProcessDma3Requests(void);\n',1))
# Addresses are not the console's: a tilemap is set or it isn't, and registers are counted from the first.
sub('src/bg.c',(r'if \(sGpuBgConfigs2\[bg\]\.tilemap > \(void \*\)IWRAM_END\)\s*return TRUE;\s*else ','',1))
sub('include/scanline_effect.h',(r'\(REG_ADDR_(BG\dHOFS|BG\dVOFS) - REG_ADDR_BG0HOFS\)',r'(REG_OFFSET_\1 - REG_OFFSET_BG0HOFS)',8))
