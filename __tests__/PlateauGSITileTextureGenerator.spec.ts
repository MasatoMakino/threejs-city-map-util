import { beforeEach, describe, expect, test, vi } from "vitest";
import { generatePlateauGSITileTexture } from "../src/PlateauGSITileTextureGenerator.js";
import { fetchImageMock } from "./FetchImageMock.js";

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
});
