/**
 * Every AI car's sponsor in one series, by car number, for checking the
 * parody sponsors (src/data/paint.ts): `npm run dev`, then
 * /tools/sponsor-sheet/?series=premier (truck, national, premier) and
 * `&page=n` for 15 cars a page. Each tag shows the number, the sponsor and,
 * in yellow, the real sponsor it nods to (read from paint.ts's comments).
 */
import '@fontsource/jersey-10/latin-400.css';
import * as T from 'three';
import { carObject, type CarBody } from '../../src/chase/car-model';
import { NATIONAL_SERIES, PREMIER_SERIES, TRUCK_SERIES } from '../../src/data/series';
import { sponsorLivery } from '../../src/render/cars';
import { CHASE3D as K } from '../../src/render/palette';
import source from '../../src/data/paint.ts?raw';

const q = new URLSearchParams(location.search);
const id = q.get('series') ?? 'premier';
const page = Number(q.get('page') ?? 0);
const series =
  id === 'truck' ? TRUCK_SERIES : id === 'national' ? NATIONAL_SERIES : PREMIER_SERIES;
const body: CarBody = series.carClass.id;
const table = (source.split(`${id.toUpperCase()}_PAINT`)[1] ?? '').split('export const')[0] ?? '';
const nods = new Map<string, string>();
for (const m of table.matchAll(/'(\d+)': p\([\s\S]*?\),\s*\/\/ ([^\n]+)/g)) {
  if (m[1] && m[2]) nods.set(m[1], m[2].trim());
}

const COLS = 5;
const ROWS = 3;
const cars = [...series.drivers]
  .sort((a, b) => Number(a.number) - Number(b.number))
  .slice(page * COLS * ROWS, (page + 1) * COLS * ROWS);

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

const title = document.createElement('h1');
title.textContent = `${series.name}: sponsors by car number`;
document.body.append(title);
const labels = document.getElementById('labels') as HTMLElement;

function draw(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const top = 40;
  renderer.setSize(w, h);
  renderer.setScissorTest(true);
  const cw = w / COLS;
  const rh = (h - top) / ROWS;
  const tagH = 44;
  const cam = new T.PerspectiveCamera(28, cw / (rh - tagH), 0.1, 500);
  labels.textContent = '';
  cars.forEach((d, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const l = sponsorLivery(d.sponsor);
    const car = carObject(
      {
        primary: l.primary,
        secondary: l.secondary,
        num: d.number,
        name: d.sponsor.name,
        logo: l.logo ?? 'star',
      },
      body,
      i % 3,
    );
    car.matrixAutoUpdate = true;
    scene.add(car);
    const y = h - top - (row + 1) * rh + tagH;
    renderer.setViewport(col * cw, y, cw, rh - tagH);
    renderer.setScissor(col * cw, y, cw, rh - tagH);
    cam.position.set(6.2, 2.9, 5.2);
    cam.lookAt(0, 0.55, 0.3);
    renderer.render(scene, cam);
    scene.remove(car);
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.style.left = `${col * cw}px`;
    tag.style.width = `${cw}px`;
    tag.style.top = `${top + (row + 1) * rh - tagH + 2}px`;
    const b = document.createElement('b');
    b.textContent = `${d.number}  ${d.sponsor.name}`;
    const n = document.createElement('i');
    n.textContent = nods.get(d.number) ?? '';
    tag.append(b, n);
    labels.append(tag);
  });
}
document.fonts.load('60px "Jersey 10"').finally(draw);
window.addEventListener('resize', draw);
