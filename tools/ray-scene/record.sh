#!/bin/sh
# Records the cutscene in which Rayquaza parts Groudon and Kyogre by running pokeemerald's own code on this computer, and
# writes tools/editions/emerald-ray-scene.json.gz: which picture is loaded where, how far colours are faded, registers and
# sprites, of every third game frame. No pictures, colours or tilemaps: build-art.mjs takes those from the decompilation.
# Then checks that the numbers and the pictures make what the game shows, to the pixel.
# Run it only to change what is recorded. Needs an Apple silicon Mac with clang, python3 and tools/build-art.mjs's clone.
set -e
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"; clone="$root/.cache/pokeemerald"; work="$root/.cache/ray-scene"
mkdir -p "$work"; cd "$work"
python3 "$here/../move-films/prep.py" "$clone"
python3 "$here/prep.py"
node "$here/pictures.mjs" "$clone"
sys="$(xcrun --show-sdk-path)/usr/include"; flags="-O1 -std=gnu17 -Iinclude -isystem $sys -DMODERN=1 -DBUGFIX -DUBFIX -DMAP_TRADE_CENTER=0 -DMAP_UNION_ROOM=0 -w -fno-strict-aliasing -fwrapv"
cd build; mkdir -p o
for f in src/rayquaza_scene.c src/sprite.c src/task.c src/trig.c src/palette.c src/random.c src/gpu_regs.c src/bg.c src/math_util.c src/util.c src/decompress.c src/dma3_manager.c src/scanline_effect.c src/menu.c src/menu_helpers.c pictures.c "$here/host.c"; do
  clang $flags -c "$f" -o "o/$(basename "$f" .c).o" &
done; wait
# Whatever this code only names becomes an empty stand-in: data is zeroes, functions return 0.
clang -o rec o/*.o 2>&1 | grep -oE '^  "_\w+"' | tr -d '" ' | sed 's/^_//' | python3 -c "
import sys,re
code='.text\n.p2align 2\n'; data='.data\n'
for n in sys.stdin.read().split():
    if re.match('g[A-Z]',n): data+=f'.globl _{n}\n.p2align 4\n_{n}: .space 65536\n'
    else: code+=f'.globl _{n}\n_{n}: mov x0, #0\nret\n'
print(code+data)" > stubs.s
clang -c stubs.s -o o/stubs.o; clang -w -o rec o/*.o
for scene in 0 1 2 3 4 5; do ./rec $scene "s$scene.rgb" "s$scene.mem" || touch failed & done; wait
if [ -e failed ]; then echo "a scene never ended"; exit 1; fi
cd ..
node "$here/pack.mjs" "$clone" "$root/tools/editions/emerald-ray-scene.json.gz"
node "$here/check.mjs" "$clone" build
