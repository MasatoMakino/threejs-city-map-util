import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { SphericalMercator } from "@mapbox/sphericalmercator";
import {
  MeshCodeLatitudeUnit,
  MeshCodeLongitudeUnit,
  toLatitudeLongitude,
} from "./index.js";
import { PlateauGSITileOption } from "./PlateauGSITileOption.js";
import { Rectangle, type Region } from "./Rectangle.js";
import {
  type BoundingBox,
  cutBBoxToLatLngPoint,
  type XYBounds,
} from "./SphericalMercatorUtil.js";
import { type EncodedTile, joinTiles } from "./TileImage.js";

/**
 * Information about a generated texture file
 */
export interface GeneratedTextureInfo {
  format: "jpeg";
  width: number;
  height: number;
  /** File size in bytes */
  size: number;
}

/**
 * PlateauモデルのメッシュIDから、そのモデルにスナップするテクスチャを国土地理院タイルを利用して生成する
 *
 * @see : https://maps.gsi.go.jp/development/ichiran.html
 * @see : https://maps.gsi.go.jp/development/siyou.html
 */

/**
 * Generate texture for a Plateau model using GSI tiles
 *
 * @param meshCode - Japan Standard Regional Mesh Code
 * @param option - Options for GSI tile generation
 * @returns Information about the generated file, or undefined if the mesh code or the zoom level gives no texture
 */
export async function generatePlateauGSITileTexture(
  meshCode: string,
  option?: PlateauGSITileOption,
): Promise<GeneratedTextureInfo | undefined> {
  const tileOption = PlateauGSITileOption.init(option);
  const textureSize = generateTextureSizeOption(meshCode, tileOption);
  if (textureSize == null) return undefined;

  const tiles = await downloadTiles(
    textureSize.xyz,
    tileOption.style,
    tileOption.ext,
    tileOption.zoomLevel,
  );
  const image = joinTiles(
    tiles,
    textureSize.xyz.maxX - textureSize.xyz.minX + 1,
    tileOption.tileSize,
    textureSize.region,
  );

  await saveToFile(meshCode, image, tileOption.imgDir, tileOption.zoomLevel);
  return {
    format: "jpeg",
    width: textureSize.region.width,
    height: textureSize.region.height,
    size: image.byteLength,
  };
}

/**
 * Generate texture size option for a mesh code
 */
function generateTextureSizeOption(
  meshCode: string,
  tileOption: Required<PlateauGSITileOption>,
) {
  const bbox = getBBox(meshCode);
  if (bbox == null) return undefined;

  const sphericalMercator = new SphericalMercator({
    size: tileOption.tileSize,
  });
  const xyz = sphericalMercator.xyz(bbox, tileOption.zoomLevel);
  const region = getRegion(sphericalMercator, xyz, bbox, tileOption);
  if (xyz == null || region == null) return undefined;

  return {
    xyz,
    region,
  };
}

/**
 * Get bounding box for a mesh code
 */
function getBBox(code: string): BoundingBox | undefined {
  const meshLatLng = toLatitudeLongitude(code);
  if (meshLatLng == null) return;

  const north = meshLatLng.lat + MeshCodeLatitudeUnit;
  const east = meshLatLng.lng + MeshCodeLongitudeUnit;
  return [meshLatLng.lng, meshLatLng.lat, east, north];
}

/**
 * Get inner rectangle for a bounding box
 */
function getInnerRectangle(
  sphericalMercator: SphericalMercator,
  bbox: BoundingBox,
  tileOption: Required<PlateauGSITileOption>,
) {
  const px = sphericalMercator.px(
    cutBBoxToLatLngPoint(bbox, "SouthWest"),
    tileOption.zoomLevel,
  );
  const px2 = sphericalMercator.px(
    cutBBoxToLatLngPoint(bbox, "NorthEast"),
    tileOption.zoomLevel,
  );
  return new Rectangle(px[0], px2[1], px2[0], px[1]);
}

/**
 * Get outer rectangle for XY bounds
 */
function getOuterRectangle(
  xyz: XYBounds,
  tileOption: Required<PlateauGSITileOption>,
) {
  const size = tileOption.tileSize;
  return new Rectangle(
    xyz.minX * size,
    xyz.minY * size,
    (xyz.maxX + 1) * size,
    (xyz.maxY + 1) * size,
  );
}

/**
 * Get region for XY bounds and bounding box
 */
function getRegion(
  sphericalMercator: SphericalMercator,
  xyz: XYBounds,
  bbox: BoundingBox,
  tileOption: Required<PlateauGSITileOption>,
): Region | undefined {
  const inner = getInnerRectangle(sphericalMercator, bbox, tileOption);
  const size = inner.size();
  if (size.width < tileOption.tileSize || size.height < tileOption.tileSize) {
    console.warn(
      `three-city-map-util : ${size.width} * ${size.height} Output image size is smaller than tile size ${tileOption.tileSize}. Increase zoomLevel. `,
    );
    return undefined;
  }

  const outer = getOuterRectangle(xyz, tileOption);
  return outer.extract(inner);
}

/**
 * GSI tiles are tens of kilobytes each, so a larger body is not a tile.
 */
const maxTileBytes = 1_000_000;

/**
 * Fetch a tile from URL
 */
async function getTile(url: string): Promise<EncodedTile> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch the tile ${url}: HTTP status ${response.status}`,
    );
  }
  const image = Buffer.from(await response.arrayBuffer());
  if (image.byteLength > maxTileBytes) {
    throw new Error(
      `The tile ${url} is too large: ${image.byteLength} bytes, the limit is ${maxTileBytes} bytes`,
    );
  }
  return { url, image };
}

/**
 * Download tiles for XY bounds
 */
async function downloadTiles(
  xyz: XYBounds,
  style: string,
  ext: string,
  zoomLevel: number,
) {
  const promises: Promise<EncodedTile>[] = [];
  for (let y = xyz.minY; y <= xyz.maxY; y++) {
    for (let x = xyz.minX; x <= xyz.maxX; x++) {
      const url = `https://cyberjapandata.gsi.go.jp/xyz/${style}/${zoomLevel}/${x}/${y}.${ext}`;
      promises.push(getTile(url));
    }
  }
  return await Promise.all(promises);
}

/**
 * Save image to file
 */
async function saveToFile(
  meshCode: string,
  image: Uint8Array,
  imgDir: string | string[],
  zoomLevel: number,
) {
  if (!Array.isArray(imgDir)) {
    imgDir = [imgDir];
  }
  const dir = join(process.cwd(), ...imgDir);
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/${meshCode}_${zoomLevel}.jpg`, image);
}

/**
 * @deprecated Use generatePlateauGSITileTexture instead
 */
export const generate = generatePlateauGSITileTexture;
