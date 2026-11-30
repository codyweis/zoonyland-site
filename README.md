# zoonyland.com

The website for Zoonyland, a zoo game for PC. Plain HTML and CSS, no build step, served by GitHub Pages
with the custom domain in `CNAME`.

- `index.html`, `styles.css`, `main.js`: the page. Colours and fonts follow the game's HUD
  (`hud.uss` in the game repo): ink `#3b2f2a`, cream `#fff8ea`, green `#3fa866`, Baloo 2 and Nunito.
- `img/`: screenshots from the game in development, as WebP (`cwebp -q 80 -resize 1280 0`), and
  `og.jpg`, the 1200x630 picture shown when the link is shared.
- `404.html`: shown for any missing page; it uses root paths (`/styles.css`) because it is served at any URL.

To preview: `python3 -m http.server 8765` here, then open http://localhost:8765.

DNS at GoDaddy: four `A` records on `@` to GitHub Pages (185.199.108.153, .109, .110, .111) and a `CNAME`
on `www` to `codyweis.github.io`.
