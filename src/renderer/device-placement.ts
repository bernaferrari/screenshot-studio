import type {DevicePlacement} from '../core/types';

// Themes can reparent a device into a panel. Keep the editor and export in the
// same canvas coordinates even when CSS positions the frame relative to that panel.
function parentOrigin(node: HTMLElement) {
  let x = 0, y = 0;
  for (let p = node.offsetParent as HTMLElement | null; p && !p.matches('main.campaign'); p = p.offsetParent as HTMLElement | null) {
    x += p.offsetLeft + p.clientLeft;
    y += p.offsetTop + p.clientTop;
  }
  return {x, y};
}

export function measurePlacement(node: HTMLElement, width: number, height: number): DevicePlacement {
  const {x, y} = parentOrigin(node);
  const percent = (n: number, total: number) => Math.round(1000 * n / total) / 10;
  return {left: percent(x + node.offsetLeft, width), top: percent(y + node.offsetTop, height), width: percent(node.offsetWidth, width)};
}

export function placeDevice(node: HTMLElement, position: DevicePlacement, width: number, height: number) {
  const {x, y} = parentOrigin(node);
  Object.assign(node.style, {
    left: (position.left * width / 100 - x) + 'px', top: (position.top * height / 100 - y) + 'px',
    width: (position.width * width / 100) + 'px', right: 'auto', bottom: 'auto',
  });
}
