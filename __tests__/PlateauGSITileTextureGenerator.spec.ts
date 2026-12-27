import { readFileSync } from "node:fs";
import { decodeJpeg, encodeJpeg } from "@jimp/jpeg-js";
import { encode as encodePng } from "@jimp/pngjs";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { generatePlateauGSITileTexture } from "../src/PlateauGSITileTextureGenerator.js";
import { fetchImageMock } from "./FetchImageMock.js";

const mockTile = (tile: Buffer) => {
  global.fetch = vi.fn().mockImplementation(async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => tile,
  }));
};

type RGBA = [number, number, number, number];

const createImage = (size: number, color: RGBA = [255, 0, 0, 255]) => ({
  width: size,
  height: size,
  data: new Uint8Array(size * size * 4).map((_, i) => color[i % 4]),
});

const createPng = (size: number, color?: RGBA) =>
  Buffer.from(encodePng(createImage(size, color)));

// CLI.spec.ts writes to the default directory in a parallel process.
const imgDir = ["gsiTexture", "spec"];

const readTexturePixel = (x: number, y: number) => {
  const { width, data } = decodeJpeg(
    readFileSync("./gsiTexture/spec/53393599_16.jpg"),
  );
  return [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)];
};

const expectColor = (actual: number[], expected: number[]) => {
  actual.forEach((value, i) => {
    // JPEG is lossy, so a flat color moves by a few levels.
    expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(4);
  });
};

describe("PlateauGSITileTextureGenerator", () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockImplementation(fetchImageMock);
  });

  test("generate", async () => {
    const result = await generatePlateauGSITileTexture("53393599");
    expect(result).toMatchObject({ format: "jpeg", height: 478, width: 582 });
  });

  test("incorrect mesh code", async () => {
    const result = await generatePlateauGSITileTexture("incorrect mesh code");
    expect(result).toBeUndefined();
  });

  test("incorrect zoom scale", async () => {
    const result = await generatePlateauGSITileTexture("53393599", {
      zoomLevel: 10,
    });
    expect(result).toBeUndefined();
  });

  test("a tile that is not found rejects with its URL and status", async () => {
    global.fetch = vi
      .fn()
      .mockImplementation(async () => new Response("", { status: 404 }));
    await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
      /https:\/\/cyberjapandata\.gsi\.go\.jp\/xyz\/seamlessphoto\/16\/\d+\/\d+\.jpg.*404/,
    );
  });

  test("a style that GSI provides as PNG generates a texture from .png URLs", async () => {
    mockTile(createPng(256));
    const result = await generatePlateauGSITileTexture("53393599", {
      style: "std",
      ext: "png",
    });
    expect(result).toMatchObject({ format: "jpeg", height: 478, width: 582 });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/std\/16\/\d+\/\d+\.png$/),
    );
  });

  test("tiles land at their map position, so the texture matches the model", async () => {
    const urls: string[] = [];
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      const [x, y] = url.match(/\d+/g)?.slice(-2).map(Number) ?? [];
      urls.push(url);
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () =>
          createPng(256, [(x % 8) * 32, (y % 8) * 32, 0, 255]),
      };
    });
    await generatePlateauGSITileTexture("53393599", { imgDir });

    const positions = urls.map((url) =>
      (url.match(/\d+/g) ?? []).slice(-2).map(Number),
    );
    const minX = Math.min(...positions.map(([x]) => x));
    const minY = Math.min(...positions.map(([, y]) => y));
    const colorOf = (column: number, row: number) => [
      ((minX + column) % 8) * 32,
      ((minY + row) % 8) * 32,
      0,
    ];
    // The mesh starts 112 px right of and 231 px below the first tile.
    for (const [column, x] of [70, 270, 490].entries()) {
      for (const [row, y] of [10, 150, 380].entries()) {
        expectColor(readTexturePixel(x, y), colorOf(column, row));
      }
    }
  });

  test("a transparent tile blends with a black background, because JPEG has no alpha", async () => {
    mockTile(createPng(256, [200, 100, 50, 128]));
    await generatePlateauGSITileTexture("53393599", { imgDir });
    expectColor(readTexturePixel(300, 200), [100, 50, 25]);
  });

  test.each([
    ["WebP", Buffer.from("RIFF\0\0\0\0WEBPVP8 ")],
    ["GIF", Buffer.from("GIF89a")],
    ["SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ["empty", Buffer.alloc(0)],
  ])("a %s response is rejected with the URL of the tile", async (_, body) => {
    mockTile(body);
    await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
      /https:.*\.jpg is not a JPEG or PNG image/,
    );
  });

  test("a tile body far larger than a real tile is rejected before it is decoded", async () => {
    const tile = encodeJpeg(createImage(256));
    mockTile(Buffer.concat([tile, Buffer.alloc(10_000_000)]));
    await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
      "is too large",
    );
  });

  test.each([
    ["PNG", () => createPng(1024), /limit is 65536 pixels/],
    [
      "JPEG",
      () => Buffer.from(encodeJpeg(createImage(1024))),
      /maxResolutionInMP limit exceeded/,
    ],
  ])(
    "a small %s file that expands to more pixels than one tile is rejected",
    async (_, createTile, message) => {
      mockTile(createTile());
      await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
        message,
      );
    },
  );
});
