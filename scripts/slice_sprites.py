#!/usr/bin/env python3
"""
Découpe automatiquement les planches de référence dans docs/references/
en sprites PNG transparents prêts pour le canvas 480x270 dans public/assets/sprites/
et public/assets/sprites/cats/ (alignés bottom-center sur la même ligne de base),
et génère public/assets/sprites/manifest.json.
"""

import json
import os
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF_DIR = os.path.join(ROOT, "docs", "references")
OUT_DIR = os.path.join(ROOT, "public", "assets", "sprites")
CATS_OUT_DIR = os.path.join(OUT_DIR, "cats")

BG_RGB = (214, 217, 222)


def color_dist(c1, c2):
    return abs(c1[0] - c2[0]) + abs(c1[1] - c2[1]) + abs(c1[2] - c2[2])


def luminance(rgb):
    return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]


def remove_bg_flood(img_rgba, tol=58, clear_inner_gray=False):
    """Supprime le fond gris uni par flood-fill depuis les bords (sans trouer les zones blanches internes)."""
    w, h = img_rgba.size
    px = img_rgba.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            if color_dist(px[x, y][:3], BG_RGB) <= tol:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and color_dist(px[x, y][:3], BG_RGB) <= tol:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if color_dist(px[nx, ny][:3], BG_RGB) <= tol:
                    visited[ny][nx] = True
                    q.append((nx, ny))

    if clear_inner_gray:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and color_dist((r, g, b), BG_RGB) <= 22:
                    px[x, y] = (0, 0, 0, 0)

    # Nettoyage d'une frange de 1px anti-aliasée grise au bord de la transparence
    to_clear = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if color_dist((r, g, b), BG_RGB) <= 85:
                trans_n = 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if px[nx, ny][3] == 0:
                        trans_n += 1
                if trans_n >= 2:
                    to_clear.append((x, y))
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)

    return img_rgba


def remove_cat_bg_smart(img_rgba, tol=52, clear_enclosed_holes=True):
    """
    Supprime le fond gris uni des chats sans trouer le pelage blanc/gris clair (Poppy/Coco).
    Les poches internes grises (entre les pattes / queue) ne sont vidées que si leur contour
    est majoritairement sombre (ligne d'encrage noire/grise foncée) ou jaune lumineux (anneaux).
    """
    w, h = img_rgba.size
    px = img_rgba.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            if color_dist(px[x, y][:3], BG_RGB) <= tol:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and color_dist(px[x, y][:3], BG_RGB) <= tol:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if color_dist(px[nx, ny][:3], BG_RGB) <= tol:
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Détection sélective des poches de fond gris enfermées (ex. entre les pattes ou dans les anneaux)
    if clear_enclosed_holes:
        hole_vis = [[False] * w for _ in range(h)]
        for sy in range(1, h - 1):
            for sx in range(1, w - 1):
                if hole_vis[sy][sx]:
                    continue
                r, g, b, a = px[sx, sy]
                if a == 0 or color_dist((r, g, b), BG_RGB) > 24:
                    continue
                comp = []
                border_dark_or_fx = 0
                border_white_fur = 0
                hq = deque([(sx, sy)])
                hole_vis[sy][sx] = True
                while hq:
                    cx, cy = hq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            nr, ng, nb, na = px[nx, ny]
                            if na == 0:
                                border_dark_or_fx += 1
                            elif not hole_vis[ny][nx] and color_dist((nr, ng, nb), BG_RGB) <= 32:
                                hole_vis[ny][nx] = True
                                hq.append((nx, ny))
                            elif color_dist((nr, ng, nb), BG_RGB) > 32:
                                lum = luminance((nr, ng, nb))
                                is_gold_or_blue = (nr - nb > 35) or (nb - nr > 30)
                                if lum < 145 or is_gold_or_blue:
                                    border_dark_or_fx += 1
                                elif lum > 225:
                                    border_white_fur += 1
                total_b = border_dark_or_fx + border_white_fur
                # Ne supprimer la poche que si elle est encadrée par un contour/FX (et non du pelage blanc)
                if len(comp) >= 8 and total_b > 0 and (border_dark_or_fx / total_b) >= 0.72:
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)

    # Deux passes douces sur la frange grise JPEG collée à la transparence
    for _ in range(2):
        to_clear = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if color_dist((r, g, b), BG_RGB) <= 78 and luminance((r, g, b)) > 150:
                    trans_n = 0
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                        if px[nx, ny][3] == 0:
                            trans_n += 1
                    if trans_n >= 2:
                        to_clear.append((x, y))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    return img_rgba


def trim_alpha(img_rgba, pad=1):
    bbox = img_rgba.getbbox()
    if not bbox:
        return img_rgba
    w, h = img_rgba.size
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(w, bbox[2] + pad)
    y1 = min(h, bbox[3] + pad)
    return img_rgba.crop((x0, y0, x1, y1))


def downscale_pixel_art(img_rgba, scale, sharpen_alpha=True):
    nw = max(1, round(img_rgba.width * scale))
    nh = max(1, round(img_rgba.height * scale))
    resized = img_rgba.resize((nw, nh), Image.Resampling.BOX)
    if sharpen_alpha:
        px = resized.load()
        for y in range(nh):
            for x in range(nw):
                r, g, b, a = px[x, y]
                px[x, y] = (r, g, b, 255 if a >= 115 else 0)
    return resized


def align_bottom_center(img_rgba, anchor_bias_x=0.5, min_h=0):
    """
    Aligne le sprite par le bas (bottom-center) sur une ligne de base exacte (y = h - 1)
    et centre horizontalement le corps du chat à x = w // 2 (avec padding symétrique si
    un effet VFX dépasse d'un côté) pour éviter tout saut vertical ou décalage horizontal.
    """
    trimmed = trim_alpha(img_rgba, pad=0)
    tw, th = trimmed.size
    if tw == 0 or th == 0:
        return trimmed

    # Point d'ancrage horizontal sur le corps (0.5 = centre géométrique ; <0.5 si VFX à droite)
    body_cx = round(tw * anchor_bias_x)
    half_w = max(body_cx, tw - body_cx)
    out_w = max(2, half_w * 2)
    out_h = max(th, min_h)

    canvas = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
    paste_x = half_w - body_cx
    paste_y = out_h - th  # Alignement strict par le bas sur la ligne de base
    canvas.paste(trimmed, (paste_x, paste_y))
    return canvas


def make_rotated_pose(img_rgba, angle_deg):
    """Génère une variante pixel art nette (ex: FALL ou HURT) avec seuil alpha strict."""
    rotated = img_rgba.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    px = rotated.load()
    rw, rh = rotated.size
    for y in range(rh):
        for x in range(rw):
            r, g, b, a = px[x, y]
            px[x, y] = (r, g, b, 255 if a >= 120 else 0)
    return trim_alpha(rotated, pad=0)


# =============================================================================
# FRAMES D'ANIMATION DES 3 CHATS -> public/assets/sprites/cats/
# Format : (clé, source, box(x0,y0,x1,y1), scale, options_dict)
# =============================================================================
CAT_SPECS = [
    # --- SKUNK (Tank, gris foncé) — base height ~38px ---
    ("skunk_idle",      "sprites-chats-anim.jpg", (20, 205, 345, 415),   0.235, {"min_h": 42}),
    ("skunk_idle_up",   "sprites-chats-anim.jpg", (1048, 205, 1340, 415), 0.235, {"min_h": 42}),
    ("skunk_run_0",     "sprites-chats-anim.jpg", (20, 25, 345, 202),    0.235, {"min_h": 42}),
    ("skunk_run_1",     "sprites-chats-anim.jpg", (345, 25, 665, 202),   0.235, {"min_h": 42}),
    ("skunk_run_2",     "sprites-chats-anim.jpg", (665, 25, 1000, 202),  0.235, {"min_h": 42}),
    ("skunk_run_3",     "sprites-chats-anim.jpg", (1000, 25, 1345, 202), 0.235, {"min_h": 42}),
    ("skunk_jump",      "sprites-chats-anim.jpg", (345, 198, 650, 415),  0.235, {"min_h": 42}),
    ("skunk_fall",      "sprites-chats-anim.jpg", (345, 198, 650, 415),  0.235, {"min_h": 42, "rotate": -12}),
    ("skunk_attack",    "sprites-chats.png",      (640, 45, 1230, 390),  0.130, {"min_h": 42, "anchor_bias_x": 0.44}),
    ("skunk_attack_up", "sprites-chats-anim.jpg", (1350, 195, 1658, 415), 0.235, {"min_h": 42, "anchor_bias_x": 0.46}),
    ("skunk_super",     "sprites-chats-anim.jpg", (665, 205, 1050, 415), 0.235, {"min_h": 42, "anchor_bias_x": 0.38}),
    ("skunk_super_up",  "sprites-chats-anim.jpg", (1658, 40, 1985, 415), 0.235, {"min_h": 42, "anchor_bias_x": 0.50}),
    ("skunk_hurt",      "sprites-chats-anim.jpg", (345, 198, 650, 415),  0.235, {"min_h": 42, "rotate": 16}),
    ("skunk_crouch_0",  "sprites-chats-crouch.jpg", (24, 107, 420, 317),  0.168, {"min_h": 42}),
    ("skunk_crouch_1",  "sprites-chats-crouch.jpg", (439, 159, 842, 317), 0.168, {"min_h": 42}),

    # --- POPPY (Brawler, noir & blanc) — base height ~38px ---
    ("poppy_idle",      "sprites-chats-anim.jpg", (20, 576, 340, 770),   0.230, {"min_h": 40}),
    ("poppy_idle_up",   "sprites-chats-anim.jpg", (1025, 576, 1335, 770), 0.230, {"min_h": 40}),
    ("poppy_run_0",     "sprites-chats-anim.jpg", (20, 415, 340, 575),   0.230, {"min_h": 40}),
    ("poppy_run_1",     "sprites-chats-anim.jpg", (340, 415, 655, 575),  0.230, {"min_h": 40}),
    ("poppy_run_2",     "sprites-chats-anim.jpg", (655, 415, 995, 575),  0.230, {"min_h": 40}),
    ("poppy_run_3",     "sprites-chats-anim.jpg", (995, 415, 1335, 575), 0.230, {"min_h": 40}),
    ("poppy_jump",      "sprites-chats-anim.jpg", (340, 576, 650, 770),  0.230, {"min_h": 40}),
    ("poppy_fall",      "sprites-chats-anim.jpg", (340, 576, 650, 770),  0.230, {"min_h": 40, "rotate": -12}),
    ("poppy_attack",    "sprites-chats.png",      (640, 410, 1230, 750), 0.122, {"min_h": 40, "anchor_bias_x": 0.44}),
    ("poppy_attack_up", "sprites-chats-anim.jpg", (1340, 540, 1665, 770), 0.230, {"min_h": 40, "anchor_bias_x": 0.44}),
    ("poppy_super",     "sprites-chats-anim.jpg", (655, 576, 1020, 770), 0.230, {"min_h": 40, "anchor_bias_x": 0.48}),
    ("poppy_super_up",  "sprites-chats-anim.jpg", (1665, 425, 1985, 770), 0.230, {"min_h": 40, "anchor_bias_x": 0.50}),
    ("poppy_hurt",      "sprites-chats-anim.jpg", (340, 576, 650, 770),  0.230, {"min_h": 40, "rotate": 16}),
    ("poppy_crouch_0",  "sprites-chats-crouch.jpg", (15, 482, 413, 695),  0.155, {"min_h": 40}),
    ("poppy_crouch_1",  "sprites-chats-crouch.jpg", (435, 548, 838, 695), 0.155, {"min_h": 40}),

    # --- COCO (Speedster, blanc agile) — base height ~36px ---
    ("coco_idle",       "sprites-chats-anim.jpg", (50, 919, 340, 1118),  0.215, {"min_h": 36}),
    ("coco_idle_up",    "sprites-chats-anim.jpg", (1305, 915, 1508, 1118), 0.215, {"min_h": 36}),
    ("coco_run_0",      "sprites-chats-anim.jpg", (20, 770, 340, 918),   0.215, {"min_h": 36}),
    ("coco_run_1",      "sprites-chats-anim.jpg", (340, 770, 655, 918),  0.215, {"min_h": 36}),
    ("coco_run_2",      "sprites-chats-anim.jpg", (655, 770, 995, 918),  0.215, {"min_h": 36}),
    ("coco_run_3",      "sprites-chats-anim.jpg", (995, 770, 1320, 918), 0.215, {"min_h": 36}),
    ("coco_jump",       "sprites-chats-anim.jpg", (345, 919, 660, 1118), 0.215, {"min_h": 36}),
    ("coco_fall",       "sprites-chats-anim.jpg", (345, 919, 660, 1118), 0.215, {"min_h": 36, "rotate": -12}),
    ("coco_wall_slide", "sprites-chats-anim.jpg", (700, 919, 985, 1118), 0.215, {"min_h": 36, "flip_x": True}),
    ("coco_attack",     "sprites-chats.png",      (640, 780, 1230, 1110), 0.115, {"min_h": 36, "anchor_bias_x": 0.48}),
    ("coco_attack_up",  "sprites-chats-anim.jpg", (1508, 885, 1742, 1118), 0.215, {"min_h": 36, "anchor_bias_x": 0.48}),
    ("coco_super",      "sprites-chats-anim.jpg", (1010, 919, 1300, 1118), 0.225, {"min_h": 36, "clear_holes": False}),
    ("coco_super_up",   "sprites-chats-anim.jpg", (1745, 795, 1965, 1118), 0.215, {"min_h": 36, "clear_holes": False}),
    ("coco_hurt",       "sprites-chats-anim.jpg", (345, 919, 660, 1118), 0.215, {"min_h": 36, "rotate": 16}),
    ("coco_crouch_0",   "sprites-chats-crouch.jpg", (20, 865, 411, 1070), 0.142, {"min_h": 36}),
    ("coco_crouch_1",   "sprites-chats-crouch.jpg", (433, 932, 835, 1069), 0.142, {"min_h": 36}),
    ("skunk_smile",     "sprites-chats-sourire.jpg", (64, 246, 432, 519), 0.180, {"min_h": 42}),
    ("poppy_smile",     "sprites-chats-sourire.jpg", (468, 242, 865, 518), 0.158, {"min_h": 40}),
    ("coco_smile",      "sprites-chats-sourire.jpg", (884, 299, 1289, 508), 0.152, {"min_h": 36}),
]

# Mapping explicite des animations par chat (y compris les poses de visée/attaque vers le haut et accroupi)
CAT_ANIMATIONS_MANIFEST = {
    "skunk": {
        "IDLE":       ["skunk_idle"],
        "IDLE_UP":    ["skunk_idle_up"],
        "CROUCH":     ["skunk_crouch_0", "skunk_crouch_1"],
        "RUN":        ["skunk_run_0", "skunk_run_1", "skunk_run_2", "skunk_run_3"],
        "JUMP":       ["skunk_jump"],
        "FALL":       ["skunk_fall"],
        "ATTACK":     ["skunk_attack"],
        "ATTACK_UP":  ["skunk_attack_up"],
        "SUPER":      ["skunk_super"],
        "SUPER_UP":   ["skunk_super_up"],
        "HURT":       ["skunk_hurt"],
    },
    "poppy": {
        "IDLE":       ["poppy_idle"],
        "IDLE_UP":    ["poppy_idle_up"],
        "CROUCH":     ["poppy_crouch_0", "poppy_crouch_1"],
        "RUN":        ["poppy_run_0", "poppy_run_1", "poppy_run_2", "poppy_run_3"],
        "JUMP":       ["poppy_jump"],
        "FALL":       ["poppy_fall"],
        "ATTACK":     ["poppy_attack"],
        "ATTACK_UP":  ["poppy_attack_up"],
        "SUPER":      ["poppy_super"],
        "SUPER_UP":   ["poppy_super_up"],
        "HURT":       ["poppy_hurt"],
    },
    "coco": {
        "IDLE":       ["coco_idle"],
        "IDLE_UP":    ["coco_idle_up"],
        "CROUCH":     ["coco_crouch_0", "coco_crouch_1"],
        "RUN":        ["coco_run_0", "coco_run_1", "coco_run_2", "coco_run_3"],
        "JUMP":       ["coco_jump"],
        "FALL":       ["coco_fall"],
        "WALL_SLIDE": ["coco_wall_slide"],
        "ATTACK":     ["coco_attack"],
        "ATTACK_UP":  ["coco_attack_up"],
        "SUPER":      ["coco_super"],
        "SUPER_UP":   ["coco_super_up"],
        "HURT":       ["coco_hurt"],
    },
}

# Spécification de découpe des autres sprites : (clé, fichier_source, box(x0,y0,x1,y1), scale, mode)
SPECS = [
    # --- SCHNOUKIS & BOSS ---
    ("schnouki_soldat", "sprites-schnoukis.png", (60, 145, 435, 415), 0.15, "flood_holes"),
    ("schnouki_lourd", "sprites-schnoukis.png", (435, 105, 825, 415), 0.16, "flood"),
    ("schnouki_volant", "sprites-schnoukis.png", (830, 100, 1195, 415), 0.15, "flood"),
    ("schnouki_kamikaze", "sprites-schnoukis.png", (1205, 105, 1555, 415), 0.15, "flood_holes"),
    ("schnouki_technicien", "sprites-schnoukis.png", (1565, 145, 1945, 415), 0.15, "flood"),
    ("boss_ciboulo", "sprites-schnoukis.png", (40, 550, 660, 1020), 0.24, "flood"),
    ("boss_akak", "sprites-schnoukis.png", (670, 520, 1340, 1025), 0.23, "flood"),
    ("boss_klepto", "sprites-schnoukis.png", (1330, 525, 1975, 1020), 0.23, "flood"),

    # --- BRETZELISATEUR, BRETZELS & SPÉCIALITÉS D'ALSACE ---
    ("weapon_bretzel_idle", "sprites-bretzelisateur.png", (80, 70, 480, 390), 0.11, "flood"),
    ("weapon_bretzel_fire", "sprites-bretzelisateur.png", (510, 40, 1220, 395), 0.12, "flood"),
    ("skunk_bretzel_fire", "sprites-bretzelisateur.png", (1240, 30, 1960, 395), 0.14, "flood_holes"),
    ("schnouki_hit_bretzel", "sprites-bretzelisateur.png", (200, 415, 720, 775), 0.145, "flood"),
    ("schnouki_transform_bretzel", "sprites-bretzelisateur.png", (780, 415, 1220, 775), 0.145, "flood_holes"),
    ("bretzel_steam", "sprites-bretzelisateur.png", (1380, 440, 1760, 770), 0.11, "flood_holes"),
    ("bretzel_small", "sprites-bretzelisateur.png", (220, 815, 500, 1075), 0.10, "flood_holes"),
    ("bretzel_big", "sprites-bretzelisateur.png", (560, 785, 950, 1095), 0.10, "flood_holes"),
    ("bretzel_chest", "sprites-bretzelisateur.png", (1010, 800, 1350, 1095), 0.12, "flood_holes"),
    ("skunk_fat_mode", "sprites-bretzelisateur.png", (1370, 815, 1800, 1085), 0.155, "flood_holes"),
    ("food_kougelhopf", "sprites-plats-alsace.jpg", (93, 195, 409, 541), 0.09, "flood"),
    ("food_choucroute", "sprites-plats-alsace.jpg", (473, 217, 870, 539), 0.09, "flood"),
    ("food_munster", "sprites-plats-alsace.jpg", (937, 195, 1250, 539), 0.09, "flood"),

    # --- BOB, ARMES BONUS & PROPS ---
    ("bob_idle", "sprites-bob-armes.png", (60, 60, 620, 475), 0.19, "flood_holes"),
    ("bob_fly", "sprites-bob-armes.png", (620, 40, 1180, 475), 0.19, "flood_holes"),
    ("bob_fire", "sprites-bob-armes.png", (1180, 40, 1960, 475), 0.19, "flood_holes"),
    ("weapon_laser", "sprites-bob-armes.png", (60, 500, 560, 800), 0.11, "flood"),
    ("weapon_gas", "sprites-bob-armes.png", (565, 495, 1040, 800), 0.11, "flood"),
    ("weapon_bubble", "sprites-bob-armes.png", (1045, 500, 1470, 800), 0.11, "flood"),
    ("weapon_rockets", "sprites-bob-armes.png", (1475, 495, 1950, 800), 0.11, "flood"),
    ("crate_intact", "sprites-bob-armes.png", (110, 825, 420, 1105), 0.13, "flood"),
    ("crate_explode", "sprites-bob-armes.png", (445, 815, 825, 1105), 0.15, "flood"),
    ("pickup_bretzel", "sprites-bob-armes.png", (855, 830, 1170, 1090), 0.10, "flood_holes"),
    ("pickup_energy", "sprites-bob-armes.png", (1210, 815, 1550, 1100), 0.10, "flood"),
    ("hostage_book", "sprites-bob-armes.png", (1585, 815, 1900, 1100), 0.12, "flood"),

    # --- DÉCORS MULHOUSE ---
    ("bldg_colombage_1", "sprites-decors-mulhouse.png", (40, 70, 465, 515), 0.34, "flood"),
    ("bldg_hotel_de_ville", "sprites-decors-mulhouse.png", (480, 35, 1055, 515), 0.34, "flood"),
    ("bldg_brasserie", "sprites-decors-mulhouse.png", (1070, 85, 1465, 515), 0.34, "flood"),
    ("bldg_colombage_terrasse", "sprites-decors-mulhouse.png", (1475, 15, 1950, 515), 0.34, "flood"),
    ("plat_scaffold", "sprites-decors-mulhouse.png", (55, 545, 510, 810), 0.29, "flood_holes"),
    ("plat_balcony", "sprites-decors-mulhouse.png", (535, 595, 965, 795), 0.28, "flood_holes"),
    ("ground_pave", "sprites-decors-mulhouse.png", (1002, 598, 1428, 768), 0.30, "opaque"),
    ("ground_tram", "sprites-decors-mulhouse.png", (1492, 598, 1918, 768), 0.30, "opaque"),
    ("prop_lamp", "sprites-decors-mulhouse.png", (80, 835, 225, 1095), 0.25, "flood_holes"),
    ("prop_cafe", "sprites-decors-mulhouse.png", (250, 930, 475, 1090), 0.22, "flood_holes"),
    ("prop_fountain", "sprites-decors-mulhouse.png", (500, 825, 785, 1095), 0.26, "flood_holes"),
    ("prop_barrels", "sprites-decors-mulhouse.png", (805, 845, 995, 1095), 0.23, "flood_holes"),
    ("bg_skyline", "sprites-decors-mulhouse.png", (1055, 849, 1919, 1070), 0.56, "opaque"),
]

# Portraits HUD carrés extraits des têtes de chats
PORTRAITS = [
    ("portrait_skunk", "sprites-chats.png", (385, 75, 600, 290)),
    ("portrait_poppy", "sprites-chats.png", (385, 435, 595, 645)),
    ("portrait_coco", "sprites-chats.png", (380, 800, 580, 1000)),
]


def load_ref(cache, filename):
    if filename not in cache:
        cache[filename] = Image.open(os.path.join(REF_DIR, filename)).convert("RGBA")
    return cache[filename]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(CATS_OUT_DIR, exist_ok=True)
    cache = {}
    manifest = {}

    # 1. Frames d'animation des 3 chats -> public/assets/sprites/cats/ (alignées bottom-center)
    for key, filename, box, scale, opts in CAT_SPECS:
        src_img = load_ref(cache, filename)
        crop = src_img.crop(box)
        clear_holes = opts.get("clear_holes", True)
        crop = remove_cat_bg_smart(crop, tol=52, clear_enclosed_holes=clear_holes)
        crop = trim_alpha(crop, pad=1)

        if opts.get("flip_x"):
            crop = crop.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

        out_img = downscale_pixel_art(crop, scale, sharpen_alpha=True)
        if "rotate" in opts:
            out_img = make_rotated_pose(out_img, opts["rotate"])

        out_img = align_bottom_center(
            out_img,
            anchor_bias_x=opts.get("anchor_bias_x", 0.5),
            min_h=opts.get("min_h", 0),
        )

        out_path = os.path.join(CATS_OUT_DIR, f"{key}.png")
        out_img.save(out_path, "PNG")
        manifest[key] = {
            "src": f"assets/sprites/cats/{key}.png",
            "w": out_img.width,
            "h": out_img.height,
            "anchor": "bottom-center",
            "anchorX": out_img.width // 2,
            "anchorY": out_img.height,
        }

    # Alias rétrocompatible coco_run -> coco_run_0
    manifest["coco_run"] = dict(manifest["coco_run_0"])

    # 2. Autres sprites (Schnoukis, boss, armes, décors)
    for key, filename, box, scale, mode in SPECS:
        src_img = load_ref(cache, filename)
        crop = src_img.crop(box)
        if mode == "flood":
            crop = remove_bg_flood(crop, tol=58, clear_inner_gray=False)
            crop = trim_alpha(crop, pad=1)
        elif mode == "flood_holes":
            crop = remove_bg_flood(crop, tol=58, clear_inner_gray=True)
            crop = trim_alpha(crop, pad=1)

        out_img = downscale_pixel_art(crop, scale, sharpen_alpha=(mode != "opaque"))
        out_path = os.path.join(OUT_DIR, f"{key}.png")
        out_img.save(out_path, "PNG")
        manifest[key] = {
            "src": f"assets/sprites/{key}.png",
            "w": out_img.width,
            "h": out_img.height,
        }

    # 3. Portraits HUD
    for key, filename, box in PORTRAITS:
        src_img = load_ref(cache, filename)
        crop = src_img.crop(box)
        crop = remove_bg_flood(crop, tol=58, clear_inner_gray=False)
        out_img = crop.resize((24, 24), Image.Resampling.BOX)
        px = out_img.load()
        for y in range(24):
            for x in range(24):
                r, g, b, a = px[x, y]
                px[x, y] = (r, g, b, 255 if a >= 115 else 0)
        out_path = os.path.join(OUT_DIR, f"{key}.png")
        out_img.save(out_path, "PNG")
        manifest[key] = {
            "src": f"assets/sprites/{key}.png",
            "w": 24,
            "h": 24,
        }

    # 4. Mapping explicite des animations des 3 chats (dont les poses *_UP)
    manifest["animations"] = CAT_ANIMATIONS_MANIFEST

    manifest_path = os.path.join(OUT_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(f"OK: {len(CAT_SPECS)} frames chats générées dans {CATS_OUT_DIR}")
    print(f"OK: {len(manifest) - 1} entrées sprites + animations dans {manifest_path}")
    for k in (
        "skunk_idle", "skunk_run_0", "skunk_attack_up", "skunk_super_up",
        "poppy_idle", "poppy_attack_up", "poppy_super_up",
        "coco_idle", "coco_wall_slide", "coco_attack_up", "coco_super_up",
    ):
        print(f"  {k}: {manifest[k]['w']}x{manifest[k]['h']} ({manifest[k]['src']})")


if __name__ == "__main__":
    main()

