// Run with Node's test runner and Playwright on the module path; see README.md.
// At a narrow window, Sync's two pickers (how often it syncs by itself, and
// whether this computer follows the server) ran past the window: their last
// options were clipped (yetone/magpie#8743). They now wrap under the row's
// name when the row can't hold them, and stay beside the name at 600px.
// In English and German, Chromium and WebKit. The API is faked.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");
const { openPart } = require("./reader.cjs");
const { strings } = require("./strings.cjs");

const assets = path.resolve(__dirname, "../assets");
const { I18N } = strings();
const tr = (lang, k, vars = {}) => {
  const s = lang === "en" ? k : I18N[lang][k];
  assert.equal(typeof s, "string", `${lang} has ${JSON.stringify(k)}`);
  return s.replace(/\{(\w+)\}/g, (_, v) => vars[v]);
};

const sync = {
  on: true, kind: "webdav", url: "https://dav.example.invalid/dav/", user: "me",
  passwordSet: true, passphraseSet: true, keys: true, agents: true, library: true,
  last: new Date(Date.now() - 60000).toISOString(),
};

function serve(lang) {
  const settings = {
    theme: "light", lang, tray: "panel", version: "test", dir: "/tmp/magpie",
    gateway: "http://127.0.0.1:3425", visionModels: [], imageGenModels: [],
    fx: { rate: 7.2, stale: false },
  };
  return async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const json = (data) => route.fulfill({ json: data });
    if (pathname === "/boot.js") return route.fulfill({ contentType: "text/javascript", body: `window.bootPrefs = {lang:"${lang}",theme:"light",web:false};` });
    if (pathname === "/wails/runtime.js") return route.fulfill({ contentType: "text/javascript", body: "export const Window = {};" });
    if (pathname === "/api/state") return json({ agents: [], profiles: [], settings });
    if (pathname === "/api/settings") return json(settings);
    if (pathname === "/api/usage/quotas") return json([]);
    if (pathname === "/api/groups") return json({ groups: [], models: [] });
    if (pathname === "/api/plugins") return json({ plugins: [] });
    if (pathname === "/api/davsync") return json(sync);
    if (pathname.startsWith("/api/")) return json({});
    const file = path.join(assets, pathname === "/" ? "index.html" : pathname);
    const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" }[path.extname(file)];
    return route.fulfill({ body: await fs.readFile(file), contentType });
  };
}

for (const engine of (process.env.BROWSER ? [process.env.BROWSER] : ["chromium", "webkit"])) {
  for (const width of [420, 440, 600]) {
    for (const lang of ["en", "de"]) {
      const w = (k) => tr(lang, k);
      test(`${engine} ${width}px ${lang}: Sync's pickers fit, wrapping under their names when needed`, async () => {
        const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ channel: "chromium" }));
        const page = await (await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: "reduce" })).newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.route("**/*", serve(lang));
        page.setDefaultTimeout(5000);
        page.setDefaultNavigationTimeout(60000);
        try {
          await page.goto("http://magpie.test/?mode=window");
          await page.locator("#prefs").click();
          await openPart(page, "sync");
          const list = page.locator("#syncList");
          await list.locator(".segs").first().waitFor({ state: "visible" });
          const exact = (s) => new RegExp("^" + s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$");
          for (const name of ["Sync by itself", "This computer"]) {
            const row = list.locator(".row.pref").filter({ has: page.locator(".name", { hasText: exact(w(name)) }) });
            const picker = row.locator(".segs");
            const nameBox = await row.locator(".name").boundingBox();
            const box = await picker.boundingBox();
            assert.ok(box, `${w(name)} has no picker`);
            assert.ok(box.x + box.width <= width + 0.5, `${w(name)} picker ends at ${box.x + box.width}px in a ${width}px window`);
            if (width === 420) assert.ok(box.y >= nameBox.y + nameBox.height, `${w(name)} picker did not wrap under its name at 420px`);
            if (width === 600) assert.ok(box.x >= nameBox.x + nameBox.width, `${w(name)} picker left its name at 600px`);
          }
          assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), "the page scrolls sideways");
        } finally {
          assert.deepEqual(errors, []);
          await browser.close();
        }
      });
    }
  }
}
