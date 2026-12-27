import { decodeJpeg, encodeJpeg } from "@jimp/jpeg-js";
import { decode as decodePng, readHeader } from "@jimp/pngjs";
import type { Region } from "./Rectangle.js";

export interface EncodedTile {
  url: string;
  image: Buffer;
}

interface RGBAImage {
  width: number;
  height: number;
  data: Uint8Array;
}

const jpegSignature = Buffer.from([0xff, 0xd8, 0xff]);
const pngSignature = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function hasSignature(image: Buffer, signature: Buffer): boolean {
  return signature.equals(image.subarray(0, signature.length));
}

/**
 * The content selects the decoder. `Content-Type` is not used, because the
 * sender controls it.
 *
 * @throws If the image is not JPEG or PNG, or has more pixels than `maxPixels`
 */
function decodeTile({ url, image }: EncodedTile, maxPixels: number): RGBAImage {
  if (hasSignature(image, jpegSignature)) {
    return decodeJpeg(image, { maxResolutionInMP: maxPixels / 1_000_000 });
  }
  if (hasSignature(image, pngSignature)) {
    const { width, height } = readHeader(image);
    if (width * height > maxPixels) {
      throw new Error(
        `The tile ${url} has ${width} * ${height} pixels, the limit is ${maxPixels} pixels`,
      );
    }
    return decodePng(image);
  }
  throw new Error(`The tile ${url} is not a JPEG or PNG image`);
}

/**
 * Draw a tile on an opaque canvas. Pixels outside the canvas are skipped.
 */
function drawTile(
  canvas: RGBAImage,
  tile: RGBAImage,
  left: number,
  top: number,
): void {
  const startX = Math.max(0, -left);
  const endX = Math.min(tile.width, canvas.width - left);
  const startY = Math.max(0, -top);
  const endY = Math.min(tile.height, canvas.height - top);

  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const from = (y * tile.width + x) * 4;
      const to = ((top + y) * canvas.width + left + x) * 4;
      const alpha = tile.data[from + 3] / 255;
      for (let channel = 0; channel < 3; channel++) {
        canvas.data[to + channel] = Math.round(
          tile.data[from + channel] * alpha +
            canvas.data[to + channel] * (1 - alpha),
        );
      }
    }
  }
}

/**
 * Join tiles into a JPEG image of the extracted region, on a black background
 *
 * @param tiles - Tiles in row-major order
 * @param columns - Number of tiles in a row
 */
export function joinTiles(
  tiles: EncodedTile[],
  columns: number,
  tileSize: number,
  extract: Region,
): Uint8Array {
  const canvas: RGBAImage = {
    width: extract.width,
    height: extract.height,
    data: new Uint8Array(extract.width * extract.height * 4),
  };
  for (let i = 3; i < canvas.data.length; i += 4) {
    canvas.data[i] = 255;
  }

  tiles.forEach((tile, index) => {
    drawTile(
      canvas,
      decodeTile(tile, tileSize * tileSize),
      (index % columns) * tileSize - extract.left,
      Math.floor(index / columns) * tileSize - extract.top,
    );
  });

  return encodeJpeg(canvas, { quality: 80 });
}
