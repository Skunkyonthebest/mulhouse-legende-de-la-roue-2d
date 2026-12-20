#!/usr/bin/env python3
"""
Découpe automatiquement les 5 planches de référence dans docs/references/
en sprites PNG transparents prêts pour le canvas 480x270 dans public/assets/sprites/,
et génère public/assets/sprites/manifest.json.
"""

import json
import os
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF_DIR = os.path.join(ROOT, "docs", "references")
OUT_DIR = os.path.join(ROOT, "public", "assets", "sprites")

BG_RGB = (213, 216, 221)


def color_dist(c1, c2):
    return abs(c1[0] - c2[0]) + abs(c1[1] - c2[1]) + abs(c1[2] - c2[2])


def remove_bg_flood(img_rgba, tol=58, clear_inner_gray=False):
    """Supprime le fond gris uni par flood-fill depuis les bords (sans trouer les zones blanches internes)."""
    w, h = img_rgba.size
    px = img_rgba.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    # Démarrer le flood-fill depuis tout le pourtour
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

    # Optionnel : nettoyer les trous gris exacts internes (ex. entre les pattes, barreaux, trous de bretzel)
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
                # Si au moins 2 voisins sont transparents, c'est un halo gris JPEG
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


# Spécification de découpe : (clé, fichier_source, box(x0,y0,x1,y1), scale, mode)
# mode: "flood", "flood_holes", "opaque"
SPECS = [
    # --- CHATS HÉROS ---
    ("skunk_idle", "sprites-chats.png", (60, 50, 620, 380), 0.145, "flood_holes"),
    ("skunk_attack", "sprites-chats.png", (640, 45, 1230, 390), 0.145, "flood_holes"),
    ("skunk_super", "sprites-chats.png", (1235, 45, 1930, 390), 0.145, "flood_holes"),

    ("poppy_idle", "sprites-chats.png", (60, 410, 620, 750), 0.14, "flood_holes"),
    ("poppy_attack", "sprites-chats.png", (640, 410, 1230, 750), 0.14, "flood_holes"),
    ("poppy_super", "sprites-chats.png", (1235, 410, 1930, 750), 0.14, "flood_holes"),

    ("coco_idle", "sprites-chats.png", (60, 780, 620, 1110), 0.135, "flood_holes"),
    ("coco_run", "sprites-chats.png", (640, 780, 1230, 1110), 0.135, "flood_holes"),
    ("coco_super", "sprites-chats.png", (1235, 770, 1930, 1110), 0.145, "flood"),

    # --- SCHNOUKIS & BOSS ---
    ("schnouki_soldat", "sprites-schnoukis.png", (60, 145, 435, 415), 0.15, "flood_holes"),
    ("schnouki_lourd", "sprites-schnoukis.png", (435, 105, 825, 415), 0.16, "flood"),
    ("schnouki_volant", "sprites-schnoukis.png", (830, 100, 1195, 415), 0.15, "flood"),
    ("schnouki_kamikaze", "sprites-schnoukis.png", (1205, 105, 1555, 415), 0.15, "flood_holes"),
    ("schnouki_technicien", "sprites-schnoukis.png", (1565, 145, 1945, 415), 0.15, "flood"),
    ("boss_ciboulo", "sprites-schnoukis.png", (40, 550, 660, 1020), 0.24, "flood"),
    ("boss_akak", "sprites-schnoukis.png", (670, 520, 1340, 1025), 0.23, "flood"),
    ("boss_klepto", "sprites-schnoukis.png", (1330, 525, 1975, 1020), 0.23, "flood"),

    # --- BRETZELISATEUR & BRETZELS ---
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


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    cache = {}
    manifest = {}

    for key, filename, box, scale, mode in SPECS:
        if filename not in cache:
            cache[filename] = Image.open(os.path.join(REF_DIR, filename)).convert("RGBA")
        crop = cache[filename].crop(box)
        if mode == "flood":
            crop = remove_bg_flood(crop, tol=58, clear_inner_gray=False)
            crop = trim_alpha(crop, pad=1)
        elif mode == "flood_holes":
            crop = remove_bg_flood(crop, tol=58, clear_inner_gray=True)
            crop = trim_alpha(crop, pad=1)
        # opaque -> no bg removal

        out_img = downscale_pixel_art(crop, scale, sharpen_alpha=(mode != "opaque"))
        out_path = os.path.join(OUT_DIR, f"{key}.png")
        out_img.save(out_path, "PNG")
        manifest[key] = {
            "src": f"assets/sprites/{key}.png",
            "w": out_img.width,
            "h": out_img.height,
        }

    for key, filename, box in PORTRAITS:
        if filename not in cache:
            cache[filename] = Image.open(os.path.join(REF_DIR, filename)).convert("RGBA")
        crop = cache[filename].crop(box)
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

    manifest_path = os.path.join(OUT_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(f"OK: {len(manifest)} sprites générés dans {OUT_DIR}")
    for k in ("skunk_idle", "poppy_idle", "coco_idle", "schnouki_soldat", "bldg_hotel_de_ville", "bg_skyline", "ground_tram"):
        print(f"  {k}: {manifest[k]['w']}x{manifest[k]['h']}")


if __name__ == "__main__":
    main()
