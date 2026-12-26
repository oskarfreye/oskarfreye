# Profile images

The profile loads these files from this repository, not from a remote image service.

## Change something

`README.md` and most images are generated. Edit `profile.json`, then run:

```sh
node scripts/render.mjs
```

| To change | Edit in `profile.json` |
| :--- | :--- |
| A pin | `left` (open source) or `right` (products). `short`, and `phone` for a long name, are used on phones. `does` is the sentence in the list under the chip, and `site` adds a website link there. |
| A mark on the wire | `events`. A label that would touch its neighbor is left out; its dot stays. |
| A row of the table | `specs`. `{downloads}` is filled in from `live.json`. |

The script stops with an error if a text is too long for its place. Keep both sides of the chip at the same number of pins.

## Numbers

`.github/workflows/refresh.yml` runs every night. `scripts/refresh.mjs` fetches the contributions and the npm downloads into `live.json`, then the images are drawn again. If a source fails, its last good number stays. To run it by hand:

```sh
GITHUB_TOKEN=$(gh auth token) node scripts/refresh.mjs && node scripts/render.mjs
```

## Files

| Files | What they are |
| :--- | :--- |
| `bridge.webp`, `bridge-phone.webp` | Seven seconds of the live scene at https://freye.tech/portfolio/?view=3d, recorded on 2026-12-26. The end is blended into the start, and everything that does not move is frozen to keep the files small. |
| `bridge-still.webp`, `bridge-phone-still.webp` | The first frame, for visitors who prefer reduced motion. |
| `signal.svg`, `signal-phone.svg` | The year as one wire, with a pulse running along it. `signal.svg#still` hides the pulse, for visitors who prefer reduced motion. |
| `pinout/dark`, `pinout/light`, `pinout/phone` | The chip, cut into one image per pin so that each pin can be a link. |
| `type/` | Letters of [Geist](https://github.com/vercel/geist-font) and [Azeret Mono](https://github.com/displaay/azeret) as outlines, made by `scripts/extract-type.mjs`. Both fonts are under the SIL Open Font License, see `type/OFL.txt`. |
| `projects.webp` | Website previews from the earlier profile. Not used at the moment. |

## Two GitHub rules to keep

- Never put a width and a color scheme into the same `media` query. For visitors with a fixed dark or light theme, GitHub rewrites every source that mentions a color scheme, and the width is lost. That is why the phone images look the same in both schemes.
- Leave no space or line break between the left and the right image of a pin row, or the chip falls apart.
