#!/bin/sh
# Records every move's animation by running pokeemerald's own animation code on this computer, and writes
# tools/editions/emerald-films.json.gz: where every picture is in every third game frame, no pictures. The sounds each one
# starts, and when, go to emerald-move-sounds.json.
# Run it only to change what is recorded. Needs an Apple silicon Mac with clang, python3 and tools/build-art.mjs's clone.
set -e
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"; clone="$root/.cache/pokeemerald"; work="$root/.cache/move-films"
mkdir -p "$work"; cd "$work"
python3 "$here/prep.py" "$clone"
sys="$(xcrun --show-sdk-path)/usr/include"; flags="-O1 -std=gnu17 -Iinclude -isystem $sys -DMODERN=1 -DBUGFIX -DUBFIX -w -fno-strict-aliasing -fwrapv"
cd build; mkdir -p o
clang -target armv4t-none-eabi -x assembler-with-cpp -DTRUE=1 -DFALSE=0 -DBLDCNT_TGT1_BG3=8 -DBLDCNT_TGT1_OBJ=16 -DBLDCNT_TGT1_BD=32 -DBLDCNT_EFFECT_DARKEN=192 -Iainc -I. -c data/battle_anim_scripts.s -o ../scripts.elf
(cd ..; python3 "$here/scripts2c.py")
for f in src/battle_anim*.c src/sprite.c src/task.c src/trig.c src/palette.c src/palette_util.c src/random.c src/gpu_regs.c src/bg.c src/math_util.c src/util.c src/decompress.c src/battle_gfx_sfx_util.c scripts.c "$here/host.c"; do
  clang $flags -c "$f" -o "o/$(basename "$f" .c).o" &
done; wait
# Whatever the animation code only names becomes an empty stand-in: pictures one compressed header, functions return 0.
clang -o rec o/*.o 2>&1 | grep -oE '^  "_\w+"' | tr -d '" ' | sed 's/^_//' | python3 -c "
import sys,re
code='.text\n.p2align 2\n'; data='.data\n'
for n in sys.stdin.read().split():
    if not n.endswith('Buffer') and re.match(r'g(BattleAnimSprite(Gfx|Pal)|BattleAnimBg|.*(Gfx|Pal|Palette|Tiles|Tilemap)(_\w+)?\$)',n): data+=f'.globl _{n}\n.p2align 4\n_{n}: .long 0x00200010\n.space 60\n'
    elif re.match(r'g[A-Z]',n): data+=f'.globl _{n}\n.p2align 4\n_{n}: .space 8192\n'
    else: code+=f'.globl _{n}\n_{n}: mov x0, #0\nret\n'
print(code+data)" > stubs.s
clang -c stubs.s -o o/stubs.o; clang -w -o rec o/*.o 2>/dev/null
for from in 1 61 121 181 241 301; do to=$((from + 59)); [ $to -gt 354 ] && to=354; ./rec $from $to > "../part-$from" & done; wait
cd ..; cat part-1 part-61 part-121 part-181 part-241 part-301 > films.jsonl; rm part-*
if grep '^#FAIL' films.jsonl; then exit 1; fi
python3 "$here/pack.py" "$clone" "$root/tools/editions/emerald-films.json.gz" "$root/tools/editions/emerald-move-sounds.json"
