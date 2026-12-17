// Use the landing page's actual card order, artwork, logo and theme tokens.
// The README uses 2x assets. Social previews are rendered at their native size.
import type { Browser } from "playwright";
import path from "node:path";
import { pathToFileURL } from "node:url";

const landing = path.resolve(import.meta.dirname, "../landing");

export async function renderCovers(browser: Browser) {
  for (const theme of ["light", "dark"] as const) {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 600 },
      colorScheme: theme,
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    });
    try {
      await page.goto(pathToFileURL(path.join(landing, "index.html")).href);
      await page.addStyleTag({ path: path.join(landing, "style.css") });
      await page.evaluate(() => {
        document.body.replaceChildren(document.querySelector(".hero")!);
        document.querySelector(".intro")!.innerHTML =
          '<h1><img src="icon.svg" alt="">Screenshot Studio</h1><em>App Store &amp; Google Play screenshots</em>';
      });
      await page.addStyleTag({
        content: `
          .hero {height:100vh; border:0}
          .hero:before {display:none}
          .intro {padding:54px 0 0}
          h1 {display:flex; align-items:center; justify-content:center; gap:20px;
              font:720 86px/1.1 system-ui; letter-spacing:-.045em}
          h1 img {width:82px; height:82px}
          em {display:block; margin-top:12px; font-size:46px; letter-spacing:-.032em}
          .fan {width:1100px; margin:50px auto 0; gap:16px}
          .fan img {margin:0; width:210px; transition:none; transform-origin:50% 45%}
          .fan img:first-child {--turn:-8deg; --lift:16%}
          .fan img:last-child {--turn:8deg; --lift:16%}
          .fan img:nth-child(2) {--turn:-4deg}
          .fan img:nth-child(4) {--turn:4deg}
        `,
      });
      await page.evaluate(() =>
        Promise.all([...document.images].map((img) => img.decode())),
      );
      const capture = async (
        file: string,
        height: number,
        scale: "device" | "css" = "css",
      ) => {
        await page.setViewportSize({ width: 1200, height });
        await page.screenshot({
          path: path.resolve(landing, file),
          quality: 93,
          scale,
        });
      };
      await capture(
        theme === "dark"
          ? "../docs/images/hero-dark.jpg"
          : "../docs/images/hero.jpg",
        600,
        "device",
      );
      if (theme === "light") {
        await capture("images/screenshot-studio-x.jpg", 600);
        await capture("images/screenshot-studio.jpg", 630);
      }
    } finally {
      await page.close();
    }
  }
}
