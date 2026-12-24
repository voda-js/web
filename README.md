<!-- (c) 2026 voda.dev, Sofia (BG) -->
# voda.dev

The website of voda, a JavaScript runtime with stackful coroutines. voda is
in alpha and not for production use.

Plain HTML, CSS and JavaScript. There is no build step and nothing is loaded
from other servers. To see it locally:

```bash
python3 -m http.server 8000
```

| File | What it is |
|------|------------|
| `*.html` | the pages; header and footer are repeated in each one |
| `assets/site.css`, `assets/site.js` | used by every page |
| `assets/water.js` | the moving water behind every page |
| `assets/flow.js` | the animation on the home page |
| `assets/how.js` | the interactive figures of "How it works" |
| `downloads/` | the Linux archives of the current version and their checksums, written by `build.sh install` of voda; Cloudflare takes files up to 25 MiB |
| `docs/` | the API documentation of the current version, written by `docs.sh`; do not edit it here |
| `docs.sh` | puts the `docs` folder of a voda package into the header and footer of `404.html`; `build.sh install` of voda runs it |
| `CNAME` | the domain, read by GitHub Pages |

GitHub Pages publishes the `main` branch. The fonts are under the SIL Open
Font License, see `assets/fonts`.
