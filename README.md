# zoonyland.com

The website for Zoonyland, a zoo game for PC. Plain HTML and CSS, no build step, served by GitHub Pages
with the custom domain in `CNAME`.

- `index.html`, `styles.css`, `main.js`: the page. Colours and fonts follow the game's HUD
  (`hud.uss` in the game repo): ink `#3b2f2a`, cream `#fff8ea`, green `#3fa866`, Baloo 2 and Nunito.
- `img/`: screenshots from the game in development, as WebP (`cwebp -q 80 -resize 1280 0`), the clips'
  posters, and `og.jpg`, the 1200x630 picture shown when the link is shared.
- `media/`: five-second gameplay loops (H.264, 1280x720), recorded from the built game with
  `-burst 180,0 -capturefps 30` plus a show flag (`-wildshow drink -showrun`, `-refugeshow ride -showrun`,
  `-aviaryshow birds -aviaryfly 1 -aviarywatch scarlet_macaw:7:12`, `-poolshow reef -aviarywatch
  scalloped_hammerhead:6:8`, `-shoalshow tank`, ...). The first second is cross-faded over the end so each loops
  without a jump. Videos load only when near the screen and play only while visible.
- Motion: GSAP 3.12.5 and ScrollTrigger from cdnjs. The page is complete without them; with
  `prefers-reduced-motion` nothing moves and videos stay on their posters.
- The prehistoric section shows a placeholder until there is footage of the dinosaurs.
- `404.html`: shown for any missing page; it uses root paths (`/styles.css`) because it is served at any URL.
- `animals/`: the field guide, a card for every species and a page for each (opened in place, linked as
  `animals/#lion`). `animals.css` and `animals.js` are its own; it also loads `../styles.css`. The cards are written
  into `index.html` by the generator, so the list reads without JavaScript; `data.json` holds the rest.
- `herd.js` (both pages): the Animals button in the header and Meet the animals on the home page, whose windows change
  animal every few seconds, and the way into the guide. A link marked `data-herd` sends a dust cloud across the page with a herd running behind it; the
  guide's head script covers the page from its first paint and `herd.js` runs the herd off it, the dust uncovering the
  guide. With `prefers-reduced-motion` the links just go.
- `img/animals/`: the guide's pictures, drawn by the game: `<id>.webp` for the cards, `big/<id>[_form].webp` for the
  pages (female, young and named colour forms where they differ), `range/<id>.webp` for the range maps (laid over
  `earth.webp`), and `keeper.webp` for the size comparisons.

When only the animals' facts change (care sheets, the Tree of Life, descriptions), the pictures can stay:

    python3 tools/animals.py ~/Documents/repos/animal-world     # keeps the pictures and ranges in data.json

The care sheets and the Tree of Life are worded as the game words them: `tools/animals.py` follows `ZooSim.Care.cs`
(company, breeding) and `ZooSim.TreeOfLife.cs` (each family in the order its species open), and reads the class, order
and family names from `Taxonomy.cs` and `Taxonomy.Families.cs`. If those rules change in the game, change them here too.

To redraw the guide after the animals change: build the game (`tools/shot.sh` builds it), then

    AnimalWorld/Builds/Mac/AnimalWorld.app/Contents/MacOS/AnimalWorld -screen-fullscreen 0 -portraits /tmp/portraits
    python3 tools/animals.py ~/Documents/repos/animal-world /tmp/portraits     # needs Pillow

The first is the game's `-portraits` flag (`ZooGame.Portraits.cs`): every species on the encyclopedia's stage, drawn over
black and over white and cut out from the difference, plus each range lit on the globe's map. It takes about a minute.
The second writes `animals/data.json`, the cards and the WebP pictures, and the species count on both pages. A picture
that looks the same as the one already there is kept, so a redraw changes only the animals whose looks changed. Hybrids
and legends are left out: the game keeps them for players to find.

To preview: `python3 -m http.server 8765` here, then open http://localhost:8765.

DNS at GoDaddy: four `A` records on `@` to GitHub Pages (185.199.108.153, .109, .110, .111) and a `CNAME`
on `www` to `codyweis.github.io`.
