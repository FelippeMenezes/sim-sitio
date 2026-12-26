// Carrega as folhas de sprites (src/assets) e entrega os recortes prontos. São 2
// imagens da própria origem: nada de CDN, e a CSP não muda. O nome do arquivo
// ganha um hash no build, então o navegador guarda as duas por 1 ano.

import { ImageSource, Rectangle, Texture } from 'pixi.js';
import type { JobType } from '@sim-sitio/shared';
import buildingsUrl from '../assets/buildings.png';
import walkersUrl from '../assets/walkers.png';
import {
  ART_FRAME,
  ATLAS_ZOOM,
  BUILDING_COLUMNS,
  STRIPS,
  cellArea,
  stripStart,
  type Area,
  type SpriteName,
} from './spriteAtlas';
import { LOOKS, WALKER_CELLS, WALKER_FRAME, WALKER_JOBS, WALKER_SHEET_CELLS, poseIndex, walkerRow, type Outfit } from './walkerArt';

/** Os recortes prontos para usar. */
export interface SpriteSheets {
  /** Os quadros de uma construção ou árvore. */
  building(name: SpriteName): readonly Texture[];
  /** Os 32 recortes de um morador, na ordem de `cellIndex`. */
  walker(look: number, job: JobType): readonly Texture[];
  /** Um morador fora da caminhada (veja as poses em walkerArt.ts). */
  pose(look: number, outfit: Outfit, pose: number): Texture | undefined;
  /** Libera a memória das imagens. */
  destroy(): void;
}

/**
 * Baixa uma folha. Em máquina fraca (`half`), encolhe para a metade UMA vez, ao
 * abrir: ocupa 1/4 da memória, e no zoom normal cada pixel da folha vira
 * exatamente um da tela, que é a cópia mais barata que existe.
 */
async function loadSheet(url: string, half: boolean): Promise<ImageSource> {
  const image = new Image();
  image.src = url;
  await image.decode();
  let resource: HTMLImageElement | HTMLCanvasElement = image;
  if (half) {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth / 2;
    canvas.height = image.naturalHeight / 2;
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    resource = canvas;
  }
  return new ImageSource({
    resource,
    resolution: half ? ATLAS_ZOOM / 2 : ATLAS_ZOOM,
    // Foto não é pixel art: suaviza ao dar zoom. Os mipmaps (cópias menores)
    // evitam que ela chuvisque com o zoom afastado.
    scaleMode: 'linear',
    autoGenerateMipmaps: !half,
  });
}

/** Recorta `count` quadros de uma folha, a partir de `start`. */
function cut(source: ImageSource, start: number, count: number, columns: number, frame: Area): Texture[] {
  return Array.from({ length: count }, (_, i) => {
    const { x, y, width, height } = cellArea(start + i, columns, frame);
    return new Texture({ source, frame: new Rectangle(x, y, width, height) });
  });
}

/** Carrega as duas folhas e faz todos os recortes. Recortar não copia pixels, então é de graça. */
export async function loadSpriteSheets(half: boolean): Promise<SpriteSheets> {
  const [buildingSheet, walkerSheet] = await Promise.all([loadSheet(buildingsUrl, half), loadSheet(walkersUrl, half)]);
  const buildings = new Map<SpriteName, Texture[]>(
    STRIPS.map(({ name, frames }) => [name, cut(buildingSheet, stripStart(name), frames, BUILDING_COLUMNS, ART_FRAME)]),
  );
  const perPerson = WALKER_CELLS.length;
  const walkers = Array.from({ length: LOOKS.length * WALKER_JOBS.length }, (_, row) =>
    cut(walkerSheet, row * perPerson, perPerson, perPerson, WALKER_FRAME),
  );
  const firstPose = walkers.length * perPerson;
  const poses = cut(walkerSheet, firstPose, WALKER_SHEET_CELLS - firstPose, perPerson, WALKER_FRAME);
  return {
    building: (name) => buildings.get(name) ?? [],
    walker: (look, job) => walkers[walkerRow(look, job)] ?? [],
    pose: (look, outfit, pose) => poses[poseIndex(look, outfit, pose) - firstPose],
    destroy() {
      for (const texture of [...buildings.values(), ...walkers, poses].flat()) texture.destroy();
      buildingSheet.destroy();
      walkerSheet.destroy();
    },
  };
}
