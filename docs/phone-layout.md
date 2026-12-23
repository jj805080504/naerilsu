# Mobile Layout & First-Screen Verification (`docs/phone-layout.md`)

Verified on production build (`next start`) across 6 mobile viewport widths (`320 / 360 / 375 / 390 / 412 / 430 × 812`) with `0` console errors and `0` page errors.

## 1. 6-Width Horizontal Overflow Audit (`scrollWidth <= innerWidth`)

| Viewport Width | `innerWidth` | `scrollWidth` | `overflowPx` | Result |
|---:|---:|---:|---:|---|
| `320px` (iPhone SE 1st) | 320 | 320 | **0** | PASS |
| `360px` (Galaxy S series) | 360 | 360 | **0** | PASS |
| `375px` (iPhone SE / mini) | 375 | 375 | **0** | PASS |
| `390px` (iPhone 14/15/16) | 390 | 390 | **0** | PASS |
| `412px` (Pixel / Galaxy Ultra) | 412 | 412 | **0** | PASS |
| `430px` (iPhone Pro Max) | 430 | 430 | **0** | PASS |

## 2. `375 × 812` First-Screen Coordinates (`scrollY = 0`, after 1.6s auto-play settle)

| Element | `top (y)` | `height` | `bottom` | Fits inside `812px`? |
|---|---:|---:|---:|---|
| `.site-header` | `0px` | `45px` | `45px` | Yes (single-row nav) |
| `.hero-compact` | `53px` | `61px` | `114px` | Yes |
| `.asphalt-frame` (Interactive Door SVG + Toolbar) | `120px` | `294px` | `414px` | Yes |
| `.verdict-strip` (`39cm에서 쿵 · 5cm 모자라요`) | `422px` | `118px` | `540px` | Yes |
| `.madlibs-box` (1-sentence input + 230/250/260 chips) | `548px` | `189px` | **`737px`** | **Yes (75px margin!)** |

## 3. Screenshots

- `375×812` First Screen: [`docs/screenshots/mobile-375-home.png`](./screenshots/mobile-375-home.png)
- `320×812` Smallest Width: [`docs/screenshots/mobile-320-home.png`](./screenshots/mobile-320-home.png)
- `375×812` API Error Fallback (`/?state=error`): [`docs/screenshots/mobile-375-error.png`](./screenshots/mobile-375-error.png)
- `1280×720` Windshield Test-Drive Note (`/note`): [`docs/screenshots/desktop-note.png`](./screenshots/desktop-note.png)
