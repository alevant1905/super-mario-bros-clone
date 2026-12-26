#!/usr/bin/env python3
"""Generate js/areas.js - the layouts of World 1-2intro, 1-2, its coin room,
1-3 and 1-4 - from the original game's own level loader (tools/decode_level.py).

Nothing here is transcribed by hand: every tile, block, pipe, hole, stair,
scroll lock, flagpole, castle, bridge, axe and enemy comes out of the same
transliterated 6502 routines that tools/compare_level.py already checks
World 1-1 against.

    python3 tools/gen_level_js.py            # write js/areas.js
    python3 tools/gen_level_js.py --stdout   # print it instead

Width of an area = (last area-object page + 1) * 16, which is exactly the
width the reference maps show: 1-2 = 192 columns, 1-3 = 224, 1-4 = 208.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import decode_level as D

ROOT = D.ROOT
OUT = os.path.join(ROOT, "js", "areas.js")

# The play order of the whole game: every world's levels in the order the ROM
# loads them (the World n Areas tables, SMBDIS 4467-4474).  Worlds 1, 2, 4 and 7
# carry a fifth area slot - the auto-walk pipe intro (GroundArea10, byte $29) -
# so they have an "X-2intro" entry between X-1 and X-2; worlds 3, 5, 6 and 8 do
# not, so their X-1 hands straight over to X-2.
PROGRESSION = ["1-1", "1-2intro", "1-2", "1-3", "1-4",
               "2-1", "2-2intro", "2-2", "2-3", "2-4",
               "3-1", "3-2", "3-3", "3-4",
               "4-1", "4-2intro", "4-2", "4-3", "4-4",
               "5-1", "5-2", "5-3", "5-4",
               "6-1", "6-2", "6-3", "6-4",
               "7-1", "7-2intro", "7-2", "7-3", "7-4",
               "8-1", "8-2", "8-3", "8-4"]

# Every area js/areas.js carries: the whole progression plus 1-2's coin room.
GEN_AREAS = PROGRESSION + ["1-2bonus"]

# SMB.AREA_ORDER; js/game.js drives the actual progression from its LEVEL_FIRST,
# which mirrors this list.
ORDER = PROGRESSION

# Metatiles the original draws as pure background decoration.  js keeps them in
# their own `scenery` list instead of in the terrain strings (see 1-1).
SCENERY_MT = {0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A,
              0x80, 0x81, 0x82, 0x83, 0x84, 0x85}

SCENERY_NAME = {
    0x02: "BUSH1", 0x03: "BUSH2", 0x04: "BUSH3",
    0x05: "HILL1", 0x06: "HILL2", 0x07: "HILLTOP", 0x08: "HILL3",
    0x09: "HILL5", 0x0A: "HILL4",
    0x80: "CLOUD1", 0x81: "CLOUD2", 0x82: "CLOUD3",
    0x83: "CLOUD4", 0x84: "CLOUD5", 0x85: "CLOUD6",
}

# Object identifiers from ENEMY_NAMES (SMBDIS 596-627) -> the names js/entities.js
# and js/sprites.js implement.
ENEMY_TYPE = {
    "goomba": "goomba", "koopa": "koopa", "koopa(red)": "koopaRed",
    "ptroopa(red)": "paratroopaRed", "piranha": "piranha",
    "firebar(short)": "firebar", "firebar(long)": "firebarLong",
    "plat(balance)": "platformBalance", "plat(vert)": "platformVert",
    "plat(liftup)": "platformUp", "plat(liftdown)": "platformDown",
    "plat(hori)": "platformSide", "plat(drop)": "platformDrop",
    "plat(pliftup)": "platformUp", "plat(pliftdown)": "platformDown",
    "bowser": "bowser", "bowserflame": "bowserFlame", "retainer": "retainer",
    "id34": "warpTrigger",
    # Worlds 2, 3 and 4 bring enemies World 1 never shows.  GreenParatroopaJump
    # ($0e) is the Paratroopa that hops instead of flying, HammerBro ($05) throws
    # hammers and Lakitu ($11) rides a cloud dropping Spinies ($12).
    "ptroopa(jump)": "ptroopaJump", "ptroopa(fly)": "ptroopaFly",
    "ptroopa(red)": "paratroopaRed",
    "hammerbro": "hammerBro", "lakitu": "lakitu", "spiny": "spiny",
    # Worlds 5-8 (and the water/castle levels) add the enemies the ROM's enemy
    # id table names but World 1 never shows: the Buzzy Beetle ($02, a
    # fireproof goomba lookalike that InitNormalEnemy gives the walk speed to),
    # the invincible Podoboo lava-jumper ($0c), the water levels' Bloober ($07)
    # and Cheep-Cheep ($0a/$0b), and the $17 "frenzy" record - BulletBillCheep-
    # Cheep (SMBDIS 8685) spawns Bullet Bills in a ground level and Cheep-Cheeps
    # in a water one, so 5-3's two id17 records become Bullet Bills.
    "buzzy": "buzzy",
    "podoboo": "podoboo",
    "bloober": "bloober",
    "cheep(grey)": "cheep", "cheep(red)": "cheep",
    "id17": "bulletBill",
}

# PlayerStarting_X_Pos / PlayerStarting_Y_Pos (SMBDIS 2815-2824).  X is indexed by
# AltEntranceControl (0 = ordinary level start), Y by PlayerEntranceCtrl from the
# area header.
START_X = 0x28
START_Y = [0x00, 0x20, 0xb0, 0x50, 0x00, 0x00, 0xb0, 0xb0]

# kind / name / next for every level, derived from the area type and the
# progression order so the three can never disagree with PROGRESSION.  The area
# type (GetAreaType, SMBDIS 4361) is 0 water, 1 ground, 2 underground, 3 castle;
# js keeps one tile palette and one background colour per kind, so the water
# levels get a "water" kind of their own.
_KIND_OF_TYPE = {0: "water", 1: "ground", 2: "underground", 3: "castle"}
KIND = {}
NAME = {}
NEXT = {}
for _i, _id in enumerate(PROGRESSION):
    _info = D.LEVELS[_id]
    KIND[_id] = _KIND_OF_TYPE[_info["type"]]
    # A pipe-intro area and the coin room are carded under the name of the level
    # they lead into ("2-2intro" displays "2-2", "1-2bonus" displays "1-2").
    NAME[_id] = _id[:-5] if _id.endswith(("intro", "bonus")) else _id
    NEXT[_id] = PROGRESSION[_i + 1] if _i + 1 < len(PROGRESSION) else None
# 1-2's coin room is not in the progression (a pipe reaches it), but it is an
# area js/areas.js carries, so it needs a kind and a name too.
KIND["1-2bonus"] = "underground"
NAME["1-2bonus"] = "1-2"
NEXT["1-2bonus"] = "1-2"

# Metatiles $55-$59 and $5c-$5e are a brick with something inside it.  The clone
# draws them as an ordinary brick - which is what the player sees - and keeps
# what is inside in `content`.
BRICK_HOSTS = {0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x5b, 0x5c, 0x5d, 0x5e}

# Area byte -> the id of the area this file carries, for the $0e warp records.
# An area byte is %xxi yyyy: d6,d5 select the area type and the five low bits
# the index into that type's table (GetAreaDataAddrs, SMBDIS 4378).  The two MSB
# are ignored, which is why the $0e records reuse other bytes for the same area:
# $a5 and $25 are both L_GroundArea6 (1-1's terrain), $40 and $c0 are both
# L_UndergroundArea1 (1-2's), and so on.
def area_slot(byte):
    return ((byte >> 5) & 3, byte & 0x1F)


AREA_BY_BYTE = {area_slot(D.LEVELS[a]["area_byte"]): a for a in GEN_AREAS}


# The probe has to render far enough pages for the parser to consume the whole
# record list: the parser only walks records the renderer has caught up with, so
# a probe that stops early truncates the level.  8-1's records reach page 23
# (389 columns) and 8-4's page 19 (320); every other area finishes by page 15.
# 1024 columns = 64 pages clears every area with room to spare.
PROBE_COLS = 1024


def area_width(level):
    """Where an area really ends, measured from the loader itself.

    AreaTaskHelper only ever asks for the columns it needs to draw, and
    TerrainAndObjects keeps generating terrain for every column beyond the last
    area object, so neither the record count nor the metatiles say where a level
    stops (1-3's data, read 62 columns too far, turns into a solid castle wall
    all the way to the end of the block).  Two independent facts do:

    * AreaObjectPageLoc - the page the parser has walked to once the whole
      record list has been consumed - says how many 16-column pages of object
      data the area carries, which is why `($page + 1) * 16` gives 1-2intro (32
      columns), 1-2 (208) and 1-3 (166).
    * the last column a real object drew into, plus the room Mario needs to get
      past it: 1-1's castle ends at column 206 and the level is 211 columns.

    The larger of the two is the width of the area.
    """
    recs, hdr, parser, _ = D.load(level)
    parser.run(PROBE_COLS)
    return max((parser.page + 1) * 16, parser.max_obj_col + 5)


def build(level):
    info = D.LEVELS[level]
    # Secondary hard mode adds the d6-marked enemies for 5-3, 5-4 and worlds
    # 6-8 (DoneInitArea, SMBDIS 2694); the shared area tables therefore hold a
    # different enemy set per world, and only the parser knows which.
    sechard = D.needs_sechard(info["world"], info["level"])
    cols = area_width(level)
    recs, hdr, parser, enemy_data = D.load(level)
    grid, solid = parser.run(cols)
    ev = parser.events

    terrain, coins = [], []
    blocks = {(c, r): what for (c, r, what) in ev.get("blocks", [])}
    for r in range(D.ROWS):
        row = []
        for c in range(cols):
            mt = grid[r][c]
            if mt in SCENERY_MT:
                row.append(".")
                continue
            ch = D.TILE_CHAR.get(mt, "?")
            if ch == "?":
                sys.stderr.write("no char for metatile $%02x at %d,%d\n" % (mt, c, r))
            if (c, r) in blocks and mt in BRICK_HOSTS:
                ch = "B"
            if ch == "$":
                coins.append([c, r])
            row.append(ch)
        terrain.append("".join(row))

    content = {"%d,%d" % key: what for key, what in blocks.items()}

    # BackgroundScenery / ForegroundScenery, per absolute column, using the
    # header state the parser had when it reached that column (1-3 and 1-4
    # change both while the level is being walked through).
    # Second pass over the same area, stopping after the scenery step of
    # AreaTaskHelper (SMBDIS 3190) so the decoration is seen before terrain and
    # area objects overwrite it.  Doing it column by column keeps the parser's
    # state in step, which matters because AlterAreaAttributes can change
    # BackgroundScenery halfway through 1-3 and 1-4.
    scenery = []
    _, _, parser3, _ = D.load(level)
    for col in range(cols):
        buf = [0] * D.ROWS
        parser3.scenery(buf, col >> 4, col & 15)
        for r in range(D.ROWS):
            mt = buf[r]
            if mt in SCENERY_MT:
                scenery.append([col, r, SCENERY_NAME.get(mt, "$%02x" % mt)])
        parser3.terrain(buf)
        parser3.process_area_data(col >> 4, col & 15, buf)

    enemies = []
    for e in D.EnemyParser(enemy_data, 0, sechard).run():
        x = e["page"] * 256 + e["col"] * 16
        if e["kind"] == "group":
            x -= 48
        elif e["kind"] in ("warp", "skip"):
            continue
        typ = ENEMY_TYPE.get(e["type"], e["type"])
        n = e["count"] if e["kind"] == "group" else 1
        for i in range(n):
            enemies.append({"type": typ, "x": x + 24 * i, "y": e["y"] + 16})

    pipes = [{"col": c, "row": r, "height": h, "kind": k}
             for (k, c, r, h) in ev.get("pipes", [])]
    holes = [{"col": t[0], "depth": t[1], "water": len(t) > 2}
             for t in ev.get("holes", [])]
    sidepipes = [{"name": n, "col": c, "vlen": v, "offset": o}
                 for (n, c, v, o) in ev.get("sidepipe", [])]
    stairs = [{"col": c, "row": r, "step": s} for (c, r, s) in ev.get("stairs", [])]
    # The $0e records in the enemy data are the pipe warps (ParseRow0e,
    # SMBDIS 8021): each one rewrites AreaPointer/EntrancePage, and the next pipe
    # Mario enters then leads there.  Resolve the area byte to one of the areas
    # this file carries; the 1-2 coin room's pipes name areas of Worlds 2-4, and
    # those have no data here, so they stay null.
    warps = []
    for e in D.EnemyParser(enemy_data, 0, sechard).run():
        if e["kind"] == "warp":
            warps.append({"x": e["page"] * 256 + e["col"] * 16,
                          "col": e["page"] * 16 + e["col"],
                          "areaByte": e["area"], "entrancePage": e["entrance"],
                          # ParseRow0e only honours a record whose third byte
                          # names the world Mario is actually in (SMBDIS 8021).
                          "world": e["world"],
                          "area": AREA_BY_BYTE.get(area_slot(e["area"]))})

    # CastleObject writes a run of castle metatiles.  An area can carry two of
    # them: 1-3 starts at a castle (cols 0-4) and ends at another one (cols
    # 157-161), so the run that ends the level is the one nearest the flagpole,
    # not simply the first one the parser walked into.
    runs = []
    for c, r, y0 in sorted(ev.get("castle", [])):
        if runs and runs[-1][-1][0] + 1 >= c:
            runs[-1].append((c, r, y0))
        else:
            runs.append([(c, r, y0)])
    flagpoleCol = ev["flagpole"][0] if ev.get("flagpole") else -1
    start_castle = None
    end_runs = []
    for run in runs:
        if run[0][0] <= 1:
            start_castle = {"col": run[0][0], "row": run[0][1]}
        else:
            end_runs.append(run)
    end_runs.sort(key=lambda run: abs(run[0][0] - (flagpoleCol if flagpoleCol >= 0 else cols)))
    castleCol = castleDoorCol = castleStopCol = starFlagCol = -1
    if end_runs:
        castleCol = end_runs[0][0][0]
        castleDoorCol = castleCol + 2
        starFlagCol = castleDoorCol
        stops = [c for c in ev.get("castleStop", []) if c >= castleCol]
        if stops:
            castleStopCol = stops[0]
    elif ev.get("starFlag"):
        starFlagCol = ev["starFlag"][0]

    bridge = chain = axe = -1
    for name, c in ev.get("castle_end", []):
        if name == "CastleBridgeObj" and bridge < 0:
            bridge = c
        if name == "ChainObj":
            chain = c
        if name == "AxeObj":
            axe = c
    bridge_end = -1
    if bridge >= 0:
        cols_seen = [c for n, c in ev.get("castle_end", []) if n == "CastleBridgeObj"]
        bridge_end = max(cols_seen)

    warp_labels = None
    for c, z in ev.get("warpzone", []):
        warp_labels = D.WarpZoneNumbers[(z & 3) * 4:(z & 3) * 4 + 3]

    half = D.halfway_page(info["world"], info["level"])

    return {
        "id": level, "name": NAME[level], "kind": KIND[level], "next": NEXT[level],
        "timeLimit": hdr.time_limit, "cols": cols, "rows": D.ROWS,
        "startX": START_X, "startY": START_Y[hdr.PlayerEntranceCtrl],
        "entranceCtrl": hdr.PlayerEntranceCtrl,
        # Every world's pipe intro is the same auto-walking GroundArea10 area,
        # so every "*intro" level auto-walks, not just World 1's.
        "autoWalk": level.endswith("intro"),
        "terrain": terrain, "content": content,
        "sceneryPeriod": 0, "scenery": scenery, "enemies": enemies,
        "coins": coins, "pipes": pipes, "holes": holes, "sidePipes": sidepipes,
        "stairs": stairs, "warps": warps, "halfwayPage": half,
        "levelNumber": info["level"],
        "scrollLocks": ev.get("scrolllock", []),
        "warpLabels": warp_labels,
        "flagpoleCol": flagpoleCol, "castleCol": castleCol,
        "castleDoorCol": castleDoorCol, "castleStopCol": castleStopCol,
        "starFlagCol": starFlagCol, "startCastle": start_castle,
        "enterPipes": [[c, r] for (k, c, r, h) in ev.get("pipes", []) if k == "enter"],
        "bridge": bridge, "bridgeEnd": bridge_end, "chainCol": chain, "axeCol": axe,
        "ledger": ev.get("ledge", []), "alter": ev.get("alter", []),
        "unhandled": ev.get("unhandled", []),
    }


def jsval(v):
    if isinstance(v, str):
        return '"%s"' % v
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (list, tuple)):
        return "[" + ", ".join(jsval(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ", ".join("%s: %s" % (k, jsval(x)) for k, x in v.items()) + "}"
    return repr(v)


def emit(a):
    out = ['// %s - %s area, %d columns (generated by tools/gen_level_js.py)'
           % (a["id"], a["kind"], a["cols"]),
           'SMB.AREAS["%s"] = {' % a["id"]]
    simple = ["id", "name", "kind", "next", "levelNumber", "halfwayPage",
              "timeLimit", "cols", "rows",
              "startX", "startY", "entranceCtrl", "autoWalk", "sceneryPeriod",
              "flagpoleCol", "castleCol", "castleDoorCol", "castleStopCol",
              "starFlagCol", "bridge", "bridgeEnd", "chainCol", "axeCol"]
    for k in simple:
        out.append('  %s: %s,' % (k, jsval(a[k])))
    out.append('  terrain: [')
    for row in a["terrain"]:
        # Terrain can contain a literal '"' (metatile $44, "blank balance rope"),
        # so escape it for the JS string literal.
        out.append('    "%s",' % row.replace('"', '\\"'))
    out.append('  ],')
    out.append('  content: {' + ", ".join('"%s": "%s"' % (k, v)
                                          for k, v in sorted(a["content"].items())) + '},')
    out.append('  scenery: ' + jsval(a["scenery"]).replace("[[", "[ [").replace("],[", "], [") + ',')
    out.append('  enemies: ' + jsval(a["enemies"]) + ',')
    for k in ("coins", "pipes", "holes", "sidePipes", "stairs", "warps",
              "scrollLocks", "warpLabels", "startCastle", "enterPipes"):
        out.append('  %s: %s,' % (k, jsval(a[k])))
    out.append('};')
    return "\n".join(out)


HEADER = """// ---------------------------------------------------------------------------
// Every area of World 1: 1-1, 1-2's pipe intro, 1-2, 1-2's coin room, 1-3 and
// 1-4.
//
// GENERATED FILE - do not hand edit.  Run:
//     python3 tools/gen_level_js.py
// Every value here comes out of tools/decode_level.py, which is a
// transliteration of the original level loader (ProcessAreaData, its object
// renderers, TerrainAndObjects and ProcessEnemyData) reading the real level
// data from the disassembly.  tools/compare_level.py diffs this file, tile by
// tile, against that same loader.
//
// Terrain characters are the ones js/render.js maps through SMB.TILE_OF and
// tools/compare_level.py maps back to metatile numbers:
//   . empty   # cracked-rock ground $54   k solid block $52   K castle block $62
//   B brick   Q ? block   H hidden 1-up   S solid block   $ coin metatile $c2
//   * & U variant bricks        p P l r vertical pipes
//   7 8 9 4 5 6 side pipes      [ = ] tree/mushroom ledge   : trunk stump
//   / ~ lava   M bridge   y chain   A axe
//   o flagpole ball  | flagpole shaft   a..f castle wall   X castle door
// ---------------------------------------------------------------------------
"""


def main():
    args = sys.argv[1:]
    want_stdout = "--stdout" in args
    blocks = [emit(build(a)) for a in GEN_AREAS]
    area_bytes = ", ".join("%d: %s" % (D.LEVELS[a]["area_byte"], jsval(a))
                          for a in GEN_AREAS)
    text = (HEADER + "window.SMB = window.SMB || {};\nSMB.AREAS = {};\n"
            "SMB.AREA_ORDER = %s;\n"
            "SMB.AREA_BYTES = {%s};\n\n" % (jsval(ORDER), area_bytes)
            + "\n\n".join(blocks) + "\n")
    if want_stdout:
        sys.stdout.write(text)
        return
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    for a in GEN_AREAS:
        b = build(a)
        print("%-9s %-11s %3d cols  terrain %4d tiles  blocks %2d  scenery %3d  "
              "enemies %2d  coins %3d  unhandled %s"
              % (a, b["kind"], b["cols"],
                 sum(r.count(".") == 0 for r in b["terrain"]),
                 len(b["content"]), len(b["scenery"]), len(b["enemies"]),
                 len(b["coins"]), b["unhandled"] or "none"))
    print("wrote", OUT, "(%d lines)" % text.count("\n"))


if __name__ == "__main__":
    main()
