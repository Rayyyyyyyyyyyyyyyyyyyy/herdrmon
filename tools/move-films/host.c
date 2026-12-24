// Plays every move's animation with the game's own code and writes down what is on screen.
#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_bg.h"
#include "data.h"
#include "gpu_regs.h"
#include "main.h"
#include "palette.h"
#include "random.h"
#include "sprite.h"
#include "task.h"
#include "pokemon.h"
#include "scanline_effect.h"
#include "constants/moves.h"
#undef GetMonData
#undef CpuSet
#undef CpuFastSet
int printf(const char *, ...); int fflush(void *); int fork(void); int waitpid(int, int *, int); void _exit(int); int atoi(const char *); unsigned alarm(unsigned);
double atan2(double, double), sin(double), cos(double);
typedef struct { const char *f; void *b; const char *n; void *a; } DlInfo; int dladdr(const void *, DlInfo *);
unsigned char hwPltt[0x400], hwVram[0x20000], hwOam[0x400], hwReg[0x400];
extern const unsigned char gScript[]; extern const int gMovesOffset; extern void *const gPtrs[];
static unsigned char arena[1 << 25]; static unsigned used;
void *AllocZeroed(u32 n) { void *p = arena + used; used += (n + 63) & ~63u; if (used > sizeof arena) _exit(4); return p; }
void *Alloc(u32 n) { return AllocZeroed(n); }
void Free(void *p) {}
void CpuSet(const void *s, void *d, u32 c) { u32 n = c & 0x1FFFFF; if (c & (1 << 26)) { for (u32 i = 0; i < n; i++) ((u32 *)d)[i] = ((u32 *)s)[c & (1 << 24) ? 0 : i]; } else for (u32 i = 0; i < n; i++) ((u16 *)d)[i] = ((u16 *)s)[c & (1 << 24) ? 0 : i]; }
void CpuFastSet(const void *s, void *d, u32 c) { CpuSet(s, d, c | (1 << 26)); }
void hwDma(const void *s, void *d, unsigned c) {}
// Colour 1 black and colour 2 white, so what a fade did to a palette can be read back.
void LZ77UnCompWram(const u32 *s, void *d) { ((u16 *)d)[1] = 0; ((u16 *)d)[2] = 0x7FFF; }
void LZ77UnCompVram(const u32 *s, void *d) {}
void ObjAffineSet(struct ObjAffineSrcData *s, void *dst, s32 n, s32 off) {
    char *d = dst;
    for (; n--; s++) { double r = (s->rotation >> 8) * 3.14159265358979 / 128; s16 m[4] = { s->xScale * cos(r), -s->xScale * sin(r), s->yScale * sin(r), s->yScale * cos(r) }; for (int i = 0; i < 4; i++, d += off) *(s16 *)d = m[i]; }
}
u16 ArcTan2(s16 x, s16 y) { return (u16)(s32)(atan2(y, x) * 32768 / 3.14159265358979); }
u32 GetMonData2(struct Pokemon *m, s32 f) { return f == MON_DATA_SPECIES ? 1 : f == MON_DATA_PERSONALITY ? 0 : 50; }
bool8 IsSpeciesNotUnown(u16 s) { return TRUE; }

// Sounds as they start: [frame, player (0 the song's own, 1, 2, or 3 a cry), song or cry mode, panning]; song -1 only pans, -2 stops the player.
static int heard[4000][4], heardN, now;
static void hear(int player, int song, int pan) { if (heardN < 4000) { int *h = heard[heardN++]; h[0] = now; h[1] = player; h[2] = song; h[3] = pan; } }
void PlaySE(u16 song) { hear(0, song, 0); }
void PlaySE12WithPanning(u16 song, s8 pan) { hear(0, song, pan); }
void PlaySE1WithPanning(u16 song, s8 pan) { hear(1, song, pan); }
void PlaySE2WithPanning(u16 song, s8 pan) { hear(2, song, pan); }
void SE12PanpotControl(s8 pan) { hear(0, -1, pan); }
void PlayCry_ByMode(u16 species, s8 pan, u8 mode) { hear(3, mode, pan); }
void PlayCry_DuckNoRestore(u16 species, s8 pan, u8 mode) { hear(3, mode, pan); }
extern struct MusicPlayerInfo gMPlayInfo_SE1, gMPlayInfo_SE2;
void m4aMPlayStop(struct MusicPlayerInfo *player) { if (player == &gMPlayInfo_SE1) hear(1, -2, 0); if (player == &gMPlayInfo_SE2) hear(2, -2, 0); }

int recBg = -1; const void *recLayer; u32 recNow;
void DrawMainBattleBackground(void) { recBg = -1; }
static const struct OamData monOam = { .affineMode = ST_OAM_AFFINE_NORMAL, .shape = SPRITE_SHAPE(64x64), .size = SPRITE_SIZE(64x64), .priority = 2 };
static const u8 monPixels[0x800]; static const struct SpriteFrameImage monImages[] = { { monPixels, 0x800 } };
static const struct SpriteTemplate monTemplate = { TAG_NONE, TAG_NONE, &monOam, gDummySpriteAnimTable, monImages, gDummySpriteAffineAnimTable, SpriteCallbackDummy };
static struct BattleSpriteInfo infos[4]; static struct BattleHealthboxInfo boxes[4]; static struct BattleAnimationInfo animInfo; static struct BattleBarInfo bars[4];
static struct BattleSpriteData spriteData = { infos, boxes, &animInfo, bars }; static struct MonSpritesGfx monGfx;
static const u8 W[3][4] = { { 8, 16, 32, 64 }, { 16, 32, 32, 64 }, { 8, 8, 16, 32 } }, H[3][4] = { { 8, 16, 32, 64 }, { 8, 8, 16, 32 }, { 16, 32, 32, 64 } };

static void tint(int p) { u16 b = gPlttBufferFaded[p * 16 + 1], w = gPlttBufferFaded[p * 16 + 2]; printf("[%d,%d]", b, w); }
static void matrix(struct Sprite *s) {
    struct OamMatrix *m = &gOamMatrices[s->oam.matrixNum];
    if (s->oam.affineMode & 1) printf("[%d,%d,%d,%d]", m->a, m->b, m->c, m->d);
    else printf("%d", (s->oam.matrixNum >> 3) & 3);
}
// Surf shows its wave on some lines only: how strong, from which line to which.
static int wave(int what) {
    int most = 0, from = 112, to = 0;
    for (int i = 0; i < 112; i++) { int a = gScanlineEffectRegBuffers[0][i] & 31; if (a > most) most = a; if (a) { if (i < from) from = i; to = i + 1; } }
    return what == 0 ? most : what == 1 ? from : to;
}
static void snap(int first) {
    u16 bld = GetGpuReg(REG_OFFSET_BLDALPHA), cnt = GetGpuReg(REG_OFFSET_BLDCNT);
    DlInfo info; const char *layer = recLayer && dladdr(recLayer, &info) ? info.n : "";
    printf("%s{\"bg\":%d,\"bx\":%d,\"by\":%d,\"y\":%d,\"eva\":%d,\"evb\":%d,\"cnt\":%d,\"l\":\"%s\",\"l1\":[%d,%d,%d,%d,%d],\"l2\":[%d,%d],\"disp\":%d,\"win\":[%d,%d,%d,%d],\"t\":[", first ? "" : ",", recBg, (s16)gBattle_BG3_X, (s16)gBattle_BG3_Y,
        (cnt >> 6) == 3 ? GetGpuReg(REG_OFFSET_BLDY) : (cnt >> 6) == 2 ? -GetGpuReg(REG_OFFSET_BLDY) : 0, bld & 31, bld >> 8, cnt, layer, (s16)gBattle_BG1_X, (s16)gBattle_BG1_Y, wave(0), wave(1), wave(2), (s16)gBattle_BG2_X, (s16)gBattle_BG2_Y, GetGpuReg(REG_OFFSET_DISPCNT), gBattle_WIN0H, gBattle_WIN0V, GetGpuReg(REG_OFFSET_WININ), GetGpuReg(REG_OFFSET_WINOUT));
    tint(2); printf(","); tint(16); printf(","); tint(17); printf("],\"m\":[");
    for (int i = 0; i < 2; i++) { struct Sprite *s = &gSprites[gBattlerSpriteIds[i]]; printf("%s[%d,%d,%d,", i ? "," : "", s->x + s->x2, s->y + s->y2, !s->invisible && s->inUse ? s->oam.objMode == 1 ? 2 : 1 : 0); matrix(s); printf(",%d]", s->oam.priority * 256 + s->subpriority); }
    printf("],\"s\":["); int n = 0;
    for (int i = 0; i < MAX_SPRITES; i++) {
        struct Sprite *s = &gSprites[i]; int mon = -1;
        if (!s->inUse || s->invisible || i == gBattlerSpriteIds[0] || i == gBattlerSpriteIds[1] || i == gHealthboxSpriteIds[0] || i == gHealthboxSpriteIds[1]) continue;
        for (int b = 0; b < 2; b++) if (s->template == &monTemplate && s->oam.tileNum == gSprites[gBattlerSpriteIds[b]].oam.tileNum) mon = b;
        int x = s->x + s->x2 + (s->coordOffsetEnabled ? gSpriteCoordOffsetX : 0), y = s->y + s->y2 + (s->coordOffsetEnabled ? gSpriteCoordOffsetY : 0);
        printf("%s[%d,%d,%d,%d,%d,%d,", n++ ? "," : "", mon >= 0 ? mon : s->template->tileTag, mon >= 0 ? 0 : s->oam.tileNum - s->sheetTileStart, W[s->oam.shape][s->oam.size], H[s->oam.shape][s->oam.size], x, y);
        matrix(s); printf(",%d,%d,%d,", s->oam.priority, s->subpriority, s->oam.objMode); tint(16 + s->oam.paletteNum); printf(",%d]", s->template->paletteTag);
    }
    printf("]}");
}
static void play(int move, int attacker) {
    static const u8 X[2] = { 72, 176 }, Y[2] = { 80, 40 };
    ResetSpriteData(); ResetTasks(); FreeAllSpritePalettes(); ResetPaletteFade(); SeedRng(move * 7 + attacker);
    gReservedSpritePaletteCount = 4; gBattlersCount = 2; gBattleSpritesDataPtr = &spriteData; gMonSpritesGfxPtr = &monGfx; monGfx.buffer = AllocZeroed(0x8000);
    for (int i = 0; i < 4; i++) { gBattlerPositions[i] = i < 2 ? i : 0xFF; gBattlerPartyIndexes[i] = 0; monGfx.sprites.ptr[i] = AllocZeroed(0x2000); }
    for (int i = 0; i < 440; i++) { ((struct MonCoords *)gMonFrontPicCoords)[i].size = 0x88; ((struct MonCoords *)gMonBackPicCoords)[i].size = 0x88; }
    for (int i = 0; i < 32; i++) for (int k = 0; k < 2; k++) (k ? gPlttBufferFaded : gPlttBufferUnfaded)[i * 16 + 2] = 0x7FFF;
    for (int i = 0; i < 2; i++) {
        int id = gBattlerSpriteIds[i] = CreateSprite(&monTemplate, X[i], Y[i], GetBattlerSpriteSubpriority(i));
        gSprites[id].oam.paletteNum = i; gSprites[id].data[0] = i; gSprites[id].data[2] = 1; gSprites[id].data[3] = 0;
    }
    for (int i = 0; i < 2; i++) { int id = gHealthboxSpriteIds[i] = CreateSprite(&monTemplate, 0, 0, 1); gSprites[id].invisible = TRUE; gSprites[id].oam.affineParam = id; }
    gBattleAnimBgTileBuffer = AllocZeroed(0x4000); gBattleAnimBgTilemapBuffer = AllocZeroed(0x4000); gMain.inBattle = TRUE; gBattlerAttacker = attacker; gBattlerTarget = attacker ^ 1; ClearBattleAnimationVars();
    gAnimMoveDmg = 60; gAnimMovePower = 80; gAnimFriendship = 255; gAnimDisableStructPtr = AllocZeroed(256);
    SetGpuReg(REG_OFFSET_DISPCNT, DISPCNT_OBJ_ON | DISPCNT_BG_ALL_ON | DISPCNT_OBJ_1D_MAP);
    static const u8 *table[1]; table[0] = gPtrs[T2_READ_32(gScript + gMovesOffset + 4 * move)];
    DoMoveAnim(0); LaunchBattleAnimation(table, 0, FALSE);
    printf("{\"move\":%d,\"by\":%d,\"f\":[", move, attacker);
    int t = 0; heardN = now = 0;
    for (; gAnimScriptActive && t < 1500; t++) {
        now = t;
        gAnimScriptCallback(); AnimateSprites(); BuildOamBuffer();
        if (t % 3 == 0) snap(!t);
        TransferPlttBuffer(); UpdatePaletteFade(); RunTasks(); gMain.vblankCounter1++;
    }
    printf("],\"len\":%d,\"heard\":[", t);
    for (int i = 0; i < heardN; i++) printf("%s[%d,%d,%d,%d]", i ? "," : "", heard[i][0], heard[i][1], heard[i][2], heard[i][3]);
    printf("]}\n"); fflush(0);
}
int main(int c, char **v) {
    int from = c > 1 ? atoi(v[1]) : 1, to = c > 2 ? atoi(v[2]) : from;
    for (int m = from; m <= to; m++) for (int a = 0; a < 2; a++) {
        int pid = fork(); if (!pid) { alarm(5); play(m, a); _exit(0); }
        int st; waitpid(pid, &st, 0); if (st) { printf("\n#FAIL %d %d %d\n", m, a, st); fflush(0); }
    }
}
