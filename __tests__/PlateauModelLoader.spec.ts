import { Vector3 } from "three";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  LatitudeLongitude,
  loadAndOrientPlateauModel,
  PlateauModelLoader,
  toPlaneRectangularXZ,
} from "../src/index.js";
import { createFetchMock, fetchMock } from "./FetchMock.js";

describe("PlateauModelLoader", () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockImplementation(fetchMock);
  });

  test("load obj file", async () => {
    const origin = new LatitudeLongitude(
      35.65833333333333 + 2 / 3 / 8 / 10 / 2,
      139.7375 + 1 / 160,
    );
    const model = await PlateauModelLoader.loadObjModel(
      "./53393599_dummy_6677.obj",
      origin,
    );
    expect(model).toBeTruthy();
  });

  describe("with a scene origin far from the central meridian of the zone", () => {
    const origin = new LatitudeLongitude(35.66, 139.0);

    const loadVertices = async (meshCode: string, vertices: string[]) => {
      global.fetch = vi.fn().mockImplementation(createFetchMock(vertices));
      const mesh = await loadAndOrientPlateauModel(
        `./${meshCode}_dem_6677.obj`,
        origin,
      );
      if (mesh == null) throw new Error("The tile did not load.");
      mesh.updateMatrixWorld();
      const position = mesh.geometry.getAttribute("position");
      const points = vertices.map((_, i) =>
        new Vector3()
          .fromBufferAttribute(position, i)
          .applyMatrix4(mesh.matrixWorld),
      );
      return { mesh, points };
    };

    test.each([
      [
        "east-west",
        "53393598",
        "53393599",
        [
          "-8676.036120 -36977.375851 16.393778",
          "-8676.321607 -37270.118929 26.381206",
          "-8676.749820 -37709.250180 27.674168",
        ],
      ],
      [
        "north-south",
        "53393599",
        "53394509",
        [
          "-7550.939490 -36978.401952 4.963500",
          "-7926.911867 -36978.074891 10.821500",
          "-8465.843285 -36977.578358 15.543500",
        ],
      ],
    ])(
      "%s neighbours place their shared PLATEAU vertices at the same point",
      async (_, codeA, codeB, vertices) => {
        const a = await loadVertices(codeA, vertices);
        const b = await loadVertices(codeB, vertices);
        a.points.forEach((point, i) => {
          expect(point.distanceTo(b.points[i])).toBeLessThan(0.01);
        });
      },
    );

    test("a marker matches the tile vertex at the same latitude and longitude", async () => {
      const { mesh, points } = await loadVertices("53393599", [
        "-8676.937623 -37901.890132 0",
        "-8676.321607 -37270.118929 0",
        "-8676.749820 -37709.250180 0",
      ]);
      const southWestCorner = new LatitudeLongitude(
        35.65833333333333,
        139.7375,
      );
      const marker = toPlaneRectangularXZ(
        southWestCorner,
        mesh.userData.zone,
        origin,
      );
      expect(marker.distanceTo(points[0])).toBeLessThan(0.01);
    });
  });
});
