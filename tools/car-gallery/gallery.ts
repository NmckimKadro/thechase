/**
 * The four series' race cars side by side, for picking and checking car art:
 * `npm run dev`, then /tools/car-gallery/. Columns are the series (regional,
 * Truck, National, Premier); rows are the chase view from behind, the side and
 * the front. `?paint=n` picks the nth roster sponsor; `?mix` paints each
 * column differently; `?brake` turns the brake lights on.
 */
import '@fontsource/jersey-10/latin-400.css';
import * as T from 'three';
import { BRAKE_LIGHTS, carObject, type CarBody } from '../../src/chase/car-model';
import { DRIVERS } from '../../src/data/roster';
import { sponsorLivery } from '../../src/render/cars';
import { CHASE3D as K } from '../../src/render/palette';

const BODIES: CarBody[] = ['stock', 'truck', 'national', 'premier'];
const q = new URLSearchParams(location.search);
const paint = Number(q.get('paint') ?? 3);
const mix = q.has('mix');
const braking = q.has('brake');

const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
document.body.append(renderer.domElement);
const scene = new T.Scene();
scene.background = new T.Color(K.sky);
scene.add(new T.HemisphereLight(0xffffff, 0x445544, 0.75));
const sun = new T.DirectionalLight(0xffffff, 0.65);
sun.position.set(-3, 8, 5);
scene.add(sun);
const ground = new T.Mesh(
  new T.PlaneGeometry(400, 400),
  new T.MeshLambertMaterial({ color: K.asphalt }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const VIEWS: { eye: T.Vector3; at: T.Vector3 }[] = [
  { eye: new T.Vector3(-8.5, 3.2, 2.4), at: new T.Vector3(0, 0.7, 0) },
  { eye: new T.Vector3(0, 1.4, 9), at: new T.Vector3(0, 0.75, 0) },
  { eye: new T.Vector3(6.5, 2.6, 4.5), at: new T.Vector3(0, 0.6, 0) },
];

function draw(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  renderer.setScissorTest(true);
  const cw = w / BODIES.length;
  const rh = h / VIEWS.length;
  const cam = new T.PerspectiveCamera(30, cw / rh, 0.1, 500);
  BODIES.forEach((body, i) => {
    const d = DRIVERS[(mix ? paint + i * 7 : paint) % DRIVERS.length];
    if (!d) return;
    const l = sponsorLivery(d.sponsor);
    const car = carObject(
      { primary: l.primary, secondary: l.secondary, num: d.number, name: d.sponsor.name, logo: l.logo ?? 'star' },
      body,
      i % 3,
    );
    car.matrixAutoUpdate = true;
    const lit = car.getObjectByName(BRAKE_LIGHTS);
    if (lit) lit.visible = braking;
    scene.add(car);
    VIEWS.forEach((v, j) => {
      renderer.setViewport(i * cw, h - (j + 1) * rh, cw, rh);
      renderer.setScissor(i * cw, h - (j + 1) * rh, cw, rh);
      cam.position.copy(v.eye);
      cam.lookAt(v.at);
      renderer.render(scene, cam);
    });
    scene.remove(car);
  });
}
document.fonts.load('60px "Jersey 10"').finally(draw);
window.addEventListener('resize', draw);

/** Triangles per body, body plus outline, for the 40-car budget (read in the console as `carStats`). */
(window as unknown as { carStats: Record<string, number> }).carStats = Object.fromEntries(
  BODIES.map((b) => {
    let n = 0;
    carObject({ primary: '#fff', secondary: '#000', num: '1' }, b, 0).traverse((m) => {
      if (m instanceof T.Mesh) n += (m.geometry.index?.count ?? 0) / 3;
    });
    return [b, n];
  }),
);
