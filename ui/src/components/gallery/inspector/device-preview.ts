import type { DevicePlacement, Profile } from "../../../../../src/core/types";
import {
  measurePlacement,
  placeDevice,
} from "../../../../../src/renderer/device-placement";

/** Move an existing render while editing. The renderer redraws the final pose
 * on commit. Keep the exact theme styles to restore on cancel or rapid undo. */
export function measurePreview(node: HTMLElement, { width, height }: Profile) {
  const box = measurePlacement(node, width, height);
  const canvas = node.ownerDocument.querySelector<HTMLCanvasElement>(
    `canvas[data-device-canvas-index="${node.dataset.deviceIndex}"]`,
  );
  if (canvas) {
    // Hit-test the invisible front in paint order even when WebGL drew the device.
    Object.assign(node.style, {
      visibility: "visible",
      opacity: "0",
      pointerEvents: "auto",
    });
    canvas.style.transformOrigin = `${box.left}% ${box.top}%`;
  }
  const initialStyle = node.style.cssText;
  let moved = false;
  function preview(next?: DevicePlacement) {
    if (!next) {
      if (!moved) return;
      node.style.cssText = initialStyle;
      if (canvas) canvas.style.transform = "";
      moved = false;
      return;
    }
    moved = true;
    placeDevice(node, next, width, height);
    if (!canvas) return;
    // A 3D drawing spans the entire card, so translations use canvas percentages.
    const dx = next.left - box.left;
    const dy = next.top - box.top;
    const scale = next.width / box.width;
    canvas.style.transform = `translate(${dx}%, ${dy}%) scale(${scale})`;
  }
  return {
    box,
    preview,
    ratio: node.offsetHeight / Math.max(1, node.offsetWidth),
    image: node.querySelector<HTMLImageElement>("img[data-app-capture]")?.src,
    transform:
      node.ownerDocument.defaultView?.getComputedStyle(node).transform ??
      "none",
  };
}
