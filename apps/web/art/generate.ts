// Gera as folhas de sprites do jogo a partir dos modelos 3D: `npm run art`.
// O resultado (src/assets/*.png) vai para o Git, então só quem mexe na arte
// precisa rodar isto. Usa todos os núcleos, um lote de fotos para cada.

import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { ART_FRAME, ATLAS_ZOOM, BUILDING_COLUMNS, STRIPS, cellArea, type Area, type SpriteName } from '../src/game/spriteAtlas.ts';
import { LOOKS, OUTFITS, POSES, STANDING, WALKER_CELLS, WALKER_FRAME, WALKER_JOBS, poseIndex } from '../src/game/walkerArt.ts';
import { FARM_FRAMES, farmModel } from './farmModel.ts';
import { houseModel } from './houseModel.ts';
import { MILL_FRAMES, lumberMillModel } from './lumberMillModel.ts';
import { encodePng, type Bitmap } from './png.ts';
import { photograph, type Photo, type Shape } from './raytracer.ts';
import { SMOKE_FRAMES, paintSmoke, smokePuffs } from './smoke.ts';
import { TREE_MODELS } from './treeModel.ts';
import { posedModel, walkerModel } from './walkerModel.ts';

/** Uma foto a tirar. */
interface Shot {
  sheet: 'buildings' | 'walkers';
  label: string;
  /** Posição na folha. */
  index: number;
  frame: Area;
  take(): Photo;
}

/** O modelo de uma construção ou árvore no quadro `frame`. */
function buildingModel(name: SpriteName, frame: number): Shape[] {
  const [type, variant] = name.split(':');
  if (type === 'tree') return TREE_MODELS[Number(variant)]!();
  const occupied = variant === 'occupied';
  if (type === 'house') return houseModel(occupied);
  return type === 'farm' ? farmModel(occupied, frame) : lumberMillModel(occupied, frame);
}

/** Todas as fotos do jogo, na ordem das folhas. */
function listShots(): Shot[] {
  const buildings = STRIPS.flatMap(({ name, frames }) => Array.from({ length: frames }, (_, frame) => ({ name, frame }))).map(
    ({ name, frame }, index): Shot => ({
      sheet: 'buildings',
      label: `${name} ${frame}`,
      index,
      frame: ART_FRAME,
      take() {
        const photo = photograph(buildingModel(name, frame), ART_FRAME, ATLAS_ZOOM);
        if (name === 'house:occupied') paintSmoke(photo, ART_FRAME, ATLAS_ZOOM, smokePuffs(frame));
        return photo;
      },
    }),
  );
  const walkers = LOOKS.flatMap((_, look) => WALKER_JOBS.flatMap((job) => WALKER_CELLS.map((cell) => ({ look, job, cell })))).map(
    ({ look, job, cell }, index): Shot => ({
      sheet: 'walkers',
      label: `morador ${look} ${job} ${JSON.stringify(cell)}`,
      index,
      frame: WALKER_FRAME,
      take: () => photograph(walkerModel(cell, look, job), WALKER_FRAME, ATLAS_ZOOM),
    }),
  );
  const poses = LOOKS.flatMap((_, look) =>
    OUTFITS.flatMap((outfit) =>
      Array.from({ length: POSES }, (_, pose): Shot => ({
        sheet: 'walkers',
        label: `pose ${pose} ${look} ${outfit}`,
        index: poseIndex(look, outfit, pose),
        frame: WALKER_FRAME,
        take: () => photograph(posedModel(look, outfit, pose), WALKER_FRAME, ATLAS_ZOOM, 8, pose === STANDING),
      })),
    ),
  );
  return [...buildings, ...walkers, ...poses];
}

/** "Revela" a foto: luz linear com cor multiplicada pela transparência → RGBA comum. */
function develop({ width, height, data }: Photo): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  for (let i = 0; i < out.length; i += 4) {
    const alpha = data[i + 3]!;
    if (alpha <= 0) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(255 * Math.min(1, data[i + c]! / alpha) ** (1 / 2.2));
    out[i + 3] = Math.round(255 * Math.min(1, alpha));
  }
  return out;
}

/** Maior opacidade na moldura da foto. Se passar do limite, algo saiu cortado. */
function edgeAlpha(pixels: Uint8Array, width: number, height: number): number {
  let worst = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x > 0 && y > 0 && x < width - 1 && y < height - 1) continue;
      worst = Math.max(worst, pixels[(y * width + x) * 4 + 3]!);
    }
  }
  return worst;
}

/** Reparte as fotos entre os núcleos e monta as folhas. */
async function main(): Promise<void> {
  if (FARM_FRAMES !== 4 || SMOKE_FRAMES !== 8 || MILL_FRAMES !== 8) throw new Error('Os quadros dos modelos não batem com STRIPS.');
  const shots = listShots();
  const sheet = (columns: number, count: number, frame: Area): Bitmap => {
    const width = columns * frame.width * ATLAS_ZOOM;
    const height = Math.ceil(count / columns) * frame.height * ATLAS_ZOOM;
    return { width, height, data: new Uint8Array(width * height * 4) };
  };
  const countOf = (name: Shot['sheet']) => shots.filter((shot) => shot.sheet === name).length;
  const sheets = {
    buildings: sheet(BUILDING_COLUMNS, countOf('buildings'), ART_FRAME),
    walkers: sheet(WALKER_CELLS.length, countOf('walkers'), WALKER_FRAME),
  };

  let next = 0;
  const work = () =>
    new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url));
      const advance = () => {
        if (next < shots.length) worker.postMessage(next++);
        else void worker.terminate().then(() => resolve());
      };
      worker.on('error', reject);
      worker.on('message', ({ id, pixels }: { id: number; pixels: Uint8Array }) => {
        const shot = shots[id]!;
        const [width, height] = [shot.frame.width * ATLAS_ZOOM, shot.frame.height * ATLAS_ZOOM];
        const edge = edgeAlpha(pixels, width, height);
        if (edge > 12) console.warn(`${shot.label}: encosta na borda do recorte (opacidade ${edge})`);
        const target = sheets[shot.sheet];
        const area = cellArea(shot.index, target.width / width, { x: 0, y: 0, width, height });
        for (let row = 0; row < height; row++) {
          target.data.set(pixels.subarray(row * width * 4, (row + 1) * width * 4), ((area.y + row) * target.width + area.x) * 4);
        }
        advance();
      });
      advance();
    });
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), shots.length) }, work));

  const folder = new URL('../src/assets/', import.meta.url);
  mkdirSync(folder, { recursive: true });
  for (const [name, bitmap] of Object.entries(sheets)) {
    const png = encodePng(bitmap);
    writeFileSync(new URL(`${name}.png`, folder), png);
    console.log(`${name}.png: ${bitmap.width}×${bitmap.height}, ${Math.round(png.length / 1024)} KB`);
  }
}

if (isMainThread) await main();
else {
  const shots = listShots();
  parentPort!.on('message', (id: number) => parentPort!.postMessage({ id, pixels: develop(shots[id]!.take()) }));
}
