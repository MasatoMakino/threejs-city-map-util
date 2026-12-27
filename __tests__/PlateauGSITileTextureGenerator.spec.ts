import Sharp from "sharp";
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

const createImage = (size: number) =>
  Sharp({
    create: { width: size, height: size, channels: 3, background: "#f00" },
  });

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
    mockTile(await createImage(256).png().toBuffer());
    const result = await generatePlateauGSITileTexture("53393599", {
      style: "std",
      ext: "png",
    });
    expect(result).toMatchObject({ format: "jpeg", height: 478, width: 582 });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/std\/16\/\d+\/\d+\.png$/),
    );
  });

  test.each(["webp", "gif", "tiff", "avif"] as const)(
    "a %s tile is rejected before sharp selects a decoder for it",
    async (format) => {
      mockTile(await createImage(256).toFormat(format).toBuffer());
      await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
        "is not a JPEG or PNG image",
      );
    },
  );

  test("an SVG tile is rejected before sharp selects a decoder for it", async () => {
    mockTile(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
      ),
    );
    await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
      "is not a JPEG or PNG image",
    );
  });

  test("a tile body far larger than a real tile is rejected before sharp reads it", async () => {
    const tile = await createImage(256).jpeg().toBuffer();
    mockTile(Buffer.concat([tile, Buffer.alloc(10_000_000)]));
    await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
      "is too large",
    );
  });

  test("a small file that expands to more pixels than one tile is rejected", async () => {
    mockTile(await createImage(4096).png().toBuffer());
    await expect(generatePlateauGSITileTexture("53393599")).rejects.toThrow(
      /pixel limit/,
    );
  });
});
