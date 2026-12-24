// Plays a scene of the Rayquaza cutscene with the game's own code. Of every third frame it writes the picture, drawn as the
// screen would (the check), and the memory it was drawn from, for pack.mjs to turn into numbers.
#include "global.h"
#include "main.h"
#include "gpu_regs.h"
#include "palette.h"
#include "random.h"
#include "sprite.h"
#include "task.h"
#include "bg.h"
#include "scanline_effect.h"
void ProcessDma3Requests(void);
#include "rayquaza_scene.h"
#undef CpuSet
#undef CpuFastSet
int printf(const char *, ...); int atoi(const char *); void exit(int); double sin(double), cos(double);
typedef struct F F; F *fopen(const char *, const char *); unsigned long fwrite(const void *, unsigned long, unsigned long, F *); int fclose(F *);
unsigned char hwPltt[0x400], hwVram[0x20000], hwOam[0x400], hwReg[0x400];
static unsigned char arena[1 << 26]; static unsigned used;
void *AllocZeroed(u32 n) { void *p = arena + used; used += (n + 63) & ~63u; if (used > sizeof arena) exit(4); return p; }
void *Alloc(u32 n) { return AllocZeroed(n); }
void Free(void *p) {}
void CpuSet(const void *s, void *d, u32 c) { u32 n = c & 0x1FFFFF; if (c & (1 << 26)) { for (u32 i = 0; i < n; i++) ((u32 *)d)[i] = ((u32 *)s)[c & (1 << 24) ? 0 : i]; } else for (u32 i = 0; i < n; i++) ((u16 *)d)[i] = ((u16 *)s)[c & (1 << 24) ? 0 : i]; }
void CpuFastSet(const void *s, void *d, u32 c) { CpuSet(s, d, c | (1 << 26)); }
void hwDma(const void *s, void *d, unsigned c) { if ((c >> 28) & 3) return; if (c >> 31) CpuSet(s, d, (c & 0xFFFF) | (c & (1u << 24)) | (c & (1u << 26))); }
static void raw(const u32 *s, void *d) { u32 n = *s >> 8; for (u32 i = 0; i < n; i++) ((u8 *)d)[i] = ((const u8 *)(s + 1))[i]; }
void LZ77UnCompWram(const u32 *s, void *d) { raw(s, d); }
void LZ77UnCompVram(const u32 *s, void *d) { raw(s, d); }
void ObjAffineSet(struct ObjAffineSrcData *s, void *dst, s32 n, s32 off) {
    char *d = dst;
    for (; n--; s++) { double r = (s->rotation >> 8) * 3.14159265358979 / 128; s16 m[4] = { s->xScale * cos(r), -s->xScale * sin(r), s->yScale * sin(r), s->yScale * cos(r) }; for (int i = 0; i < 4; i++, d += off) *(s16 *)d = m[i]; }
}
void BgAffineSet(struct BgAffineSrcData *s, struct BgAffineDstData *d, s32 n) {
    double r = (s->alpha >> 8) * 3.14159265358979 / 128;
    d->pa = s->sx * cos(r); d->pb = -s->sx * sin(r); d->pc = s->sy * sin(r); d->pd = s->sy * cos(r);
    d->dx = s->texX - s->scrX * d->pa - s->scrY * d->pb; d->dy = s->texY - s->scrX * d->pc - s->scrY * d->pd;
}
void SetMainCallback2(MainCallback f) { gMain.callback2 = f; }
void SetVBlankCallback(IntrCallback f) { gMain.vblankCallback = f; }
void SetHBlankCallback(IntrCallback f) { gMain.hblankCallback = f; }
static int now, over; void PlaySE(u16 s) {}
static void done(void) { over = 1; }
#define R16(o) (*(u16 *)(hwReg + (o)))
#define PAL(i) (((u16 *)hwPltt)[i])
typedef struct { int c, pri, kind, semi; } Px; // kind 0-3 a layer, 4 a sprite, 5 the backdrop
static const u8 W[3][4] = { { 8, 16, 32, 64 }, { 16, 32, 32, 64 }, { 8, 8, 16, 32 } }, H[3][4] = { { 8, 16, 32, 64 }, { 8, 8, 16, 32 }, { 16, 32, 32, 64 } };
static int text(int b, int x, int y) {
    int c = R16(8 + 2 * b), sz = c >> 14, w = sz & 1 ? 512 : 256, h = sz & 2 ? 512 : 256; x = (x + R16(0x10 + 4 * b)) & (w - 1); y = (y + R16(0x12 + 4 * b)) & (h - 1);
    int blk = (x >> 8) + (y >> 8) * (w >> 8), e = *(u16 *)(hwVram + ((c >> 8) & 31) * 0x800 + blk * 0x800 + ((y & 255) >> 3) * 64 + ((x & 255) >> 3) * 2);
    int tx = e & 1024 ? 7 - (x & 7) : x & 7, ty = e & 2048 ? 7 - (y & 7) : y & 7; u8 *t = hwVram + ((c >> 2) & 3) * 0x4000;
    if (c & 128) { int p = t[(e & 1023) * 64 + ty * 8 + tx]; return p ? p : -1; }
    int p = t[(e & 1023) * 32 + ty * 4 + tx / 2]; p = tx & 1 ? p >> 4 : p & 15; return p ? (e >> 12) * 16 + p : -1;
}
static int affine(int b, int x, int y) {
    int o = b == 2 ? 0x20 : 0x30, c = R16(8 + 2 * b), n = 128 << (c >> 14); s32 rx = *(s32 *)(hwReg + o + 8) << 4 >> 4, ry = *(s32 *)(hwReg + o + 12) << 4 >> 4;
    int u = (rx + (s16)R16(o) * x + (s16)R16(o + 2) * y) >> 8, v = (ry + (s16)R16(o + 4) * x + (s16)R16(o + 6) * y) >> 8;
    if (c & 0x2000) u &= n - 1, v &= n - 1; else if (u < 0 || v < 0 || u >= n || v >= n) return -1;
    int p = hwVram[((c >> 2) & 3) * 0x4000 + hwVram[((c >> 8) & 31) * 0x800 + (v >> 3) * (n >> 3) + (u >> 3)] * 64 + (v & 7) * 8 + (u & 7)]; return p ? p : -1;
}
static void objects(int y, Px *line) {
    for (int x = 0; x < 240; x++) line[x].c = -1;
    for (int i = 0; i < 128; i++) {
        u16 *a = (u16 *)(hwOam + i * 8); int aff = a[0] & 256, dbl = aff && a[0] & 512; if (!aff && a[0] & 512) continue;
        int w = W[a[0] >> 14][a[1] >> 14], h = H[a[0] >> 14][a[1] >> 14], bw = dbl ? 2 * w : w, bh = dbl ? 2 * h : h, oy = a[0] & 255, ox = a[1] & 511; if (oy >= 160) oy -= 256; if (ox >= 240) ox -= 512;
        if (y < oy || y >= oy + bh) continue;
        s16 m[4] = { 256, 0, 0, 256 }; if (aff) for (int k = 0; k < 4; k++) m[k] = *(s16 *)(hwOam + ((a[1] >> 9) & 31) * 32 + 6 + 8 * k);
        for (int x = ox < 0 ? 0 : ox; x < ox + bw && x < 240; x++) {
            int dx = x - ox - bw / 2, dy = y - oy - bh / 2, u = ((m[0] * dx + m[1] * dy) >> 8) + w / 2, v = ((m[2] * dx + m[3] * dy) >> 8) + h / 2;
            if (!aff) { u = x - ox; v = y - oy; if (a[1] & 0x1000) u = w - 1 - u; if (a[1] & 0x2000) v = h - 1 - v; }
            if (u < 0 || v < 0 || u >= w || v >= h) continue;
            int big = a[0] >> 13 & 1, t = (a[2] & 1023) + ((v >> 3) * (w >> 3) + (u >> 3)) * (big ? 2 : 1), p = hwVram[0x10000 + ((t * 32 + (big ? (v & 7) * 8 + (u & 7) : (v & 7) * 4 + (u & 7) / 2)) & 0x7FFF)];
            if (!big) p = u & 1 ? p >> 4 : p & 15; if (!p) continue;
            int pri = (a[2] >> 10) & 3; if (line[x].c >= 0 && line[x].pri <= pri) continue;
            line[x] = (Px){ 256 + (big ? p : (a[2] >> 12) * 16 + p), pri, 4, ((a[0] >> 10) & 3) == 1 };
        }
    }
}
static u8 shot[160][240][3], lineRegs[112][0x58];
static void draw(void) {
    int disp = R16(0), mode = disp & 7;
    for (int y = 0; y < 160; y++) {
        R16(6) = y; Px obj[240]; if (gMain.hblankCallback) gMain.hblankCallback();
        if (gScanlineEffect.state) *(u16 *)gScanlineEffect.dmaDest = gScanlineEffectRegBuffers[gScanlineEffect.srcBuffer][y];
        if (y >= 24 && y < 136) for (int i = 0; i < 0x58; i++) lineRegs[y - 24][i] = hwReg[i];
        if (disp & 0x1000) objects(y, obj); else for (int x = 0; x < 240; x++) obj[x].c = -1;
        int cnt = R16(0x50), al = R16(0x52), by = R16(0x54) & 31;
        for (int x = 0; x < 240; x++) {
            int l = R16(0x40) >> 8, r = R16(0x40) & 255, t = R16(0x44) >> 8, b = R16(0x44) & 255, vis = 63;
            if (disp & 0x2000) vis = x >= l && x < (r > 240 || r < l ? 240 : r) && y >= t && y < (b > 160 || b < t ? 160 : b) ? R16(0x48) & 63 : R16(0x4A) & 63;
            Px top = { 0, 9, 5, 0 }, low = top;
            for (int p = 3; p >= 0; p--) {
                for (int g = 3; g >= 0; g--) if ((disp >> (8 + g) & 1) && (vis >> g & 1) && (R16(8 + 2 * g) & 3) == p) {
                    if ((mode == 1 && g == 3) || (mode == 2 && g < 2)) continue;
                    int c = (mode == 1 && g == 2) || mode == 2 ? affine(g, x, y) : text(g, x, y); if (c >= 0) low = top, top = (Px){ c, p, g, 0 };
                }
                if (obj[x].c >= 0 && obj[x].pri == p && vis & 16) low = top, top = obj[x];
            }
            int c1 = PAL(top.c), c2 = PAL(low.c), fx = cnt >> 6 & 3, first = cnt >> top.kind & 1, second = cnt >> (8 + low.kind) & 1; if (top.semi && second) fx = 1, first = 1; if (!(vis & 32)) fx = 0;
            for (int k = 0; k < 3; k++) {
                int v = c1 >> (5 * k) & 31, w = c2 >> (5 * k) & 31, ea = al & 31, eb = al >> 8 & 31; if (ea > 16) ea = 16; if (eb > 16) eb = 16; if (by > 16) by = 16;
                if (first && fx == 1 && second) v = (v * ea + w * eb) >> 4, v = v > 31 ? 31 : v; else if (first && fx == 2) v += (31 - v) * by >> 4; else if (first && fx == 3) v -= v * by >> 4;
                shot[y][x][k] = v * 255 / 31;
            }
        }
    }
    R16(6) = 200;
}
int main(int c, char **v) {
    int id = atoi(v[1]); F *f = fopen(v[2], "wb"), *m = fopen(v[3], "wb"); R16(6) = 200; InitGpuRegManager(); SeedRng(4); gPaletteFade.bufferTransferDisabled = 0;
    DoRayquazaScene(id, TRUE, done);
    for (; !over && now < 3000; now++) {
        gMain.callback2(); if (gMain.vblankCallback) gMain.vblankCallback(); CopyBufferedValuesToGpuRegs(); ProcessDma3Requests(); gMain.vblankCounter1++;
        draw(); if (now % 3) continue;
        fwrite(shot[24], 1, 112 * 240 * 3, f);
        fwrite(lineRegs, 1, sizeof lineRegs, m); fwrite(hwVram, 1, 0x18000, m); fwrite(hwPltt, 1, 0x400, m); fwrite(hwOam, 1, 0x400, m);
    }
    fclose(f); fclose(m); printf("scene %d: %d frames\n", id, now); return !over;
}
