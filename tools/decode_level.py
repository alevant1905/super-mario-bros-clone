#!/usr/bin/env python3
"""Rebuild the World 1-1 layout from the Super Mario Bros. (NES) program itself.

Instead of hand-made level notes, this transliterates the parts of the original
game that build a level and runs them on the real level data, so the layout it
produces is the layout the NES game draws:

    RenderSceneryTerrain   clear the 13-row metatile buffer, draw background
                           scenery, draw terrain, then fill the block buffer
    ProcessAreaData        3-slot object buffer, page/column start rules
    DecodeAreaData         decode one 2-byte object record into an object id
    GetLrgObjAttrib / ChkLrgObjLength / ChkLrgObjFixedLength / RenderUnderPart
    RowOfBricks, RowOfSolidBlocks, ColumnOfBricks, ColumnOfSolidBlocks,
    QuestionBlock(+Row), BrickWithItem, BrickWithCoins, Hidden1UpBlock,
    EmptyBlock, Hole_Empty, VerticalPipe, StaircaseObject, CastleObject,
    FlagpoleObject

Everything is read out of .smb_research/smb_dis.txt (a commented disassembly of
the original ROM), so the tables and the 1-1 object records come from the game.

usage:  python3 tools/decode_level.py dump      # ASCII map + object log
        python3 tools/decode_level.py records   # decoded 1-1 object records
"""

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DIS = os.path.join(ROOT, ".smb_research", "smb_dis.txt")

# ---------------------------------------------------------------------------
# 1. Pull the tables and the 1-1 object records out of the disassembly.
# ---------------------------------------------------------------------------

DB_RE = re.compile(r"\.db\s+(.*)$")


def _value(tok):
    tok = tok.strip()
    if tok.startswith("$"):
        return int(tok[1:], 16)
    if tok.startswith("%"):
        return int(tok[1:], 2)
    return int(tok)


with open(DIS, "r", encoding="utf-8", errors="replace") as _fh:
    LINES = _fh.read().split("\n")


def label_line(name):
    pat = re.compile(r"^" + re.escape(name) + r"\s*:")
    for i, line in enumerate(LINES):
        if pat.match(line):
            return i
    raise KeyError(name)


def table(name):
    """Read a .db table (any number of lines) that starts at `name:`."""
    i = label_line(name) + 1
    out = []
    while i < len(LINES):
        line = LINES[i]
        m = DB_RE.search(line)
        if m:
            for tok in m.group(1).split(";")[0].split(","):
                tok = tok.strip()
                if tok:
                    out.append(_value(tok))
        elif not line.strip() or line.startswith(" "):
            pass  # blank / comment-only lines belong to the table
        else:
            break
        i += 1
    return out


def area_records(label):
    """The 2-byte object records of one area (header skipped, as the ROM does)."""
    raw = table(label)
    recs = []
    i = 2  # GetAreaDataAddrs advances the area pointer by 2 header bytes
    while i < len(raw):
        b0 = raw[i]
        b1 = raw[i + 1] if i + 1 < len(raw) else 0x00
        recs.append((b0, b1))
        if b0 == 0xFD:
            break
        i += 2
    return recs, raw[0], raw[1]


def enemy_records(label):
    """The raw enemy object records of one area.

    Unlike the area data, the enemy data has no header: ProcessEnemyData starts
    at the very first byte (EnemyDataOffset = 0) and walks the records until the
    $ff terminator.
    """
    return table(label)


AREA_DATA_LABEL = "L_GroundArea6"   # ;level 1-1
ENEMY_DATA_LABEL = "E_GroundArea6"  # ;level 1-1

BSceneDataOffsets = table("BSceneDataOffsets")
BackSceneryData = table("BackSceneryData")
BackSceneryMetatiles = table("BackSceneryMetatiles")
TerrainMetatiles = table("TerrainMetatiles")
TerrainRenderBits = table("TerrainRenderBits")
Bitmasks = table("Bitmasks")
BlockBuffLowBounds = table("BlockBuffLowBounds")
VerticalPipeData = table("VerticalPipeData")
BrickMetatiles = table("BrickMetatiles")
SolidBlockMetatiles = table("SolidBlockMetatiles")
CoinMetatileData = table("CoinMetatileData")
HoleMetatiles = table("HoleMetatiles")
BrickQBlockMetatiles = table("BrickQBlockMetatiles")
StaircaseHeightData = table("StaircaseHeightData")
StaircaseRowData = table("StaircaseRowData")
CastleMetatiles = table("CastleMetatiles")
FSceneDataOffsets = table("FSceneDataOffsets")     # 3120  $00,$0d,$1a
ForeSceneryData = table("ForeSceneryData")        # 3123  in water / wall / over water

# Jump table of DecodeAreaData ($00 + $07), in the order of the .dw lists.
JUMP_TABLE = [
    "VerticalPipe", "AreaStyleObject", "RowOfBricks", "RowOfSolidBlocks",
    "RowOfCoins", "ColumnOfBricks", "ColumnOfSolidBlocks", "VerticalPipe",
    "Hole_Empty", "PulleyRopeObject", "Bridge_High", "Bridge_Middle",
    "Bridge_Low", "Hole_Water", "QuestionBlockRow_High", "QuestionBlockRow_Low",
    "EndlessRope", "BalancePlatRope", "CastleObject", "StaircaseObject",
    "ExitPipe", "FlagBalls_Residual",
    "QuestionBlock_power", "QuestionBlock_coin", "QuestionBlock_hidden",
    "Hidden1UpBlock", "BrickWithItem_power", "BrickWithItem_vine",
    "BrickWithItem_star", "BrickWithCoins", "BrickWithItem_1up", "WaterPipe",
    "EmptyBlock", "Jumpspring",
    "IntroPipe", "FlagpoleObject", "AxeObj", "ChainObj", "CastleBridgeObj",
    "ScrollLockObject_Warp",
    "ScrollLockObject", "ScrollLockObject", "AreaFrenzy", "AreaFrenzy",
    "AreaFrenzy", "LoopCmdE", "AlterAreaAttributes",
]


# World 1: WorldAddrOffsets/AreaAddrOffsets (SMBDIS 4482) are $25,$29,$c0,$26,$60.
# GetAreaType (SMBDIS 4361) takes the area type from bits 5-6 of the area byte:
#   0 water, 1 ground, 2 underground, 3 castle;  AreaDataOffset = byte & $1f.
#   $25 -> L_GroundArea6    ;level 1-1
#   $29 -> L_GroundArea10   ;the auto-walk pipe intro area shown before 1-2
#   $c0 -> L_UndergroundArea1 ;level 1-2
#   $26 -> L_GroundArea7      ;level 1-3/5-3
#   $60 -> L_CastleArea1      ;level 1-4/6-4
#   area_index  = the area byte & $1f (AreaDataOffset, GetAreaType, SMBDIS 4361)
#   type        = bits 5-6 of the area byte: 0 water, 1 ground, 2 underground, 3 castle
LEVELS = {
    "1-1": dict(area="L_GroundArea6", enemy="E_GroundArea6", type=1,
                area_byte=0x25, world=1, level=1, area_index=0),
    "1-2intro": dict(area="L_GroundArea10", enemy="E_GroundArea10", type=1,
                     area_byte=0x29, world=1, level=2, area_index=1),
    "1-2": dict(area="L_UndergroundArea1", enemy="E_UndergroundArea1", type=2,
                area_byte=0xc0, world=1, level=2, area_index=2),
    "1-3": dict(area="L_GroundArea7", enemy="E_GroundArea7", type=1,
                area_byte=0x26, world=1, level=3, area_index=3),
    "1-4": dict(area="L_CastleArea1", enemy="E_CastleArea1", type=3,
                area_byte=0x60, world=1, level=4, area_index=4),
    # The coin room 1-2's first pipe pair leads to.  Area byte $c2: low five
    # bits give AreaAddrsLOffset 2, AreaDataHOffsets[2] is $19, and
    # AreaDataAddrLow[$19+2] = L_UndergroundArea3; EnemyAddrHOffsets[2] is $1c,
    # and EnemyDataAddrLow[$1c+2] = E_UndergroundArea3 (SMBDIS 4483-4514).
    "1-2bonus": dict(area="L_UndergroundArea3", enemy="E_UndergroundArea3", type=2,
                     area_byte=0xc2, world=1, level=2, area_index=2),
    # Worlds 2, 3 and 4, level 1 of each.  The area byte comes from the ROM's own
    # World n Areas table (SMBDIS 4467-4474): World2Areas[0] is $28, World3Areas[0]
    # is $24 and World4Areas[0] is $22, and GetAreaType (SMBDIS 4361) takes the
    # area type from bits 6-5 of that byte - all three are %01, ground - with the
    # five low bits indexing the ground-area table: $28 -> GroundArea9 (2-1),
    # $24 -> GroundArea5 (3-1), $22 -> GroundArea3 (4-1).
    "2-1": dict(area="L_GroundArea9", enemy="E_GroundArea9", type=1,
                area_byte=0x28, world=2, level=1, area_index=1),
    "3-1": dict(area="L_GroundArea5", enemy="E_GroundArea5", type=1,
                area_byte=0x24, world=3, level=1, area_index=1),
    "4-1": dict(area="L_GroundArea3", enemy="E_GroundArea3", type=1,
                area_byte=0x22, world=4, level=1, area_index=1),
    # --- World 2 ---------------------------------------------------------
    # World2Areas (SMBDIS 4468) is $28, $29, $01, $27, $62 - five slots, just
    # like World 1: level 1, the shared pipe-intro area (GroundArea10, byte
    # $29), then the water level 2-2 (WaterArea2, byte $01), 2-3 (GroundArea8)
    # and the castle 2-4 (CastleArea3).  GetAreaType takes the area type from
    # bits 5-6 of the byte, so $01 is %00 = water and $62 is %11 = castle.
    "2-2intro": dict(area="L_GroundArea10", enemy="E_GroundArea10", type=1,
                     area_byte=0x29, world=2, level=2, area_index=9),
    "2-2": dict(area="L_WaterArea2", enemy="E_WaterArea2", type=0,
                area_byte=0x01, world=2, level=2, area_index=1),
    "2-3": dict(area="L_GroundArea8", enemy="E_GroundArea8", type=1,
                area_byte=0x27, world=2, level=3, area_index=7),
    "2-4": dict(area="L_CastleArea3", enemy="E_CastleArea3", type=3,
                area_byte=0x62, world=2, level=4, area_index=2),
    # --- World 3 ---------------------------------------------------------
    # World3Areas (SMBDIS 4469) is $24, $35, $20, $63 - only four slots, so
    # World 3 has no pipe-intro area of its own: 3-1 hands straight over to 3-2.
    "3-2": dict(area="L_GroundArea22", enemy="E_GroundArea22", type=1,
                area_byte=0x35, world=3, level=2, area_index=21),
    "3-3": dict(area="L_GroundArea1", enemy="E_GroundArea1", type=1,
                area_byte=0x20, world=3, level=3, area_index=0),
    "3-4": dict(area="L_CastleArea4", enemy="E_CastleArea4", type=3,
                area_byte=0x63, world=3, level=4, area_index=3),
    # --- World 4 ---------------------------------------------------------
    # World4Areas (SMBDIS 4470) is $22, $29, $41, $2c, $61 - five slots, so
    # World 4 has the pipe intro too; its 4-2 is underground (UndergroundArea2).
    "4-2intro": dict(area="L_GroundArea10", enemy="E_GroundArea10", type=1,
                     area_byte=0x29, world=4, level=2, area_index=9),
    "4-2": dict(area="L_UndergroundArea2", enemy="E_UndergroundArea2", type=2,
                area_byte=0x41, world=4, level=2, area_index=1),
    "4-3": dict(area="L_GroundArea13", enemy="E_GroundArea13", type=1,
                area_byte=0x2c, world=4, level=3, area_index=12),
    "4-4": dict(area="L_CastleArea2", enemy="E_CastleArea2", type=3,
                area_byte=0x61, world=4, level=4, area_index=1),
    # --- World 5 ---------------------------------------------------------
    # World5Areas (SMBDIS 4471) is $2a, $31, $26, $62 - four slots.  Secondary
    # hard mode switches on for 5-3 and 5-4 and every level of worlds 6-8
    # (DoneInitArea, SMBDIS 2694), which is what adds the d6-marked enemies.
    "5-1": dict(area="L_GroundArea11", enemy="E_GroundArea11", type=1,
                area_byte=0x2a, world=5, level=1, area_index=10),
    "5-2": dict(area="L_GroundArea18", enemy="E_GroundArea18", type=1,
                area_byte=0x31, world=5, level=2, area_index=17),
    "5-3": dict(area="L_GroundArea7", enemy="E_GroundArea7", type=1,
                area_byte=0x26, world=5, level=3, area_index=6),
    "5-4": dict(area="L_CastleArea3", enemy="E_CastleArea3", type=3,
                area_byte=0x62, world=5, level=4, area_index=2),
    # --- World 6 ---------------------------------------------------------
    # World6Areas (SMBDIS 4472) is $2e, $23, $2d, $60.
    "6-1": dict(area="L_GroundArea15", enemy="E_GroundArea15", type=1,
                area_byte=0x2e, world=6, level=1, area_index=14),
    "6-2": dict(area="L_GroundArea4", enemy="E_GroundArea4", type=1,
                area_byte=0x23, world=6, level=2, area_index=3),
    "6-3": dict(area="L_GroundArea14", enemy="E_GroundArea14", type=1,
                area_byte=0x2d, world=6, level=3, area_index=13),
    "6-4": dict(area="L_CastleArea1", enemy="E_CastleArea1", type=3,
                area_byte=0x60, world=6, level=4, area_index=0),
    # --- World 7 ---------------------------------------------------------
    # World7Areas (SMBDIS 4473) is $33, $29, $01, $27, $64 - five slots, and
    # 7-2 is the same water area World 2's 2-2 uses (WaterArea2).
    "7-1": dict(area="L_GroundArea20", enemy="E_GroundArea20", type=1,
                area_byte=0x33, world=7, level=1, area_index=19),
    "7-2intro": dict(area="L_GroundArea10", enemy="E_GroundArea10", type=1,
                     area_byte=0x29, world=7, level=2, area_index=9),
    "7-2": dict(area="L_WaterArea2", enemy="E_WaterArea2", type=0,
                area_byte=0x01, world=7, level=2, area_index=1),
    "7-3": dict(area="L_GroundArea8", enemy="E_GroundArea8", type=1,
                area_byte=0x27, world=7, level=3, area_index=7),
    "7-4": dict(area="L_CastleArea5", enemy="E_CastleArea5", type=3,
                area_byte=0x64, world=7, level=4, area_index=4),
    # --- World 8 ---------------------------------------------------------
    # World8Areas (SMBDIS 4474) is $30, $32, $21, $65.
    "8-1": dict(area="L_GroundArea17", enemy="E_GroundArea17", type=1,
                area_byte=0x30, world=8, level=1, area_index=16),
    "8-2": dict(area="L_GroundArea19", enemy="E_GroundArea19", type=1,
                area_byte=0x32, world=8, level=2, area_index=18),
    "8-3": dict(area="L_GroundArea2", enemy="E_GroundArea2", type=1,
                area_byte=0x21, world=8, level=3, area_index=1),
    "8-4": dict(area="L_CastleArea6", enemy="E_CastleArea6", type=3,
                area_byte=0x65, world=8, level=4, area_index=5),
}


def needs_sechard(world, level):
    """Secondary hard mode, per DoneInitArea (SMBDIS 2694).

    The ROM turns it on for human world 5's levels 3 and 4 and for every level
    of worlds 6, 7 and 8.  `world` and `level` are the human 1-based numbers.
    """
    if world >= 6:
        return 1
    if world == 5 and level >= 3:
        return 1
    return 0

# HalfwayPageNybbles (SMBDIS 2896): one byte per level, ordered -1/-2 then
# -3/-4 for each world.  PlayerLoseLife picks the byte with
# WorldNumber * 2 (+1 for areas -3/-4) and the nybble with the LSB of the level
# number, which is where a level restarts after a death.
HalfwayPageNybbles = table("HalfwayPageNybbles")    # 2896


def halfway_page(world, level_number):
    """PlayerLoseLife/GetHalfway (SMBDIS 2916-2940) for a level.

    `world` and `level_number` are the human 1-based numbers used in LEVELS;
    the ROM indexes these tables with the 0-based WorldNumber/LevelNumber.
    World 1 therefore uses bytes 0 and 1 ($56, $40), which gives
    1-1 -> 5, 1-2 -> 6, 1-3 -> 4, 1-4 -> 0.
    """
    ln = level_number - 1
    off = (world - 1) * 2
    if ln & 2:
        off += 1
    byte = HalfwayPageNybbles[off]
    return (byte & 0x0F) if (ln & 1) else (byte >> 4)


# Tables the new object renderers use (SMBDIS line given in each comment).
SidePipeShaftData = [0x15, 0x14, 0x00, 0x00]      # 3800
SidePipeTopPart = [0x15, 0x1e, 0x1d, 0x1c]        # 3803
SidePipeBottomPart = [0x15, 0x21, 0x20, 0x1f]     # 3806
IntroPipeEnd = 0x14                               # VerticalPipeData+$0a, 3816
FrenzyIDData = {8: 0x14, 9: 0x17, 10: 0x18}       # 3605, indexed by oid-8
C_ObjectRow = [0x06, 0x07, 0x08]                  # 4025, indexed by oid-2
C_ObjectMetatile = [0xc5, 0x0c, 0x89]             # 4027
PulleyRopeMetatiles = [0x42, 0x41, 0x43]          # 3679

# WarpZoneNumbers (SMBDIS 1682).  WarpZoneControl selects the row, and each
# row holds the three numbers printed above a warp zone's pipes; HandlePipeEntry
# (SMBDIS 12301) decrements the number and uses it as the destination world.
WarpZoneNumbers = [0x04, 0x03, 0x02, 0x00,
                   0x24, 0x05, 0x24, 0x00,
                   0x08, 0x07, 0x06, 0x00]

SMALL_OID = {
    "QuestionBlock_power": 0, "QuestionBlock_coin": 1, "QuestionBlock_hidden": 2,
    "Hidden1UpBlock": 3, "BrickWithItem_power": 4, "BrickWithItem_vine": 5,
    "BrickWithItem_star": 6, "BrickWithCoins": 7, "BrickWithItem_1up": 8,
}

SMALL_CONTENT = {
    "QuestionBlock_power": "power", "QuestionBlock_coin": "coin",
    "QuestionBlock_hidden": "coin", "Hidden1UpBlock": "1up",
    "BrickWithItem_power": "power", "BrickWithItem_vine": "vine",
    "BrickWithItem_star": "star", "BrickWithCoins": "coin",
    "BrickWithItem_1up": "1up",
}


class Header:
    """GetAreaDataAddrs: the two header bytes of an area's data block."""

    def __init__(self, b0, b1):
        self.ForegroundScenery = 0
        self.BackgroundColorCtrl = 0
        v = b0 & 0x07
        if v >= 4:
            self.BackgroundColorCtrl = v
        else:
            self.ForegroundScenery = v
        self.PlayerEntranceCtrl = (b0 & 0x38) >> 3
        self.GameTimerSetting = (b0 & 0xC0) >> 6
        self.TerrainControl = b1 & 0x0F
        self.BackgroundScenery = (b1 & 0x30) >> 4
        # GetAreaDataAddrs (SMBDIS 4433): bits 6-7 of the second header byte are
        # AreaStyle, except that a value of 3 goes to CloudTypeOverride instead.
        style = (b1 & 0xC0) >> 6
        self.CloudTypeOverride = 3 if style == 3 else 0
        self.AreaStyle = 0 if style == 3 else style

    # Entrance_GameTimerSetup (SMBDIS 2863): GameTimerSetting indexes
    # GameTimerData ($20 dummy, $04, $03, $02) and the byte loaded becomes the
    # first digit of the clock, with the second digit 0 and the last digit 1.
    # Setting 1 is therefore a 400-second level (1-1), 2 is 300, 3 is 200;
    # setting 0 leaves the clock at whatever the previous level left.
    @property
    def time_limit(self):
        return {1: 400, 2: 300, 3: 200}.get(self.GameTimerSetting, 999)

    def __str__(self):
        return (("$50/$21 header: time %d, TerrainControl %d, BackgroundScenery %d, "
                 "ForegroundScenery %d, PlayerEntranceCtrl %d, CloudTypeOverride %d")
                % (self.time_limit, self.TerrainControl, self.BackgroundScenery,
                   self.ForegroundScenery, self.PlayerEntranceCtrl,
                   self.CloudTypeOverride))


# ---------------------------------------------------------------------------
# 2. The area parser.
# ---------------------------------------------------------------------------

ROWS = 13


class AreaParser:
    def __init__(self, records, header, area_type=1):
        self.rec = records
        self.hdr = header
        self.AreaType = area_type
        self.off = 0                 # AreaDataOffset / 2
        self.page = 0                # AreaObjectPageLoc
        self.page_sel = 0            # AreaObjectPageSel
        self.buf_off = [-1, -1, -1]  # AreaObjOffsetBuffer
        self.length = [-1, -1, -1]   # AreaObjectLength (signed)
        self.stair = 0               # StaircaseControl
        self.done = False            # EndAParse
        self.backloading = 0         # BackloadingFlag
        self.hidden1up_flag = 1      # StartWorld1 sets Hidden1UpFlag
        self.abs_col = 0
        self.cur_page = 0            # CurrentPageLoc of the renderer
        self.cur_col = 0             # CurrentColumnPos of the renderer
        self.scroll_lock = 0         # ScrollLock
        self.half_len = [-1, -1, -1] # MushroomLedgeHalfLen
        self.warp_zone = 0           # WarpZoneControl
        # Rightmost column that a real area-object record drew into.  Area data
        # runs past the last object (the loader is only asked for the columns the
        # screen needs), so this is what tells a generator where a level truly
        # ends - see tools/gen_level_js.py.
        self.max_obj_col = -1        #
        self.bowser_palette = 0      # AxeObj: VRAM_Buffer_AddrCtrl = $08
        self.events = {}

    def _rec(self, idx):
        return self.rec[idx] if 0 <= idx < len(self.rec) else (0xFD, 0x00)

    def inc_offset(self):
        self.off += 1
        self.page_sel = 0

    # -- RenderUnderPart (exact rules, lines 4248-4268) ---------------------
    def render_under_part(self, buf, mt, row, height):
        # RenderUnderPart (SMBDIS 4248), in the order the 6502 tests the metatile
        # already in the buffer: blank and $c0 are overwritten, $17/$1a and any
        # other palette-3 metatile hold the spot, and ground ($54) is only kept
        # against mushroom stems ($50).
        x, h = row, height
        while True:
            # The 6502 reads MetatileBuffer[X] before it tests X against $0d, so
            # a caller that hands it an already-offscreen row makes it read the
            # byte past the buffer (harmless RAM on the NES).  A level that does
            # so - 4-3's TreeLedge at the bottom row - would IndexError here, so
            # stop at the same point the 6502's own `cpx #$0d` would.
            if x >= ROWS:
                return
            cur = buf[x]
            if cur == 0:
                buf[x] = mt
            elif cur in (0x17, 0x1A):
                pass
            elif cur == 0xC0:
                buf[x] = mt
            elif cur >= 0xC0:
                pass
            elif cur != 0x54:
                buf[x] = mt
            elif mt != 0x50:
                buf[x] = mt
            x += 1
            if x >= ROWS:
                return
            h -= 1
            if h < 0:
                return

    def chk_lrg_obj_fixed_length(self, x, y):
        if self.length[x] < 0:
            self.length[x] = y
            return True
        return False

    def get_lrg_obj_attrib(self, x):
        b0, b1 = self._rec(self.buf_off[x])
        return (b0 & 0x0F), (b1 & 0x0F)

    def chk_lrg_obj_length(self, x):
        row, y = self.get_lrg_obj_attrib(x)
        started = self.chk_lrg_obj_fixed_length(x, y)
        return row, started

    def note(self, key, val):
        self.events.setdefault(key, []).append(val)

    # -- object renderers --------------------------------------------------
    def render_object(self, buf, x, name, idx, warp=False, oid=0):
        b0, b1 = self._rec(idx)
        col = self.abs_col

        if name == "VerticalPipe":
            # GetPipeHeight: ldy #$01 -> pipes are always 2 columns wide
            started = self.chk_lrg_obj_fixed_length(x, 1)
            row, _ = self.get_lrg_obj_attrib(x)
            height = b1 & 0x07
            y = self.length[x]
            top = VerticalPipeData[y if warp else y + 4]
            rest = VerticalPipeData[y + 2 if warp else y + 6]
            buf[row] = top
            self.render_under_part(buf, rest, row + 1, height - 1)
            self.note("pipes", ("%s" % ("enter" if warp else "deco"), col, row, height))
            return

        if name == "RowOfBricks":
            row, _ = self.chk_lrg_obj_length(x)
            self.render_under_part(buf, BrickMetatiles[self.AreaType], row, 0)
            return
        if name == "RowOfSolidBlocks":
            row, _ = self.chk_lrg_obj_length(x)
            self.render_under_part(buf, SolidBlockMetatiles[self.AreaType], row, 0)
            return
        if name == "RowOfCoins":
            row, _ = self.chk_lrg_obj_length(x)
            self.render_under_part(buf, CoinMetatileData[self.AreaType], row, 0)
            return
        if name == "ColumnOfBricks":
            row, height = self.get_lrg_obj_attrib(x)
            self.render_under_part(buf, BrickMetatiles[self.AreaType], row, height)
            return
        if name == "ColumnOfSolidBlocks":
            row, height = self.get_lrg_obj_attrib(x)
            self.render_under_part(buf, SolidBlockMetatiles[self.AreaType], row, height)
            return
        if name in ("QuestionBlockRow_High", "QuestionBlockRow_Low"):
            row = 3 if name.endswith("High") else 7
            self.chk_lrg_obj_length(x)
            buf[row] = 0xC0
            return
        if name == "Hole_Empty":
            self.chk_lrg_obj_length(x)
            self.render_under_part(buf, HoleMetatiles[self.AreaType], 8, 0x0F)
            self.note("holes", (col, self.length[x]))
            return
        if name == "StaircaseObject":
            _, started = self.chk_lrg_obj_length(x)
            if started:
                self.stair = 9
            self.stair -= 1
            k = self.stair
            self.render_under_part(buf, 0x61, StaircaseRowData[k], StaircaseHeightData[k])
            self.note("stairs", (col, StaircaseRowData[k], StaircaseHeightData[k]))
            return
        if name == "CastleObject":
            # GetLrgObjAttrib, then `sty $07`: the starting row is byte1 & $0f,
            # and the length is hard-coded to 4 (`ldy #$04`).
            row = b1 & 0x0F
            self.chk_lrg_obj_fixed_length(x, 4)
            y = y0 = self.length[x]     # 4,3,2,1,0 over the five columns
            r, limit = row, 0x0B
            while True:
                buf[r] = CastleMetatiles[y]
                r += 1
                if limit:
                    y += 5
                    limit -= 1
                if r == 0x0B:
                    break
            self.note("castle", (col, row, y0))
            if row != 0 and y0 == 2:
                self.note("starFlag", col)   # third column of the castle
            if y0 == 1:
                buf[10] = 0x52               # PlayerStop: brick at the floor
                self.note("castleStop", col)
            return
        if name == "FlagpoleObject":
            buf[0] = 0x24
            self.render_under_part(buf, 0x25, 1, 8)
            buf[10] = 0x61
            self.note("flagpole", col)
            return
        if name in SMALL_OID:
            oid = SMALL_OID[name]
            if name == "Hidden1UpBlock" and not self.hidden1up_flag:
                return
            # BrickQBlockMetatiles (SMBDIS 7361) has three rows: $c1,$c0,$5f,$60
            # for ? and hidden blocks, $55..$59 "bricks with lines" and
            # $5a..$5e "bricks without lines".  DrawQBlk (4062) always uses the
            # first row; only BrickWithItem/BrickWithCoins (4071) use the last
            # one, and only when the area type is not ground.
            adder = 5 if self.AreaType != 1 and name.startswith("BrickWith") else 0
            row = b0 & 0x0F
            buf[row] = BrickQBlockMetatiles[adder + oid]
            self.note("blocks", (col, row, SMALL_CONTENT[name]))
            return
        if name == "EmptyBlock":
            row = b0 & 0x0F
            buf[row] = 0xC4
            return
        if name == "WaterPipe":
            row = b0 & 0x0F
            buf[row] = 0x6B
            buf[row + 1] = 0x6C
            return

        # -- AlterAreaAttributes (SMBDIS 3536) ------------------------------
        # Mutates the header state in the middle of a level: 1-3 and 1-4 use it
        # to change the terrain height, the scenery set and the background
        # colour as Mario walks along.  d6 of the second byte picks the mode.
        if name == "AlterAreaAttributes":
            if b1 & 0x40:
                v = b1 & 0x07
                if v >= 4:
                    self.hdr.BackgroundColorCtrl = v
                    self.hdr.ForegroundScenery = 0
                else:
                    self.hdr.ForegroundScenery = v
            else:
                self.hdr.TerrainControl = b1 & 0x0F
                self.hdr.BackgroundScenery = (b1 >> 4) & 0x03
            self.note("alter", (col, b1))
            return

        # -- scroll lock and frenzy (SMBDIS 3566, 3581, 3607) ---------------
        if name == "ScrollLockObject":
            self.scroll_lock ^= 1
            self.note("scrolllock", col)
            return
        if name == "ScrollLockObject_Warp":
            # WarpZoneControl: 4 = the 4-3-2 warp zone text, 5 = 5-4-3,
            # 6 = the 8-7-6 one (only reached with area type ground).
            z = 4
            if getattr(self, "world_number", 1) > 1:
                z += 1
            if self.AreaType == 1:
                z += 1
            self.warp_zone = z
            self.note("warpzone", (col, z))
            return
        if name == "AreaFrenzy":
            # AreaFrenzy (SMBDIS 3607): ldx $00 / lda FrenzyIDData-8,x, so the
            # object id (8, 9 or 10) is what picks the frenzy to queue.
            self.note("frenzy", (col, oid, FrenzyIDData.get(oid, oid)))
            return
        if name == "LoopCmdE":
            return                                   # `LoopCmdE: rts`

        # -- AreaStyleObject (SMBDIS 3621): tree ledges, mushroom ledges,
        # bullet bill cannons.  Which one is chosen comes from AreaStyle, i.e.
        # bits 6-7 of the second header byte (1-3 uses $90,$11 -> style 0).
        if name == "AreaStyleObject":
            row = b0 & 0x0F
            ln = b1 & 0x0F
            if self.hdr.AreaStyle == 1:
                # MushroomLedge (3638): $19 start, $1a middle with a $4f/$50
                # stem under its centre column, $1b end.
                _, started = self.chk_lrg_obj_length(x)
                if not started and self.length[x] == 0:
                    buf[row] = 0x1b
                    self.note("ledge", ("end", col, row))
                    return
                if started:
                    buf[row] = 0x19
                    self.half_len[x] = self.length[x] >> 1
                    self.note("ledge", ("start", col, row, ln))
                    return
                buf[row] = 0x1a
                self.note("ledge", ("mid", col, row))
                if self.length[x] == self.half_len[x]:
                    buf[row + 1] = 0x4f
                    self.render_under_part(buf, 0x50, row + 2, 0x0F)
                return
            if self.hdr.AreaStyle == 2:
                self.note("cannon", (col, row, ln))  # BulletBillCannon (4095)
                return
            # TreeLedge (3628): $16 start, $17 middle with a $4c trunk under
            # it, $18 end.
            L = self.length[x]
            if L == 0:
                self.render_under_part(buf, 0x18, row, 0)
                self.note("ledge", ("end", col, row))
                return
            if L > 0:
                buf[row] = 0x17
                self.render_under_part(buf, 0x4c, row + 1, 0x0F)
                self.note("ledge", ("mid", col, row))
                return
            self.length[x] = ln
            if self.cur_page == 0 and self.cur_col == 0:
                buf[row] = 0x17
                self.render_under_part(buf, 0x4c, row + 1, 0x0F)
                self.note("ledge", ("mid", col, row))
            else:
                self.render_under_part(buf, 0x16, row, 0)
                self.note("ledge", ("start", col, row, ln))
            return

        # -- IntroPipe / ExitPipe (SMBDIS 3785, 3810, 3818) -----------------
        # A pipe that comes out of a wall: a vertical shaft of `vlen` rows two
        # columns wide, then a horizontal run four columns long two rows tall.
        # IntroPipe uses a fixed vertical length ($0a - 2 = 8) and only draws
        # the shaft on the two middle columns; when it does, everything above
        # row 7 is blanked and the end of the shaft is drawn at row 7.
        if name in ("IntroPipe", "ExitPipe"):
            self.chk_lrg_obj_fixed_length(x, 3)
            vsrc = 0x0A if name == "IntroPipe" else (b1 & 0x0F)
            vlen = vsrc - 2
            off = self.length[x]
            shaft = SidePipeShaftData[off]
            drew = shaft != 0
            if drew:
                self.render_under_part(buf, shaft, 0, vlen)
            buf[vlen + 1] = SidePipeTopPart[off]
            buf[vlen + 2] = SidePipeBottomPart[off]
            if name == "IntroPipe" and drew:
                for r in range(7):
                    buf[r] = 0x00
                buf[7] = IntroPipeEnd
            self.note("sidepipe", (name, col, vlen, off))
            return

        # -- ropes (SMBDIS 3993, 3998, 3684) --------------------------------
        if name == "EndlessRope":
            self.render_under_part(buf, 0x40, 0, 0x0F)
            self.note("rope", ("endless", col))
            return
        if name == "BalancePlatRope":
            self.render_under_part(buf, 0x44, 1, 0x0F)
            self.render_under_part(buf, 0x40, 1, b1 & 0x0F)
            self.note("rope", ("balance", col, b1 & 0x0F))
            return
        if name == "PulleyRopeObject":
            _, started = self.chk_lrg_obj_length(x)
            k = 0 if started else (1 if self.length[x] else 2)
            buf[0] = PulleyRopeMetatiles[k]
            self.note("rope", ("pulley", col, k))
            return

        # -- water and bridge objects (SMBDIS 3908, 3958) ------------------
        if name == "Hole_Water":
            self.chk_lrg_obj_length(x)
            buf[10] = 0x86
            self.render_under_part(buf, 0x87, 11, 1)
            self.note("holes", (col, self.length[x], "water"))
            return
        if name == "FlagBalls_Residual":
            self.render_under_part(buf, 0x6d, 2, b1 & 0x0F)
            return

        # -- AxeObj / ChainObj / CastleBridgeObj (SMBDIS 4025-4045) ---------
        # All three end in `ColObj`, which writes one metatile in one row:
        # C_ObjectRow = $06,$07,$08 and C_ObjectMetatile = $c5,$0c,$89 for the
        # axe, the chain and the bridge the bridge sits on.
        if name in ("AxeObj", "ChainObj", "CastleBridgeObj"):
            if name == "CastleBridgeObj":
                self.chk_lrg_obj_fixed_length(x, 0x0C)
            oid = {"AxeObj": 2, "ChainObj": 3, "CastleBridgeObj": 4}[name]
            row = C_ObjectRow[oid - 2]
            buf[row] = C_ObjectMetatile[oid - 2]
            if name == "AxeObj":
                self.bowser_palette = 1       # VRAM_Buffer_AddrCtrl = $08
            self.note("castle_end", (name, col))
            return
        if name in ("Bridge_High", "Bridge_Middle"):
            self.note("residual", (name, col))   # 3935/3939: dead code paths
            return
        if name == "Bridge_Low":
            self.chk_lrg_obj_length(x)
            buf[9] = 0x0b
            self.render_under_part(buf, 0x63, 10, 0)
            self.note("bridge", (col, self.length[x]))
            return
        self.note("unhandled", (name, col, b0, b1))

    # -- DecodeAreaData ----------------------------------------------------
    def decode(self, buf, x, cur_page, cur_col):
        idx = self.buf_off[x] if self.length[x] >= 0 else self.off
        b0, b1 = self._rec(idx)
        if b0 == 0xFD:          # EndAParse: plain rts, only this slot stops
            return
        row = b0 & 0x0F
        warp = False
        adder = 16 if row == 15 else (8 if row == 12 else 0)
        if row == 14:
            adder, oid = 0, 0x2E
        elif row == 13:
            adder = 34
            if not (b1 & 0x40):                    # handled by ProcessAreaData
                return
            oid = b1 & 0x3F
        elif row >= 12:                            # SpecObj
            oid = (b1 & 0x70) >> 4
        else:
            v = b1 & 0x70
            if v:                                  # LrgObj
                warp = bool(v == 0x70 and b1 & 0x08)
                oid = 0 if warp else (v >> 4)
            else:
                adder, oid = 22, b1 & 0x0F         # small object
        name = JUMP_TABLE[adder + oid]

        # NormObj: a record already in the buffer renders straight away.
        if self.length[x] < 0:
            if self.page != cur_page:
                if row != 14 or not self.backloading:
                    return                         # LeavePar
            elif self.backloading:
                self.backloading = 0               # InitRear
                return
            elif ((b0 >> 4) & 0x0F) != cur_col:
                return                             # BackColC -> LeavePar
            self.buf_off[x] = self.off             # StrAObj
            self.inc_offset()
        if self.abs_col > self.max_obj_col:
            self.max_obj_col = self.abs_col
        self.render_object(buf, x, name, idx, warp=warp, oid=oid)

    # -- ProcessAreaData ---------------------------------------------------
    def process_area_data(self, cur_page, cur_col, buf):
        # The terminator only stops the slot that looked at it, so slots that
        # still hold a running object keep rendering to the end of the level
        # (that is how the five columns of the castle are drawn).
        self.abs_col = cur_page * 16 + cur_col
        self.cur_page, self.cur_col = cur_page, cur_col
        behind = False
        x = 2
        while x >= 0:
            b0, b1 = self._rec(self.off)
            behind = False
            if b0 == 0xFD:
                # EndAParse: the terminator only stops the slot that looked at
                # it (DecodeAreaData does a plain rts), and ProcessAreaData
                # still reaches ChkLength afterwards, so a running object such
                # as the castle keeps decrementing and keeps rendering.
                self.decode(buf, x, cur_page, cur_col)
            elif self.length[x] < 0:               # nothing running in this slot
                if (b1 & 0x80) and self.page_sel == 0:
                    self.page_sel = 1              # page select bit of byte1
                    self.page += 1
                row = b0 & 0x0F
                if row == 13 and not (b1 & 0x40) and self.page_sel == 0:
                    self.page = b1 & 0x1F          # absolute page control
                    self.page_sel = 1
                    self.inc_offset()              # NextAObj
                    x -= 1
                    continue
                if self.page < cur_page:           # CheckRear -> SetBehind
                    behind = True
                    self.inc_offset()
                else:
                    self.decode(buf, x, cur_page, cur_col)
            else:                                  # slot still running
                self.decode(buf, x, cur_page, cur_col)
            if self.length[x] >= 0:                # ChkLength
                self.length[x] -= 1
            x -= 1
        if behind or self.backloading:
            self.process_area_data(cur_page, cur_col, buf)

    # -- RenderSceneryTerrain ----------------------------------------------
    def scenery(self, buf, cur_page, cur_col):
        # RenderSceneryTerrain (SMBDIS 3159): the background scenery is skipped
        # with `beq RendFore` - both when BackgroundScenery is 0 (dis 3166) and
        # when this column has no scenery byte (dis 3181) - and the loop leaves
        # for RendFore as soon as it reaches buffer row $0b (dis 3199).  Only
        # then does RendFore (dis 3206) run, which is what puts 1-4's lava in the
        # columns where BackgroundScenery is 0.
        bg = self.hdr.BackgroundScenery
        if bg:
            p = cur_page % 3
            idx = (p << 4) + BSceneDataOffsets[bg - 1] + cur_col
            byte = BackSceneryData[idx]
            if byte:
                row = byte >> 4
                x = ((byte & 0x0F) - 1) * 3
                # SceLoop1 stores tbl[x], then inx/iny, so the three metatiles
                # of one group are written into three consecutive buffer rows
                # (a cloud group is $80,$83,$00 = top half, bottom half, none),
                # and the loop leaves before the store that would land on row $0b.
                for i in range(3):
                    buf[row] = BackSceneryMetatiles[x + i]
                    row += 1
                    if row == 11:
                        break

        # RendFore (SMBDIS 3206): the foreground set is a run of 13 metatiles
        # written straight down the buffer from row 0 to row 12; a zero byte in
        # the table leaves that row alone.  Terrain is drawn after this, so it
        # covers the foreground wherever its own rows are set - that is how 1-4
        # shows lava in the gaps of the castle floor.
        fore = self.hdr.ForegroundScenery
        if fore:
            off = FSceneDataOffsets[fore - 1]
            for r in range(ROWS):
                mt = ForeSceneryData[off + r]
                if mt:
                    buf[r] = mt

    def terrain(self, buf):
        # TerMTile/TerrLoop (SMBDIS 3224-3270).  Water areas use $62 (water
        # surface) because TerrainMetatiles is indexed by AreaType, and $69 is
        # the water area entry - the clone has none of those in world 1.
        mt = 0x62 if (self.AreaType == 0) else TerrainMetatiles[self.AreaType]
        y = self.hdr.TerrainControl * 2
        x = 0
        while True:
            bits = TerrainRenderBits[y]
            y += 1
            for bit in Bitmasks:
                if bit & bits:
                    buf[x] = mt
                x += 1
                if x == ROWS:
                    return
                # EndUChk (SMBDIS 3252-3259): in an underground area, once the
                # buffer offset reaches row $0b the terrain metatile is replaced
                # by $54, the cracked-rock ground metatile.  That is why 1-2's
                # floor looks exactly like an overworld floor while its ceiling
                # stays the $52 block (verified against map_1_2.png, whose floor
                # tiles are pixel-identical to map_1_1.png's ground tiles).
                if self.AreaType == 2 and x == 11:
                    mt = 0x54

    def block_buffer(self, buf):
        out = []
        for r in range(ROWS):
            mt = buf[r]
            cls = (mt & 0xC0) >> 6
            out.append(mt if mt >= BlockBuffLowBounds[cls] else 0)
        return out

    def run(self, columns):
        grid = [[] for _ in range(ROWS)]
        solid = [[] for _ in range(ROWS)]
        for col in range(columns):
            cur_page, cur_col = col >> 4, col & 15
            buf = [0] * ROWS
            self.scenery(buf, cur_page, cur_col)
            self.terrain(buf)
            self.process_area_data(cur_page, cur_col, buf)
            bs = self.block_buffer(buf)
            for r in range(ROWS):
                grid[r].append(buf[r])
                solid[r].append(bs[r])
        return grid, solid


# ---------------------------------------------------------------------------
# 3. Enemy object data: ProcessEnemyData / PositionEnemyObj / HandleGroupEnemies.
# ---------------------------------------------------------------------------

# Enemy object constants (SMBDIS 596-627) resolved through the
# InitEnemyRoutines jump table (SMBDIS 8064-8125).
GreenKoopa, BuzzyBeetle, Goomba = 0x00, 0x02, 0x06
ENEMY_NAMES = {
    0x00: "koopa", 0x02: "buzzy", 0x03: "koopa(red)", 0x05: "hammerbro",
    0x06: "goomba", 0x07: "bloober", 0x08: "bbill", 0x0a: "cheep(grey)",
    0x0b: "cheep(red)", 0x0c: "podoboo", 0x0d: "piranha", 0x0e: "ptroopa(jump)",
    0x0f: "ptroopa(red)", 0x10: "ptroopa(fly)", 0x11: "lakitu", 0x12: "spiny",
    0x14: "cheep(fly)", 0x15: "bowserflame", 0x16: "fireworks",
    0x1b: "firebar(short)", 0x1c: "firebar(short)", 0x1d: "firebar(short)",
    0x1e: "firebar(short)", 0x1f: "firebar(long)",
    0x24: "plat(balance)", 0x25: "plat(vert)", 0x26: "plat(liftup)",
    0x27: "plat(liftdown)", 0x28: "plat(hori)", 0x29: "plat(drop)",
    0x2a: "plat(hori)", 0x2b: "plat(pliftup)", 0x2c: "plat(pliftdown)",
    0x2d: "bowser", 0x2e: "powerup", 0x2f: "vine", 0x30: "flagpoleflag",
    0x31: "starflag", 0x32: "jumpspring", 0x33: "bbill(cannon)",
    0x35: "retainer",
}


class EnemyParser:
    """Walk the enemy object data the way ProcessEnemyData does (SMBDIS 7886).

    A record is two bytes, except the $0e area-warp records, which are three.
    byte0's high nybble is the column within a page and its low nybble the row;
    byte1's d7 pages the record forward once, and its low six bits either hold
    an enemy identifier ($36 or below, $3f and above) or select a group of
    enemies ($37..$3e, HandleGroupEnemies).  A record only becomes an actual
    enemy once the right edge of the screen reaches it, which is why enemies
    appear to walk in from the right.
    """

    def __init__(self, data, primary_hard_mode=0, secondary_hard_mode=0):
        self.data = data
        self.hard = primary_hard_mode
        self.sechard = secondary_hard_mode or primary_hard_mode

    def run(self):
        out = []
        i, page, page_sel = 0, 0, 0
        while i < len(self.data):
            b0 = self.data[i]
            if b0 == 0xFF:                                  # end of enemy data
                break
            row, col = b0 & 0x0F, b0 >> 4
            b1 = self.data[i + 1] if i + 1 < len(self.data) else 0
            if (b1 & 0x80) and page_sel == 0:               # page control bit
                page_sel, page = 1, page + 1
            if row == 0x0F and page_sel == 0:               # absolute page control
                page, page_sel = (b1 & 0x3F), 1
                i += 2
                continue
            if row == 0x0E:                                 # ParseRow0e, 3 bytes
                b2 = self.data[i + 2] if i + 2 < len(self.data) else 0
                out.append(dict(kind="warp", page=page, col=col, row=row,
                                area=b1, world=b2 >> 5, entrance=b2 & 0x1F))
                page_sel = 0
                i += 3
                continue
            page_sel = 0
            i += 2
            v = b1 & 0x3F
            if b1 & 0x40 and self.sechard == 0:
                # d6 of the second byte marks an object that is only placed when
                # the secondary hard mode flag is on (DoneInitArea only turns it
                # on for worlds 5+, so 1-1 skips every one of these).
                out.append(dict(kind="skip", type="-", page=page, col=col,
                                row=row, y=0, count=0))
                continue
            if v < 0x37 or v >= 0x3F:
                typ = ENEMY_NAMES.get(v, "id%02x" % v)
                if v == Goomba and self.hard:
                    typ = "buzzy"                           # BuzzyBeetleMutate
                out.append(dict(kind="one", type=typ, page=page, col=col,
                                row=row, y=row * 16, count=1))
                continue
            a = v - 0x37                                    # HandleGroupEnemies
            typ = "koopa" if a >= 4 else ("buzzy" if self.hard else "goomba")
            out.append(dict(kind="group", type=typ, page=page, col=col, row=row,
                            y=0x70 if (a & 2) else 0xB0,
                            count=3 if (a & 1) else 2))
        return out


# Legend used by `dump`.  These are the very characters js/level.js writes in
# its terrain strings and tools/compare_level.py expects, so a dump can be read
# straight as level data:
#   . empty      # ground ($54)      G water terrain ($69)  K castle block ($62)
#   S solid 3-d ($61)  D cloud terrain ($88)
#   B brick with a seam ($51,$55-$59)   k brick without a seam ($52,$5a-$5e)
#   Q ? block ($c0,$c1,$5f)  H hidden 1-up ($60)  u used block ($c4)
#   $ coin  * star  U 1-up  & vine  (item metatiles, drawn as the host tile)
#   o flagpole ball  | flagpole shaft   p/P pipe top   l/r pipe shaft
#   7 8 9 sideways pipe top (end, shaft, joint)   4 5 6 sideways pipe bottom
#   a..f castle wall  X castle door   / lava top  ~ lava  M bowser bridge
#   m bridge  n guardrail  N fence  y chain  A axe
#   [ = ] tree ledge  : trunk  { = } mushroom ledge  i stem  Y y tree  t treetop
#   ! vertical rope  - horizontal rope  ( ) pulley  " blank balance rope
#   c cannon  j jumpspring  v seaplant  C cloud  H hill  1 bush
TILE_CHAR = {
    0x00: ".",
    0x54: "#", 0x69: "G", 0x62: "K", 0x61: "S", 0x88: "D",
    0x51: "B", 0x55: "B", 0x56: "B", 0x57: "B", 0x58: "B", 0x59: "B",
    0x52: "k", 0x5a: "k", 0x5b: "k", 0x5c: "k", 0x5d: "k", 0x5e: "k",
    0x5F: "Q", 0xC0: "Q", 0xC1: "Q", 0xC4: "u", 0x60: "H",
    0xC2: "$", 0xC3: "$", 0x57: "*", 0x5C: "*", 0x58: "$", 0x5D: "$",
    0x59: "U", 0x5E: "U", 0x56: "&", 0x5B: "&",
    0x24: "o", 0x25: "|", 0x6d: "o",
    0x10: "p", 0x11: "P", 0x12: "p", 0x13: "P", 0x14: "l", 0x15: "r",
    0x1C: "7", 0x1D: "8", 0x1E: "9", 0x1F: "4", 0x20: "5", 0x21: "6",
    0x45: "a", 0x46: "b", 0x47: "c", 0x48: "d", 0x49: "e", 0x4A: "f", 0x4B: "X",
    0x86: "/", 0x87: "~", 0x89: "M", 0x63: "m", 0x0b: "n", 0x0c: "y", 0xC5: "A",
    0x16: "[", 0x17: "=", 0x18: "]", 0x4C: ":", 0x19: "{", 0x1A: "=", 0x1B: "}",
    0x4F: "i", 0x50: "i", 0x4E: "t", 0x0D: "Y", 0x0E: "y", 0x0F: "Y", 0x4D: "N",
    0x40: "!", 0x41: "-", 0x42: "(", 0x43: ")", 0x44: "\"",
    0x22: "v", 0x64: "c", 0x65: "c", 0x66: "c", 0x67: "j", 0x68: "j",
    0x6b: "p", 0x6c: "p",
    0x02: "1", 0x03: "1", 0x04: "1",
    0x05: "H", 0x06: "H", 0x07: "H", 0x08: "H", 0x09: "H", 0x0A: "H",
    0x80: "C", 0x81: "C", 0x82: "C", 0x83: "C", 0x84: "C", 0x85: "C",
}

# Backwards: character -> one representative metatile, used when the clone's
# level data is read back by tools/compare_level.py.
CHAR_OF = TILE_CHAR


def show(grid, cols):
    tens = "".join(str((c // 10) % 10) if c % 10 == 0 else " " for c in range(cols))
    ones = "".join(str(c % 10) for c in range(cols))
    print("   |%s" % tens)
    print("   |%s" % ones)
    for r, row in enumerate(grid):
        print("%2d |%s" % (r, "".join(CHAR_OF.get(m, "?") for m in row[:cols])))


def load(level):
    """Records, header and a ready parser for one level id."""
    info = LEVELS[level]
    recs, hb0, hb1 = area_records(info["area"])
    hdr = Header(hb0, hb1)
    parser = AreaParser(recs, hdr, area_type=info["type"])
    parser.world_number = info["world"]
    return recs, hdr, parser, enemy_records(info["enemy"])


def main():
    rest = [a for a in sys.argv[1:]]
    level = "1-1"
    for a in rest:
        if a in LEVELS:
            level = a
    rest = [a for a in rest if a != level]
    mode = rest[0] if rest else "dump"
    cols = int(rest[1]) if len(rest) > 1 else 216
    info = LEVELS[level]
    area_label, enemy_label = info["area"], info["enemy"]
    recs, hdr, parser, enemy_data = load(level)
    b0, b1 = recs[0] if recs else (0, 0)

    if mode == "levels":
        print("World 1 areas (WorldAddrOffsets + AreaAddrOffsets, SMBDIS 4482;")
        print("AreaType = bits 5-6 of the area byte: 0 water, 1 ground, 2 underground, 3 castle)")
        for k in ("1-1", "1-2intro", "1-2", "1-3", "1-4"):
            i = LEVELS[k]
            r, h0, h1 = area_records(i["area"])
            print("  %-8s byte $%02x -> %-20s type %d  %2d records  %s"
                  % (k, i["area_byte"], i["area"], i["type"], len(r), Header(h0, h1)))
        return

    if mode == "enemies":
        print("enemy object records of %s (%d bytes, no header)" %
              (enemy_label, len(enemy_data)))
        n = 0
        for e in EnemyParser(enemy_data).run():
            x = e["page"] * 256 + e["col"] * 16
            if e["kind"] == "warp":
                print("warp  row $0e at x=%4d -> area $%02x, world %d, page %d"
                      " (third byte names world %d, so it is not used in 1-1)"
                      % (x, e["area"], e["world"], e["entrance"], e["world"]))
            elif e["kind"] == "skip":
                print("skip  row $%02x x=%4d  (d6 of byte 1 = secondary hard mode"
                      " only, and DoneInitArea leaves that flag off in world 1)"
                      % (e["row"], x))
            elif e["kind"] == "one":
                n += 1
                print("%-3s %-6s x=%4d col %3d row $%02x y=$%02x"
                      % (str(n) + ".", e["type"], x, x // 16, e["row"], e["y"]))
            else:
                # HandleGroupEnemies ignores the column of the record itself: it
                # puts every enemy of the group at the right edge of the screen,
                # 24 pixels apart.  A record is only consumed once the right edge
                # reaches x - 48, so in practice a group lands at x - 48.
                x -= 48
                n += e["count"]
                print("%-3s %-6s x=%4d..%4d col %3d row $%02x y=$%02x  group of %d"
                      % (str(n) + ".", e["type"], x,
                         x + 24 * (e["count"] - 1), x // 16, e["row"],
                         e["y"], e["count"]))
        print("enemies actually placed: %d" % n)
        return

    if mode == "records":
        page = 0
        for b0, b1 in recs:
            if b1 & 0x80:
                page += 1
            print("$%02x,$%02x  page %2d col %2d row %2d  id=%d"
                  % (b0, b1, page, b0 >> 4, b0 & 0x0F, (b1 >> 4) & 7))
        print("header $%02x,$%02x  ->  %s" % (b0, b1, hdr))
        return

    grid, solid = parser.run(cols)
    print(hdr)
    print("records: %d" % len(recs))
    show(grid, cols)
    print("   solid: %s" % "".join("#" if c else "." for c in solid[11][:cols]))
    for key in sorted(parser.events):
        val = parser.events[key]
        if key == "blocks":
            for c, r, what in val:
                print("block %3d,%2d -> %s" % (c, r, what))
        else:
            print("%-9s: %s" % (key, val))


if __name__ == "__main__":
    main()
