import {
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TextureLoader,
} from "three";
import {
  LatitudeLongitude,
  loadAndOrientPlateauModel,
  toPlaneRectangularXZ,
} from "../esm/index.js";
import textureUrl from "./53393599_18.jpg";
import buildingUrl from "./53393599_bldg_6677.obj?url";
import demUrl from "./53393599_dem_6677.obj?url";
import {
  initCamera,
  initControl,
  initHelper,
  initLight,
  initRenderer,
  initScene,
} from "./common.js";

async function loadModel(
  url: string,
  fileName: string,
  origin: LatitudeLongitude,
) {
  // The build adds a hash to the file name, and the loader reads the mesh code from the end of the URL.
  const mesh = await loadAndOrientPlateauModel(`${url}#/${fileName}`, origin);
  if (mesh == null) {
    throw new Error(`Failed to load the model ${fileName}.`);
  }
  return mesh;
}

export class Demo {
  private renderer;
  private camera;
  private scene;
  constructor() {
    const W = 1280;
    const H = 640;

    this.scene = initScene();
    initLight(this.scene);
    this.camera = initCamera(this.scene, W, H);
    this.renderer = initRenderer(W, H, {});
    initControl(this.camera, this.renderer);
    initHelper(this.scene);

    this.load();

    this.render();
  }

  async load() {
    const origin = new LatitudeLongitude(
      35.65833333333333 + 2 / 3 / 8 / 10 / 2,
      139.7375 + 1 / 160,
    );
    const model = await loadModel(
      buildingUrl,
      "53393599_bldg_6677.obj",
      origin,
    );
    const dem = await loadModel(demUrl, "53393599_dem_6677.obj", origin);

    const loader = new TextureLoader();
    const texture = loader.load(textureUrl);
    texture.colorSpace = "srgb";
    dem.material = new MeshStandardMaterial({ map: texture });
    this.scene.add(dem);

    model.material = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.5,
    });
    this.scene.add(model);

    const dummy = new Mesh(new SphereGeometry(10, 10), new MeshBasicMaterial());

    //東京タワー
    const targetLatLng = new LatitudeLongitude(
      35.65864183184921,
      139.74544075634395,
    );
    const targetPos = toPlaneRectangularXZ(
      targetLatLng,
      model.userData.zone,
      model.userData.origin,
    );
    dummy.position.copy(targetPos);
    this.scene.add(dummy);

    const dummyTop = dummy.clone();
    dummyTop.position.y = 333;
    this.scene.add(dummyTop);
  }
  render() {
    requestAnimationFrame(() => {
      this.render();
    });
    this.renderer.render(this.scene, this.camera);
  }
}

window.onload = () => {
  new Demo();
};
