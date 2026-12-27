import {
  AmbientLight,
  DirectionalLight,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LatitudeLongitude, loadAndOrientPlateauModel } from "../esm/index.js";
import southWestTexture from "./53393599_18.jpg";
import southWestDem from "./53393599_dem_6677.obj?url";
import southEastTexture from "./53393690_18.jpg";
import southEastDem from "./53393690_dem_6677.obj?url";
import northWestTexture from "./53394509_18.jpg";
import northWestDem from "./53394509_dem_6677.obj?url";
import northEastTexture from "./53394600_18.jpg";
import northEastDem from "./53394600_dem_6677.obj?url";

const TILES = [
  { meshCode: "53393599", dem: southWestDem, texture: southWestTexture },
  { meshCode: "53393690", dem: southEastDem, texture: southEastTexture },
  { meshCode: "53394509", dem: northWestDem, texture: northWestTexture },
  { meshCode: "53394600", dem: northEastDem, texture: northEastTexture },
];

/** The point where the four tiles meet. */
const ORIGIN = new LatitudeLongitude(35 + 2 / 3, 139.75);

const CREDIT = `
  <p style="position:absolute;left:0;bottom:0;margin:0;padding:4px 8px;background:#fffc;font:12px sans-serif">
    出典：<a href="https://www.geospatial.jp/ckan/dataset/plateau-tokyo23ku" target="_blank" rel="noopener">3D都市モデル（Project PLATEAU）東京都23区</a>（国土交通省）、<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>を加工して作成
  </p>
`;

async function addTiles(scene: Scene): Promise<void> {
  const textureLoader = new TextureLoader();
  await Promise.all(
    TILES.map(async ({ meshCode, dem, texture }) => {
      // The build adds a hash to the file name, and the loader reads the mesh code from the end of the URL.
      const mesh = await loadAndOrientPlateauModel(
        `${dem}#/${meshCode}_dem_6677.obj`,
        ORIGIN,
      );
      if (mesh == null) {
        throw new Error(`Failed to load the tile ${meshCode}.`);
      }
      const map = await textureLoader.loadAsync(texture);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 8;
      mesh.material = new MeshStandardMaterial({ map });
      scene.add(mesh);
    }),
  );
}

async function start(): Promise<void> {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setClearColor(0x888888);
  renderer.domElement.style.display = "block";
  document.body.append(renderer.domElement);
  document.body.insertAdjacentHTML("beforeend", CREDIT);

  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 2));
  const sun = new DirectionalLight(0xffffff, 1.5);
  sun.position.set(-1, 2, 1);
  scene.add(sun);

  const camera = new PerspectiveCamera(45, 1, 1, 10000);
  camera.position.set(0, 1500, 1500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2.1;
  controls.update();

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();
  renderer.setAnimationLoop(() => renderer.render(scene, camera));

  await addTiles(scene);
}

window.addEventListener("load", () => {
  void start();
});
