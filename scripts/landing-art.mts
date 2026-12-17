// Run "node scripts/landing-art.mts" after changing the landing page artwork.
import { renderCovers } from "./share-art.mts";
import { chromium } from "playwright";
import path from "node:path";
import { pathToFileURL } from "node:url";

const landing = path.resolve(import.meta.dirname, "../landing");
const browser = await chromium.launch();
try {
  await renderCovers(browser);
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(landing, "index.html")).href);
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
