import fs from 'node:fs';
import path from 'node:path';
import type {Browser} from 'playwright';
import {sheetFormat} from './outputs';

/** Draw a row of equal-sized cards and save it in the format named by its output file. */
export async function writeImageRow(browser: Browser, output: string, cards: {src: string; label: string}[],
  width: number, height: number, quality: number): Promise<Buffer> {
  const page = await browser.newPage({viewport: {width: width * cards.length, height}});
  try {
    await page.evaluate(async ({cards, width, height}) => {
      document.body.style.cssText = 'margin:0;display:flex';
      await Promise.all(cards.map(async ({src, label}) => {
        const image = document.createElement('img');
        image.width = width;
        image.height = height;
        image.src = src;
        document.body.append(image);
        try { await image.decode(); }
        catch { throw new Error(`Could not decode ${label}. Check the source image and export again.`); }
      }));
    }, {cards, width, height});
    fs.mkdirSync(path.dirname(output), {recursive: true});
    const format = sheetFormat(output) === 'png' ? {type: 'png' as const} : {type: 'jpeg' as const, quality};
    return await page.screenshot({path: output, ...format});
  } catch (error) {
    throw new Error(`Could not write ${output}: ${(error as Error).message}`, {cause: error});
  } finally {
    await page.close();
  }
}
