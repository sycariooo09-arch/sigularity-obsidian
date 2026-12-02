const { chromium } = require("playwright"); const path = require("path");
const out = process.argv[2] || "/tmp";
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const fails = []; const check = (c, m) => { if (!c) fails.push(m); console.log((c ? "PASS " : "FAIL ") + m); };
  for (const [name, vp] of [["ipad", { width: 1366, height: 1024 }], ["phone", { width: 390, height: 844 }]]) {
    const p = await b.newPage({ viewport: vp });
    const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); p.on("pageerror", (e) => errs.push(String(e)));
    await p.goto("file://" + path.resolve("proto/dist/test.html"));
    // simulate Obsidian's global button styling
    await p.addStyleTag({ content: "button:not(.clickable-icon){background:#555 !important;box-shadow:0 0 0 1px #999;padding:20px}" });
    await p.waitForTimeout(2500);
    check(await p.evaluate(() => { const c = getComputedStyle(document.querySelector(".u-origin-core")); return c.backgroundColor === "rgba(0, 0, 0, 0)" && c.boxShadow === "none"; }), `${name}: origin core has no grey circle`);
    check(await p.evaluate(() => document.querySelectorAll(".u-root button").length === 0), `${name}: no real <button>s for Obsidian to restyle`);
    await p.screenshot({ path: `${out}/${name}-1-origin.png` });
    await p.click(".u-origin-core");
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${out}/${name}-2-plunge.png` });
    await p.waitForTimeout(5200);
    check(await p.evaluate(() => document.querySelector(".u-root").classList.contains("u-in-mind")), `${name}: entered the mind`);
    await p.screenshot({ path: `${out}/${name}-3-mind.png` });
    await p.click(".u-atom-label.u-atom-crypto", { force: true });
    await p.waitForTimeout(2200);
    check(await p.evaluate(() => document.querySelector(".u-h").textContent === "Crypto"), `${name}: atom focus shows Crypto panel`);
    await p.screenshot({ path: `${out}/${name}-4-atom.png` });
    await p.click(".u-panel-body .u-row");
    await p.waitForTimeout(2000);
    const title = await p.evaluate(() => document.querySelector(".u-h").textContent);
    check(await p.evaluate(() => /Links to/.test(document.querySelector(".u-panel-body").textContent)), `${name}: note panel opened (${title})`);
    await p.screenshot({ path: `${out}/${name}-5-note.png` });
    if (name === "ipad") {
      await p.fill("#u-search", "work");
      await p.waitForTimeout(200);
      check(await p.evaluate(() => document.querySelectorAll(".u-results .u-row").length > 0), "search finds notes");
      await p.keyboard.press("Enter");
      await p.waitForTimeout(1600);
      check(await p.evaluate(() => /Work/.test(document.querySelector(".u-h").textContent)), "search result flies to note");
      await p.click("[aria-label='Quick capture']");
      await p.fill("#u-capture", "Research Solana validators");
      await p.keyboard.press("Enter");
      await p.waitForTimeout(700);
      await p.screenshot({ path: `${out}/${name}-6-birth.png` });
      check(await p.evaluate(() => /Research Solana validators/.test(document.querySelector(".u-panel-body").textContent)), "captured thought appears in The Beginning");
      await p.keyboard.press("Control+k");
      await p.waitForTimeout(200);
      check(await p.evaluate(() => document.querySelectorAll(".u-cmds .u-row").length >= 8), "command palette opens");
      await p.keyboard.press("Escape");
      // drag + zoom don't throw
      await p.mouse.move(600, 500); await p.mouse.down(); await p.mouse.move(800, 560, { steps: 8 }); await p.mouse.up();
      await p.mouse.wheel(0, -400);
      await p.waitForTimeout(400);
      await p.click(".u-dock-origin");
      await p.waitForTimeout(1500);
      check(await p.evaluate(() => !document.querySelector(".u-root").classList.contains("u-in-mind")), "returns to The Origin");
    }
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scroll`);
    check(errs.length === 0, `${name}: no errors ${errs.join(" | ").slice(0, 300)}`);
    await p.close();
  }
  await b.close();
  console.log(fails.length ? `${fails.length} FAILED` : "ALL PASSED"); process.exit(fails.length ? 1 : 0);
})();
