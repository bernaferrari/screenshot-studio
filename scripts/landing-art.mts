// Run "node scripts/landing-art.mts" after changing the landing page artwork.
import { chromium } from "playwright";
import path from "node:path";
import { pathToFileURL } from "node:url";

const landing = path.resolve(import.meta.dirname, "../landing");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: "reduce",
  });
  // Render just the landing page hero locally, using the same typography and real cards.
  await page.goto(pathToFileURL(path.join(landing, "index.html")).href);
  await page.addStyleTag({ path: path.join(landing, "style.css") });
  await page.evaluate(() =>
    document.body.replaceChildren(document.querySelector(".hero")!),
  );
  await page.locator(".intro").evaluate((el) => {
    el.innerHTML =
      '<h1><img src="icon.svg" alt="">Screenshot Studio</h1><em>App Store &amp; Google Play screenshots</em>';
  });
  await page.addStyleTag({
    content: `
    .hero {height:100vh;border:0;background:linear-gradient(#fafaff 12%,#e4e7ff)}
    .hero:before {mask-image:linear-gradient(transparent, black 60%)}
    .intro {padding:60px 0 0}
    h1 {display:flex;align-items:center;justify-content:center;gap:22px;font:750 90px/1 system-ui;letter-spacing:-.065em}
    h1 img {width:90px;height:90px;filter:drop-shadow(0 8px 12px #4450cc33)}
    em {display:block;margin-top:15px;font-size:47px;letter-spacing:-.041em}
    .fan {width:1250px;margin:48px auto 0;position:relative;left:50%;transform:translateX(-50%)}
    .fan img {transition:none}
  `,
  });
  await page.evaluate(() =>
    Promise.all([...document.images].map((img) => img.decode())),
  );
  for (const [name, height] of [
    ["screenshot-studio", 630],
    ["screenshot-studio-x", 600],
  ] as const) {
    await page.setViewportSize({ width: 1200, height });
    await page.screenshot({
      path: path.join(landing, "images", name + ".jpg"),
      quality: 91,
    });
  }
  for (const size of [48, 180, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<!doctype html><style>body{margin:0}img{display:block;width:100%}</style><img src="${pathToFileURL(path.join(landing, "icon.svg")).href}">`,
    );
    await page
      .locator("img")
      .evaluate((img) => (img as HTMLImageElement).decode());
    await page.screenshot({
      path: path.join(landing, "icon-" + size + ".png"),
      omitBackground: true,
    });
  }
} finally {
  await browser.close();
}
