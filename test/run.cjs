const { chromium } = require("playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const url = "file://" + path.resolve(__dirname, "index.html");
  const fails = [];
  const check = (c, m) => { if (!c) fails.push(m); console.log((c ? "PASS " : "FAIL ") + m); };

  for (const [name, vp, q] of [["ipad-landscape", { width: 1366, height: 1024 }, ""], ["ipad-portrait", { width: 1024, height: 1366 }, ""], ["phone", { width: 390, height: 844 }, ""], ["reduced", { width: 1366, height: 1024 }, "?reduced"]]) {
    const p = await b.newPage({ viewport: vp });
    const errs = [];
    p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    p.on("pageerror", (e) => errs.push(String(e)));
    await p.goto(url + q);
    await p.waitForTimeout(1500);
    check(errs.length === 0, `${name}: no console errors ${errs.join(" | ")}`);
    const renderer = await p.evaluate(() => [...document.querySelectorAll(".sg-stat-n")][2]?.textContent);
    check(renderer === "GL", `${name}: WebGL shader compiled (renderer=${renderer})`);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    check(sw, `${name}: no horizontal overflow`);
    // planets inside viewport
    const inside = await p.evaluate(() => [...document.querySelectorAll(".sg-planet-wrap")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -5 && r.right <= innerWidth + 5 && r.top >= 60 && r.bottom <= innerHeight + 5; }));
    check(inside, `${name}: all planets on screen`);
    await p.screenshot({ path: path.join(__dirname, `${name}.png`) });

    if (name === "ipad-landscape") {
      await p.click(".sg-p-gym", { force: true });
      await p.waitForTimeout(1700);
      let log = await p.evaluate(() => window.__log.slice());
      check(log.includes("nav:gym"), "planet click navigates to gym");
      await p.click(".sg-core-hit", { force: true });
      await p.waitForTimeout(2000);
      log = await p.evaluate(() => window.__log.slice());
      check(log.includes("nav:core"), "black hole click enters The Core");
      await p.click("button[aria-label='Toggle sidebar']");
      await p.waitForTimeout(500);
      await p.click(".sg-nav:has-text('Mission Control')");
      log = await p.evaluate(() => window.__log.slice());
      check(log.includes("nav:mission"), "sidebar navigates to Mission Control");
      await p.click("button[aria-label='Quick capture']");
      await p.fill(".sg-capture-input", "buy creatine");
      await p.keyboard.press("Enter");
      await p.waitForTimeout(200);
      log = await p.evaluate(() => window.__log.slice());
      check(log.includes("capture:buy creatine"), "quick capture saves");
      await p.click(".sg-search");
      await p.click("button[aria-label='Command palette']");
      log = await p.evaluate(() => window.__log.slice());
      check(log.includes("search") && log.includes("palette"), "search + palette buttons work");
      await p.click("button[aria-label='Toggle widgets']");
      await p.waitForTimeout(600);
      await p.screenshot({ path: path.join(__dirname, `widgets.png`) });
      await p.click(".sg-recent");
      log = await p.evaluate(() => window.__log.slice());
      check(log.includes("open:a.md"), "recent activity opens note");
      // sidebar screenshot
      await p.click("button[aria-label='Toggle sidebar']");
      await p.waitForTimeout(600);
      await p.screenshot({ path: path.join(__dirname, `sidebar.png`) });
      await p.evaluate(() => window.__home.destroy());
      check(await p.evaluate(() => !document.querySelector(".sg-root")), "destroy cleans up");
    }
    await p.close();
  }
  await b.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL PASSED");
  process.exit(fails.length ? 1 : 0);
})();
