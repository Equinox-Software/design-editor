// A picture in memory that shapes are drawn into, pixel by pixel.

import type { Rgba } from "./raster-color.ts";
import type { IconPicture } from "./raster-icon.ts";

interface ClipRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

function insideRounded(px: number, py: number, x: number, y: number, w: number, h: number, rx: number): boolean {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const r = Math.max(0, Math.min(rx, w / 2, h / 2));
  if (r <= 0) return true;
  const dx = px < x + r ? x + r - px : px > x + w - r ? px - (x + w - r) : 0;
  const dy = py < y + r ? y + r - py : py > y + h - r ? py - (y + h - r) : 0;
  return dx * dx + dy * dy <= r * r;
}

function insideEllipse(px: number, py: number, cx: number, cy: number, rx: number, ry: number): boolean {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

export class RasterCanvas {
  readonly data: Uint8ClampedArray;
  private readonly clips: ClipRect[] = [];

  constructor(
    readonly width: number,
    readonly height: number,
    background: Rgba,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      this.data[index * 4] = background[0];
      this.data[index * 4 + 1] = background[1];
      this.data[index * 4 + 2] = background[2];
      this.data[index * 4 + 3] = background[3];
    }
  }

  pushClip(rect: ClipRect): void {
    this.clips.push(rect);
  }

  popClip(): void {
    this.clips.pop();
  }

  private clipped(px: number, py: number): boolean {
    for (const clip of this.clips) {
      if (!insideRounded(px, py, clip.x, clip.y, clip.w, clip.h, clip.rx)) return false;
    }
    return true;
  }

  private blend(ix: number, iy: number, color: Rgba, coverage: number): void {
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    if (coverage <= 0) return;
    const px = ix + 0.5;
    const py = iy + 0.5;
    if (!this.clipped(px, py)) return;
    const sourceAlpha = (color[3] / 255) * Math.max(0, Math.min(1, coverage));
    if (sourceAlpha <= 0) return;
    const offset = (iy * this.width + ix) * 4;
    const destAlpha = this.data[offset + 3] / 255;
    const outAlpha = sourceAlpha + destAlpha * (1 - sourceAlpha);
    if (outAlpha <= 0) return;
    for (let channel = 0; channel < 3; channel += 1) {
      const src = color[channel];
      const dst = this.data[offset + channel];
      this.data[offset + channel] = Math.round((src * sourceAlpha + dst * destAlpha * (1 - sourceAlpha)) / outAlpha);
    }
    this.data[offset + 3] = Math.round(outAlpha * 255);
  }

  drawPicture(picture: IconPicture, alpha: number): void {
    const { x, y, width, height, pixels } = picture;
    for (let row = 0; row < height; row += 1) {
      for (let column = 0; column < width; column += 1) {
        const offset = (row * width + column) * 4;
        const coverage = pixels[offset + 3];
        if (coverage <= 0) continue;
        const color: Rgba = [pixels[offset] / coverage, pixels[offset + 1] / coverage, pixels[offset + 2] / coverage, 255];
        this.blend(x + column, y + row, color, coverage * alpha);
      }
    }
  }

  fillRect(x: number, y: number, w: number, h: number, color: Rgba, alpha = 1): void {
    if (w <= 0 || h <= 0 || alpha <= 0 || color[3] === 0) return;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let iy = y0; iy < y1; iy += 1) {
      const overlapY = Math.min(y + h, iy + 1) - Math.max(y, iy);
      if (overlapY <= 0) continue;
      for (let ix = x0; ix < x1; ix += 1) {
        const overlapX = Math.min(x + w, ix + 1) - Math.max(x, ix);
        if (overlapX <= 0) continue;
        this.blend(ix, iy, color, alpha * overlapX * overlapY);
      }
    }
  }

  fillRoundedRect(x: number, y: number, w: number, h: number, rx: number, color: Rgba, alpha = 1): void {
    if (w <= 0 || h <= 0) return;
    this.paint(x, y, x + w, y + h, color, alpha, (px, py) => insideRounded(px, py, x, y, w, h, rx));
  }

  strokeRoundedRect(x: number, y: number, w: number, h: number, rx: number, width: number, color: Rgba, alpha = 1): void {
    if (w <= 0 || h <= 0 || width <= 0) return;
    const innerW = w - width * 2;
    const innerH = h - width * 2;
    const innerR = Math.max(0, rx - width);
    const isHollow = innerW > 0 && innerH > 0;
    this.paint(
      x,
      y,
      x + w,
      y + h,
      color,
      alpha,
      (px, py) => insideRounded(px, py, x, y, w, h, rx) && !(isHollow && insideRounded(px, py, x + width, y + width, innerW, innerH, innerR)),
    );
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: Rgba, alpha = 1): void {
    if (rx <= 0 || ry <= 0) return;
    this.paint(cx - rx, cy - ry, cx + rx, cy + ry, color, alpha, (px, py) => insideEllipse(px, py, cx, cy, rx, ry));
  }

  strokeEllipse(cx: number, cy: number, rx: number, ry: number, width: number, color: Rgba, alpha = 1): void {
    if (rx <= 0 || ry <= 0 || width <= 0) return;
    const innerRx = rx - width;
    const innerRy = ry - width;
    const isHollow = innerRx > 0 && innerRy > 0;
    this.paint(
      cx - rx,
      cy - ry,
      cx + rx,
      cy + ry,
      color,
      alpha,
      (px, py) => insideEllipse(px, py, cx, cy, rx, ry) && !(isHollow && insideEllipse(px, py, cx, cy, innerRx, innerRy)),
    );
  }

  /** Colors the pixels between four edges whose middle is inside a shape. */
  private paint(left: number, top: number, right: number, bottom: number, color: Rgba, alpha: number, isInside: (px: number, py: number) => boolean): void {
    if (alpha <= 0 || color[3] === 0) return;
    const x0 = Math.max(0, Math.floor(left));
    const y0 = Math.max(0, Math.floor(top));
    const x1 = Math.min(this.width, Math.ceil(right));
    const y1 = Math.min(this.height, Math.ceil(bottom));
    for (let iy = y0; iy < y1; iy += 1) {
      for (let ix = x0; ix < x1; ix += 1) {
        if (isInside(ix + 0.5, iy + 0.5)) this.blend(ix, iy, color, alpha);
      }
    }
  }
}
