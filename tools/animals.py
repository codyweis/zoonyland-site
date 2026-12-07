#!/usr/bin/env python3
"""Builds the field guide's data and pictures (animals/) from the game.

Usage:
  python3 tools/animals.py <game repo> <portraits folder>
  python3 tools/animals.py <game repo>          facts only: keeps the pictures, forms and ranges already in data.json

<game repo> is the Animal World checkout (its species list is read from
AnimalWorld/Assets/AnimalWorld/Resources/species.json). <portraits folder> is what the built game writes with
  AnimalWorld.app/Contents/MacOS/AnimalWorld -screen-fullscreen 0 -portraits <folder>
(ZooGame.Portraits.cs in the game): a cut-out PNG of every species and form, portraits.json, earth.png and range/*.png.

Writes:
  animals/data.json            every species, its facts, its pictures and their sizes in metres
  animals/index.html           the cards between the <!-- cards --> markers, so the list reads without JavaScript
  img/animals/<id>.webp        card picture (480 x 360 at most)
  img/animals/big/<file>.webp  page picture of each form (960 x 720 at most)
  img/animals/range/<id>.webp  the range in orange, to lay over img/animals/earth.webp
Needs Pillow (pip install pillow).
"""
import html
import io
import json
import math
import os
import re
import sys

from PIL import Image, ImageChops

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# The game's scale (AnimalScale and Units in Sim/SimTypes.cs): a guest 1.7 m tall is half a tile, so a tile is 3.4 m
# across. Its data counts tiles; what a player reads is in metres and square metres.
METRES_PER_TILE = 1.7 / 0.5
RANGE_COLOUR = (240, 168, 48)  # the game lights land in orange and sea in pale blue; on the site both are orange


def drawn_tiles(metres):
    """How long the game draws an animal of `metres`, in tiles (AnimalScale.Tiles): life size, the smallest over it."""
    if metres <= 0:
        return 0.0
    drawn = metres
    if metres < 0.5:
        drawn = math.sqrt(max(metres, 0.15) * 0.5)
    if metres < 0.15:
        drawn *= (metres / 0.15) ** 0.2
    return drawn / METRES_PER_TILE


def room_tiles(s):
    """
    The room a species needs, in tiles, as the game sets it on loading (Husbandry.Complete): the data file's figure was set
    for the animal at its data size; drawn to scale it is that much shorter and needs that share of the room, never under
    half of it or under a tile. A tank's, an aquarium's and a colony's figure is the data file's.
    """
    space = s.get("spacePerAnimal") or 0
    if not space or s.get("exhibit") or s.get("aquatic") or s.get("colony"):
        return space
    length, bulk = s.get("length") or 0, s.get("size") or 0
    if length > 0 and bulk > 0:
        share = max(0.5, min(1.0, drawn_tiles(length) / bulk))
        space = max(1.0, round(space * share * 2) / 2)
    return space


def square_metres(tiles):
    """A floor of `tiles` in square metres, as the game says it (Units.Area): "4.6", "58", "1,160"."""
    m = tiles * METRES_PER_TILE * METRES_PER_TILE
    if m < 9.95:
        return ("%.1f" % m).rstrip("0").rstrip(".")
    step = 1.0 if m < 999.5 else 10.0 ** (math.floor(math.log10(m)) - 2)
    return "{:,.0f}".format(round(m / step) * step)


def lit(rim):
    """A range in one colour, keeping how much of each spot the range covers."""
    out = Image.new("RGBA", rim.size, RANGE_COLOUR + (0,))
    out.putalpha(rim.convert("RGBA").getchannel("A"))
    return out


CLASSES = [
    ("mammal", "Mammals", ["Antelope and giraffes", "Cats", "Monkeys", "Small carnivores", "Cattle, sheep and goats",
                           "Dogs and hyenas", "Small mammals", "Marine mammals", "Horses and camels",
                           "Marsupials and monotremes", "Pigs and tapirs", "Deer", "Bears", "Giants",
                           "Anteaters, sloths and other oddities", "Apes", "Lemurs", "Bats"]),
    ("bird", "Birds", ["Birds", "Birds of prey and owls", "Parrots"]),
    ("reptile", "Reptiles", ["Lizards", "Snakes", "Crocodilians", "Tortoises and turtles", "Sea turtles"]),
    ("amphibian", "Amphibians", ["Amphibians"]),
    ("fish", "Fish", ["Freshwater fish", "Reef fish", "Sharks and rays"]),
    ("invert", "Invertebrates", ["Invertebrates", "Butterflies", "Spiders and scorpions"]),
    ("prehistoric", "Prehistoric", ["Dinosaurs", "Pterosaurs", "Prehistoric sea life", "Prehistoric mammals",
                                    "Other prehistoric animals"]),
]
CLASS_OF = {g: c for c, _, gs in CLASSES for g in gs}
GROUP_ORDER = [g for _, _, gs in CLASSES for g in gs]

STATUS = {
    "Critically endangered": "CR", "Endangered": "EN", "Vulnerable": "VU", "Near threatened": "NT",
    "Least concern": "LC", "Data deficient": "DD", "Not evaluated": "NE", "Domesticated": "DOM",
    "Extinct in the wild": "EW", "Extinct": "EX", "": "NE",
}

# Where a species is from, by continent, read from its region's words. A species may be in more than one.
CONTINENTS = [
    ("africa", "Africa", r"africa|sahara|sahel|kenya|ethiopia|somalia|madagascar|congo|tanzania|uganda|namib|kalahari|"
                         r"morocco|egypt|nile|botswana|zimbabwe|zambia|cameroon|gabon|nigeria|ghana|senegal|"
                         r"mozambique|angola|rwanda|sudan|horn of|serengeti|aldabra|seychelles|cape |guinea\b"),
    ("asia", "Asia", r"asia|india|china|himalaya|tibet|nepal|bhutan|borneo|sumatra|java|bali|indonesia|malay|thailand|"
                     r"vietnam|burma|myanmar|philippines|japan|korea|siberia|mongolia|arabia|middle east|iran|caspian|"
                     r"sri lanka|komodo|sulawesi|russian far east|bengal|sunda|gobi|caucasus|eurasia|turkey|israel"),
    ("europe", "Europe", r"europe|eurasia|britain|england|wales|scotland|ireland|spain|france|germany|bavaria|alps|"
                         r"scandinavia|norway|sweden|finland|iceland|mediterranean|portugal|italy|greece|balkans|"
                         r"danube|poland|caucasus|russia\b|lyme|dorset"),
    ("namerica", "North America", r"north america|canada|alaska|united states|usa|mexico|texas|florida|california|"
                                  r"rock|prairie|montana|dakota|wyoming|colorado|utah|alberta|saskatchewan|new mexico|"
                                  r"arizona|oregon|louisiana|mississippi|alabama|maine|new england|great lakes|"
                                  r"greenland|cuba|caribbean|the americas|nearly worldwide|yucatan|gulf of mexico"),
    ("samerica", "Central and South America", r"south america|central america|amazon|andes|brazil|argentin|chile|"
                                              r"peru|bolivia|colombia|venezuela|ecuador|guiana|guyana|suriname|paraguay|"
                                              r"uruguay|patagonia|pampas|galapagos|panama|costa rica|honduras|"
                                              r"the americas|falkland|tocantins|araripe|caribbean|southern mexico|"
                                              r"to colombia|to northern argentina|to the amazon"),
    ("oceania", "Australia and Oceania", r"australia|tasmania|new guinea|new zealand|queensland|cape york|pacific islands|"
                                         r"polynesia|melanesia|fiji|hawaii"),
    ("ocean", "Oceans", r"ocean|seas\b|sea\b|reef|atlantic|pacific|indian ocean|coast|worldwide|caribbean|gulf"),
    ("polar", "Polar regions", r"arctic|antarctic|subantarctic|polar|tundra|greenland|kerguelen|south georgia"),
]

DIET = {"herbivore": "Plants", "carnivore": "Meat", "omnivore": "Plants and meat", "insectivore": "Insects",
        "piscivore": "Fish"}
ESCAPE = {"climbs": "Climbs out of low barriers", "jumps": "Jumps low barriers", "giant": "Breaks most barriers",
          "heavy": "Pushes through weak barriers"}
SPECIAL = {"bathe": "Bathes and throws mud", "dustbath": "Rolls in dust", "pronk": "Pronks: leaps stiff-legged",
           "wallow": "Wallows in mud", "roar": "Roars", "sentry": "Stands sentry", "display": "Displays",
           "sunbathe": "Basks", "drum": "Drums"}
USES = {"perch": "perches", "toy": "toys", "pool": "a pool", "climb": "climbing frames", "shelter": "shelter",
        "log": "logs", "rocks": "rocks", "nest": "nest boxes", "burrow": "burrows", "sand": "sand", "hide": "hides",
        "scratch": "scratching posts", "basking": "a basking spot"}


def diet_of(s):
    """Sharing.DietOf in the game: the entry's own diet, else the usual for its group and family."""
    if s.get("diet"):
        return s["diet"]
    if s.get("aquatic"):
        return "carnivore" if s.get("predator") else "insectivore"
    g, fam = s.get("group", ""), s.get("family", "")
    if g in ("Cats", "Dogs and hyenas", "Bears", "Crocodilians", "Small carnivores", "Snakes"):
        return "carnivore"
    if g == "Marine mammals":
        return "piscivore"
    if g == "Lizards":
        return "herbivore" if fam == "Iguanidae" else "carnivore" if fam in ("Varanidae", "Helodermatidae") else "insectivore"
    if g == "Tortoises and turtles":
        return "herbivore" if fam == "Testudinidae" else "omnivore"
    if g == "Birds":
        if fam == "Spheniscidae":
            return "piscivore"
        if fam == "Apterygidae":
            return "insectivore"
        if fam in ("Phoenicopteridae", "Struthionidae", "Anatidae", "Psittacidae", "Psittaculidae", "Cacatuidae",
                   "Strigopidae", "Columbidae"):
            return "herbivore"
        if fam in ("Accipitridae", "Falconidae", "Strigidae", "Tytonidae", "Cathartidae", "Alcedinidae"):
            return "carnivore"
        return "omnivore"
    if g == "Monkeys":
        return "omnivore"
    if g == "Pigs and tapirs":
        return "herbivore" if fam == "Tapiridae" else "omnivore"
    if g in ("Amphibians", "Anteaters, sloths and other oddities", "Spiders and scorpions", "Bats"):
        return "insectivore"
    return "herbivore"


def home_of(s):
    # Bats are tank species whose "lodging" is "air": they live in an aviary only (Sharing.cs).
    if s.get("lodging") == "air" or (s.get("flies") and not s.get("exhibit")):
        return "aviary"
    if s.get("group") == "Butterflies":
        return "glasshouse"
    if s.get("exhibit"):
        return "aquarium" if s.get("water") or s.get("aquatic") else "terrarium"
    if s.get("sea"):
        return "pool"
    return "habitat"


HOMES = {"habitat": "Habitat", "aviary": "Aviary", "pool": "Deep pool", "aquarium": "Aquarium",
         "terrarium": "Terrarium", "glasshouse": "Glasshouse"}


# ---------- Care sheets: the game's own words (Sim/ZooSim.Care.cs, ZooSim.Terrain.cs, ZooSim.Ageing.cs) ----------

GROUP_MOST = SMALL_GROUP = 4


def usual_group(s):
    """ZooSim.UsualGroup: the usual for a species' group, where neither its entry nor its care sheet says."""
    g = s.get("group")
    if g in ("Antelope and giraffes", "Horses and camels", "Cattle, sheep and goats", "Deer", "Apes", "Monkeys", "Lemurs"):
        return 3
    return 2 if g == "Dogs and hyenas" else 1


def group_size(s):
    """ZooSim.GroupSize: the fewest of its kind it is content with."""
    n = (s.get("needs") or {}).get("group") or 0
    if not n and (s.get("schoolMin") or 0) > 1:
        n = s["schoolMin"]  # Husbandry.Complete
    if n > 0:
        return int(n)
    usual, care = usual_group(s), s.get("care") or {}
    if care.get("company") and care.get("groupMin", 0) > 0:
        return min(care["groupMin"], usual if usual > 1 else GROUP_MOST)
    return usual


def company(s):
    """ZooSim.CompanyWords, as a word and its lines: ["Harem", ["2 or more together.", "Up to 2 grown males to a group.", ...]]."""
    care = s.get("care") or {}
    least = group_size(s)
    if not care.get("company"):
        return None
    word = care["company"][0].upper() + care["company"][1:]
    most = care["groupMax"] if 0 < care.get("groupMax", 0) <= SMALL_GROUP else 0
    lines = []
    if care["company"] == "solitary":
        lines.append("Up to %d together." % most if most > 1 else "Several get on." if most != 1
                     else "One to a habitat; a pair kept to breed get on a little less well.")
    elif most > 0 and most <= least:
        lines.append("%d together." % least if least > 1 else "")
    elif most > 0:
        lines.append("%d to %d together." % (least, most))
    elif least > 1:
        lines.append("%d or more together." % least)
    if care["company"] != "solitary":
        m, f = care.get("malesMax", 0), care.get("femalesMax", 0)
        if m > 0:
            lines.append("One grown male to a group." if m == 1 else "Up to %d grown males to a group." % m)
        if f > 0:
            lines.append("One grown female to a group." if f == 1 else "Up to %d grown females to a group." % f)
        if care.get("bachelors") and m > 0:
            lines.append("Spare males live together.")
    return [word, [l for l in lines if l]]


def age_words(years):
    """ZooSim.AgeWords: "8 months", "1 year", "18 months", "12 years"."""
    if years < 2:
        months = max(1, int(round(years * 12 + 1e-9)))
        return "1 year" if months == 12 else "1 month" if months == 1 else "%d months" % months
    return "%d years" % int(years)


def span_words(days):
    """ZooSim.SpanWords: "12 days", "3 months"."""
    return "%d days" % max(1, int(round(days))) if days < 45 else "%d months" % max(2, int(round(days / 30.4)))


def breeding(s):
    """ZooSim.LifeWords, in parts: when it breeds from, how many young, how often, and after how long."""
    care = s.get("care") or {}
    if not care.get("company"):
        return None
    b = {}
    if care.get("maturity", 0) > 0:
        b["from"] = age_words(care["maturity"])
    lo, hi = care.get("litterMin", 0), care.get("litterMax", 0)
    if hi > 0:
        b["y"] = ("One" if lo == 1 else str(lo)) if lo == hi else "%d to %d" % (lo, hi)
        if care.get("birthGap", 0) > 0:
            b["gap"] = age_words(care["birthGap"])
        if care.get("gestation", 0) > 0:
            b["after"] = span_words(care["gestation"])
    return b


# ---------- The Tree of Life (Sim/Taxonomy.cs, Taxonomy.Families.cs, ZooSim.TreeOfLife.cs) ----------

def taxonomy(game):
    sim = os.path.join(game, "AnimalWorld/Assets/AnimalWorld/Sim")
    tax = open(os.path.join(sim, "Taxonomy.cs")).read()
    fams = open(os.path.join(sim, "Taxonomy.Families.cs")).read()
    classes = re.findall(r'Class\("(\w+)", "([^"]+)"', tax)
    orders = re.findall(r'Order\("(\w+)", "([^"]+)", "([^"]+)", "(\w+)"', tax)
    families = {f: (row, name, latin) for f, row, name, latin in
                re.findall(r'\("(\w+)", "(\w+)", "([^"]+)", "([^"]+)"\)', fams)}
    return classes, orders, families


def step_for(cost, tiers):
    """ZooSim.StepFor: a species' know-how step from its old price and its old parent's mastery."""
    step = {0: 1, 1: 1, 2: 1, 3: 2, 4: 3, 5: 4, 6: 6, 7: 8}.get(cost, min(12, cost + 1))
    if tiers >= 3:
        step += 1
    return min(12, step)


def tree(species, game):
    """ZooSim.EnsureTreeIndex: each order's rows (a family, or a few shown together), their species in the order they open,
    and what each species needs. Returns the tree for data.json and {id: [row, gate]}, gate being "s" (from the start),
    "f" (the first of its family), a number (know-how in its family), "r" (a prehistoric animal: its relative at gold) or
    "c" (comes on its own, never bought)."""
    classes, orders, families = taxonomy(game)
    order_at = {o[0]: i for i, o in enumerate(orders)}
    class_at = {c[0]: i for i, c in enumerate(classes)}
    rows_of = [[] for _ in orders]
    rows = {}
    for i, s in enumerate(species):
        o = order_at.get(s.get("order"))
        if o is None:
            continue
        key, name, latin = families.get(s.get("family"), (s.get("family", ""),) * 3)
        key = orders[o][0] + "/" + key
        if key not in rows:
            rows[key] = {"name": name, "latin": latin, "order": o, "sp": []}
            rows_of[o].append(rows[key])
        rows[key]["sp"].append((i, s))
    out_rows, place = [], {}
    for lst in rows_of:
        for row in lst:
            fossil = lambda s: bool(s.get("period"))
            row["sp"].sort(key=lambda p: (fossil(p[1]), 0 if fossil(p[1]) else p[1].get("unlockCost", 0),
                                          0 if fossil(p[1]) else p[1].get("requiresTiers", 0), p[0]))
            index = len(out_rows)
            reach, last, first_done, ids = 0, 1, False, []
            for _, s in row["sp"]:
                if fossil(s):
                    gate = "r"
                elif not first_done:
                    first_done, gate = True, "f"
                else:
                    last = max(1, min(reach, max(last, step_for(s.get("unlockCost", 0), s.get("requiresTiers", 0)))))
                    gate = last
                if not fossil(s):
                    reach += 6 if s.get("exhibit") else 9  # ZooSim.MostTiers
                if s.get("comes"):
                    gate = "c"
                elif s.get("starter"):
                    gate = "s"
                place[s["id"]] = [index, gate]
                if not s.get("comes"):
                    ids.append(s["id"])
            out_rows.append([row["name"], row["latin"], row["order"], ids])
    data = {"classes": [[c[0], c[1]] for c in classes],
            "orders": [[o[1], o[2], class_at.get(o[3], 0)] for o in orders],
            "rows": out_rows}
    return data, place


def continents_of(s, zones):
    text = (s.get("region", "") + " " + " ".join(zones)).lower()
    found = [key for key, _, pattern in CONTINENTS if re.search(pattern, text)]
    if s.get("water") == "salt" and "ocean" not in found:
        found.append("ocean")
    return found


def fit(im, w, h):
    im = im.copy()
    im.thumbnail((w, h), Image.LANCZOS)
    return im


def save_webp(im, path, quality, **opts):
    """Writes a WebP, but keeps the one already there where it looks the same, so a redraw changes only what changed."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=quality, method=6, **(opts or {"alpha_quality": 92}))
    if os.path.exists(path) and looks_same(Image.open(path), Image.open(io.BytesIO(buf.getvalue()))):
        return
    with open(path, "wb") as f:
        f.write(buf.getvalue())


def looks_same(a, b):
    # Seen over grey, so the colour under clear pixels does not count.
    if a.size != b.size:
        return False
    grey = Image.new("RGBA", a.size, (128, 128, 128, 255))
    diff = ImageChops.difference(Image.alpha_composite(grey, a.convert("RGBA")), Image.alpha_composite(grey, b.convert("RGBA")))
    return sum(diff.convert("L").histogram()[24:]) < a.size[0] * a.size[1] * 0.003


def same_picture(a, b):
    if a.size != b.size:
        return False
    diff = ImageChops.difference(a, b)
    hist = diff.convert("L").histogram()
    changed = sum(hist[12:])
    return changed < a.size[0] * a.size[1] * 0.004


def main():
    game, shots = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else None)
    species = json.load(open(os.path.join(game, "AnimalWorld/Assets/AnimalWorld/Resources/species.json")))["species"]
    tree_data, places = tree(species, game)
    if shots:
        meta = json.load(open(os.path.join(shots, "portraits.json")))
        pictures = {}
        for p in meta["pictures"]:
            pictures.setdefault(p["id"], []).append(p)
        ranges = meta["ranges"]
    else:
        # Facts only: the pictures and ranges drawn last time.
        before = json.load(open(os.path.join(SITE, "animals", "data.json")))
        drawn = {e["id"]: e for e in before["species"]}
        ranges = {i: {"zones": e.get("z", []), "map": e.get("map", False), "lived": e.get("lived")} for i, e in drawn.items()}

    out_img = os.path.join(SITE, "img", "animals")
    if shots:
        os.makedirs(os.path.join(out_img, "big"), exist_ok=True)
        os.makedirs(os.path.join(out_img, "range"), exist_ok=True)
        # The map, and the keeper the sizes are judged by.
        earth = Image.open(os.path.join(shots, "earth.png")).convert("RGB")
        save_webp(fit(earth, 1024, 512), os.path.join(out_img, "earth.webp"), 84)
        keeper = pictures["keeper"][0]
        kim = Image.open(os.path.join(shots, "keeper.png")).convert("RGBA")
        save_webp(fit(kim, 480, 960), os.path.join(out_img, "keeper.webp"), 86)
        keeper_data = {"hm": round(keeper["h"] * keeper["mpp"], 4), "wm": round(keeper["w"] * keeper["mpp"], 4),
                       "w": kim.width, "h": kim.height}
    else:
        keeper_data = before["keeper"]

    entries = []
    missing = []
    for s in species:
        sid = s["id"]
        if not shots:
            if sid not in drawn:
                missing.append(sid)
                continue
            forms = drawn[sid]["f"]
        else:
            forms = draw(s, pictures.get(sid), shots, out_img)
            if forms is None:
                missing.append(sid)
                continue
        rg = ranges.get(sid, {})
        zones = rg.get("zones", [])
        if shots and rg.get("map"):
            rim = lit(Image.open(os.path.join(shots, "range", sid + ".png")))
            save_webp(rim, os.path.join(out_img, "range", sid + ".webp"), 100, lossless=True)
        cls = CLASS_OF.get(s["group"], "mammal")
        if s.get("period"):
            cls = "prehistoric"
        needs = s.get("needs", {}) or {}
        uses = needs.get("uses") or []
        care = s.get("care") or {}
        place = places.get(sid)
        e = {
            "id": sid, "n": s["displayName"], "sci": s.get("scientificName", ""), "fam": s.get("family", ""),
            "g": s["group"], "c": cls, "b": s.get("biome") or ("sea" if s.get("water") == "salt" else "fresh" if s.get("water") else ""),
            "r": s.get("region", ""), "st": STATUS.get(s.get("status", ""), "NE"), "stn": s.get("status") or "Not evaluated",
            "d": s.get("description", ""), "life": s.get("lifespan"), "lifen": s.get("lifespanNote") or "",
            "len": s.get("length"), "diet": DIET.get(diet_of(s), ""), "home": home_of(s),
            "uses": [USES.get(u, u) for u in uses if isinstance(u, str)],
            "space": square_metres(room_tiles(s)) if s.get("spacePerAnimal") else None, "app": s.get("appeal"),
            "t": [s["tempMin"], s["tempMax"]] if "tempMin" in s and "tempMax" in s and s["tempMax"] > s["tempMin"] else None,
            "hum": round(s["needHumidity"] * 100) if s.get("needHumidity") else None,
            "cov": round(s["needCover"] * 100) if s.get("needCover") else None, "bask": bool(s.get("needBasking")),
            "ex": bool(s.get("exhibit")), "aq": bool(s.get("aquatic")),
            "water": s.get("water") or "", "esc": ESCAPE.get(s.get("escape") or "", ""),
            "sp": SPECIAL.get(s.get("special") or "", ""),
            # The care sheet: company, nature, food, breeding and the keeper's note (an estimate where the sheet says so).
            "cmp": company(s), "nat": care.get("nature") or "", "eats": care.get("eats") or [], "br": breeding(s),
            "note": care.get("note") or "", "est": care.get("sure") == "estimate",
            # Its place on the Tree of Life: its row and what it needs; a prehistoric animal's living relative.
            "row": place[0] if place else None, "gate": place[1] if place else None,
            "rel": s.get("requires") if place and place[1] == "r" else "",
            "start": bool(s.get("starter")),
            "per": s.get("period") or "", "lived": rg.get("lived"),
            "map": bool(rg.get("map")), "z": zones, "co": continents_of(s, zones),
            "fl": bool(s.get("flies")), "f": forms,
        }
        entries.append({k: v for k, v in e.items() if v not in (None, "", [], False) or k in ("id", "n", "row", "gate")})

    entries.sort(key=lambda e: (GROUP_ORDER.index(e["g"]) if e["g"] in GROUP_ORDER else 99, e["n"].lower()))
    data = {
        "keeper": keeper_data,
        "classes": [[c, label] for c, label, _ in CLASSES],
        "groups": GROUP_ORDER,
        "continents": [[k, label] for k, label, _ in CONTINENTS],
        "homes": [[k, v] for k, v in HOMES.items()],
        "tree": tree_data,
        "species": entries,
    }
    with open(os.path.join(SITE, "animals", "data.json"), "w") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    write_cards(entries, out_img)
    print("%d species, %d pictures%s; no pictures for: %s" % (
        len(entries), sum(len(e["f"]) for e in entries), "" if shots else " (kept from before)", ", ".join(missing) or "none"))


def draw(s, pics, shots, out_img):
    """Cuts a species' card picture and the page picture of each form from the portraits; None where it has none."""
    sid = s["id"]
    if not pics:
        return None
    main_pic = next(p for p in pics if p["form"] == "" and p["label"] == "male")
    main_im = Image.open(os.path.join(shots, main_pic["file"] + ".png")).convert("RGBA")
    thumb = fit(main_im, 480, 360)
    save_webp(thumb, os.path.join(out_img, sid + ".webp"), 82)
    forms = []
    for p in pics:
        im = main_im if p is main_pic else Image.open(os.path.join(shots, p["file"] + ".png")).convert("RGBA")
        if p is not main_pic and same_picture(im, main_im):
            continue
        big = fit(im, 960, 720)
        save_webp(big, os.path.join(out_img, "big", p["file"] + ".webp"), 82)
        label = p["label"]
        if label.startswith("colour:"):
            _, cid, cname = label.split(":", 2)
            label = cname[0].upper() + cname[1:]
            kind = "colour"
        else:
            kind = label
            label = {"male": "Male", "female": "Female", "young": "Young"}[label]
        forms.append({
            "k": kind, "l": label, "f": p["file"], "w": big.width, "h": big.height,
            # The picture's own height and width in metres, as the game draws the animal.
            "hm": round(p["h"] * p["mpp"], 4), "wm": round(p["w"] * p["mpp"], 4),
        })
    if len(forms) > 1 and all(f["k"] != "female" for f in forms):
        forms[0]["l"] = "Adult"
    return forms


def write_cards(entries, out_img):
    # The cards, written into the page so it reads without JavaScript.
    cards = []
    for e in entries:
        thumb = Image.open(os.path.join(out_img, e["id"] + ".webp"))
        cards.append(
            '<li class="sp" data-id="{id}" data-c="{c}"><a href="#{id}" class="sp__link">'
            '<span class="sp__art sp__art--{b}"><img src="../img/animals/{id}.webp" width="{w}" height="{h}" loading="lazy" alt=""></span>'
            '<span class="sp__name">{n}</span><span class="sp__sci">{sci}</span>'
            '<span class="sp__st st st--{stl}" title="{stn}">{st}</span></a></li>'.format(
                id=e["id"], c=e["c"], b=e.get("b") or "none", w=thumb.width, h=thumb.height, n=html.escape(e["n"]),
                sci=html.escape(e.get("sci", "")), st=e["st"], stl=e["st"].lower(), stn=html.escape(e["stn"])))
    page = os.path.join(SITE, "animals", "index.html")
    text = open(page).read()
    text = re.sub(r"(<!-- cards -->).*?(<!-- /cards -->)", lambda m: m.group(1) + "\n" + "\n".join(cards) + "\n" + m.group(2),
                  text, flags=re.S)
    text = re.sub(r'data-total="\d+">\d+<', 'data-total="%d">%d<' % (len(entries), len(entries)), text)
    text = re.sub(r"(Zoonyland, a zoo management game for PC: |All )\d+( real and prehistoric| species in Zoonyland)",
                  lambda m: m.group(1) + str(len(entries)) + m.group(2), text)
    text = re.sub(r"<!-- total -->\d+<!-- /total -->", "<!-- total -->%d<!-- /total -->" % len(entries), text)
    open(page, "w").write(text)
    # The home page's count: the sticker, the counter and the guide's button.
    home = os.path.join(SITE, "index.html")
    n = len(entries)
    text = open(home).read()
    text = re.sub(r">\d+ species<", ">%d species<" % n, text)
    text = re.sub(r'data-count="\d+">\d+<(?=/span>\s*<span class="stat__label">species)', 'data-count="%d">%d<' % (n, n), text)
    text = re.sub(r"All \d+ species, with", "All %d species, with" % n, text)
    open(home, "w").write(text)


if __name__ == "__main__":
    main()
