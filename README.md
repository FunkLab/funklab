# FUNKLAB · funklabtlv.com

A welcome page for FUNKLAB, Dikla & Idan's DJ duo from Tel Aviv, while the full site is being built.

- `index.html`: the page, in Hebrew and English. The visitor's language is chosen from the device, and the button at the top switches it.
- `css/welcome.css`, `js/welcome.js`: the look, and the language button.
- `js/ball.js`: the mirror ball, drawn on a canvas. Tapping it turns on soft party lights for a few seconds.
- `js/lang.js`: sets the language before the page is drawn.
- `vercel.json`: security headers. Only the site's own files may load: no outside fonts, trackers or cookies.

Vercel publishes every push to `main`.
