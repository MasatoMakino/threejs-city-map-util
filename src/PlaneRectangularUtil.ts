import { Vector3 } from "three";
import type { LatitudeLongitude } from "./LatitudeLongitude.js";
import { latlon2xy, xyzone } from "./latlonxy.js";

/**
 * 緯度経度を平面直角座標系で投影し、シーンの原点からの水平位置に変換する。
 *
 * PLATEAUのOBJは系ごとに1つの投影で書かれている。同じシーンに置くタイルとマーカーには、同じ `zone` を指定する。
 *
 * @param latLng 変換する緯度経度
 * @param zone 平面直角座標系の系の原点。`loadAndOrientPlateauModel` で読み込んだMeshの `userData.zone` と同じ値
 * @param origin シーンの原点とする緯度経度
 * @returns 単位はメートル。+Xは東、-Zは座標系の北。Yは常に0
 */
export function toPlaneRectangularXZ(
  latLng: LatitudeLongitude,
  zone: LatitudeLongitude,
  origin: LatitudeLongitude,
): Vector3 {
  const zoneConstants = xyzone(zone.lat, zone.lng);
  const [north, east] = latlon2xy(latLng.lat, latLng.lng, zoneConstants);
  const [originNorth, originEast] = latlon2xy(
    origin.lat,
    origin.lng,
    zoneConstants,
  );
  return new Vector3(east - originEast, 0, originNorth - north);
}
