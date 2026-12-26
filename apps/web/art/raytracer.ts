// O "estúdio fotográfico" do jogo: um traçador de raios pequeno, que transforma
// modelos 3D em imagens com sol, sombra suave e luz do céu. Roda só ao gerar a
// arte (npm run art), nunca no computador do jogador.
//
// É a técnica dos jogos de 2000 (Age of Empires II, SimCity 4): o 3D caro fica
// no estúdio, e o jogo só cola as fotos prontas.
//
// Unidades: 1 = o lado de um tile. `x` e `y` são os do mapa, `z` é a altura. A
// câmera é a mesma do jogo: um tile vira um losango de 64 × 32 pixels.

export type Vec = readonly [number, number, number];
/** Cor com luz linear (0 a 1), que é como a luz se soma de verdade. */
export type Rgb = readonly [number, number, number];

/** Pixels por unidade na horizontal da tela. */
const PIXELS = 32 * Math.SQRT2;
/** Quantos pixels sobe 1 unidade de altura. */
export const HEIGHT_PIXELS = PIXELS * Math.cos(Math.PI / 6);

const VIEW: Vec = [-Math.sqrt(3 / 8), -Math.sqrt(3 / 8), -0.5];
const RIGHT: Vec = [Math.SQRT1_2, -Math.SQRT1_2, 0];
const UP: Vec = [-Math.SQRT1_2 / 2, -Math.SQRT1_2 / 2, Math.sqrt(3) / 2];
/** O sol vem da esquerda, como em todo o mapa: a sombra cai para a direita. */
const SUN = normalize([-0.62, 0.5, 1.35]);
const SUN_COLOR: Rgb = [1.32, 1.2, 1.0];
const SKY_COLOR: Rgb = [0.5, 0.58, 0.72];
/** Luz que rebate da grama para baixo dos beirais. */
const BOUNCE_COLOR: Rgb = [0.17, 0.2, 0.11];

/** Do que uma peça é feita. */
export interface Material {
  /** Cor no ponto do espaço: permite veios, manchas e listras. */
  color(x: number, y: number, z: number): Rgb;
  /** Brilho de metal ou vidro, de 0 a 1. */
  shine?: number;
  /** Luz própria (janela acesa). */
  glow?: Rgb;
}

/** Um raio e o que ele encontrou. Um objeto só, reaproveitado: são milhões deles. */
interface Ray {
  o: [number, number, number];
  d: [number, number, number];
  t: number;
  n: [number, number, number];
  hit: Shape | null;
}

/** Uma peça do modelo. */
export interface Shape {
  min: Vec;
  max: Vec;
  material: Material;
  /** Se o raio acerta antes de `ray.t`, atualiza `t`, `n` e `hit`. */
  trace(ray: Ray): void;
}

/** Três eixos perpendiculares: para onde a peça está virada. */
export type Axes = readonly [Vec, Vec, Vec];
export const UPRIGHT: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// --- Contas básicas ----------------------------------------------------------

export function normalize([x, y, z]: Vec): Vec {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Eixos com o 3º apontando para `direction`. */
export function axesAlong(direction: Vec): Axes {
  const w = normalize(direction);
  const u = normalize(cross(Math.abs(w[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1], w));
  return [u, cross(w, u), w];
}

/** 0xRRGGBB para luz linear. */
export function rgb(hex: number): Rgb {
  const channel = (shift: number) => (((hex >> shift) & 0xff) / 255) ** 2.2;
  return [channel(16), channel(8), channel(0)];
}

export const scale = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k, b * k];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Sorteio com semente: a arte sai idêntica toda vez que é gerada. */
export function randomizer(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Número fixo entre 0 e 1 para um ponto inteiro do espaço. */
function lattice(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Ruído suave, de 0 a 1: manchas, veios e desgaste. */
export function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [fade(x - i), fade(y - j), fade(z - k)];
  const line = (b: number, c: number) => lattice(i, b, c) * (1 - u) + lattice(i + 1, b, c) * u;
  const plane = (c: number) => line(j, c) * (1 - v) + line(j + 1, c) * v;
  return plane(k) * (1 - w) + plane(k + 1) * w;
}

// --- Peças -------------------------------------------------------------------

/** Registra o encontro do raio com uma peça. A normal chega em coordenadas dos eixos dela. */
function record(ray: Ray, shape: Shape, t: number, axes: Axes, nx: number, ny: number, nz: number): void {
  const length = Math.hypot(nx, ny, nz) || 1;
  const [a, b, c] = axes;
  ray.t = t;
  ray.hit = shape;
  for (let i = 0; i < 3; i++) ray.n[i] = (a[i]! * nx + b[i]! * ny + c[i]! * nz) / length;
}

/** O raio visto pelos eixos da peça: origem e direção locais. */
const local = new Float64Array(6);
function toLocal(ray: Ray, center: Vec, axes: Axes): void {
  const px = ray.o[0] - center[0];
  const py = ray.o[1] - center[1];
  const pz = ray.o[2] - center[2];
  for (let i = 0; i < 3; i++) {
    const a = axes[i]!;
    local[i] = px * a[0] + py * a[1] + pz * a[2];
    local[i + 3] = ray.d[0] * a[0] + ray.d[1] * a[1] + ray.d[2] * a[2];
  }
}

const EPSILON = 1e-5;

/** Caixa: centro, meias medidas e para onde está virada. */
export function box(center: Vec, half: Vec, material: Material, axes: Axes = UPRIGHT): Shape {
  const reach = [0, 1, 2].map((i) => axes.reduce((sum, axis, k) => sum + Math.abs(axis[i]!) * half[k]!, 0));
  const shape: Shape = {
    min: [center[0] - reach[0]!, center[1] - reach[1]!, center[2] - reach[2]!],
    max: [center[0] + reach[0]!, center[1] + reach[1]!, center[2] + reach[2]!],
    material,
    trace(ray) {
      toLocal(ray, center, axes);
      let near = -Infinity;
      let far = Infinity;
      let side = 0;
      for (let i = 0; i < 3; i++) {
        const d = local[i + 3]! || 1e-12;
        const t0 = (-half[i]! - local[i]!) / d;
        const t1 = (half[i]! - local[i]!) / d;
        const enter = Math.min(t0, t1);
        if (enter > near) {
          near = enter;
          side = i;
        }
        far = Math.min(far, Math.max(t0, t1));
      }
      if (near > far || near < EPSILON || near >= ray.t) return;
      const sign = local[side + 3]! > 0 ? -1 : 1;
      record(ray, shape, near, axes, side === 0 ? sign : 0, side === 1 ? sign : 0, side === 2 ? sign : 0);
    },
  };
  return shape;
}

/** Caixa pelos limites, que é como se pensa numa parede. */
export function block(x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], material: Material): Shape {
  const middle = (r: readonly [number, number]) => (r[0] + r[1]) / 2;
  const half = (r: readonly [number, number]) => (r[1] - r[0]) / 2;
  return box([middle(x), middle(y), middle(z)], [half(x), half(y), half(z)], material);
}

/** Elipsoide: cabeça, folhagem, saco de grãos. */
export function ellipsoid(center: Vec, radii: Vec, material: Material, axes: Axes = UPRIGHT): Shape {
  const reach = [0, 1, 2].map((i) => Math.hypot(...axes.map((axis, k) => axis[i]! * radii[k]!)));
  const shape: Shape = {
    min: [center[0] - reach[0]!, center[1] - reach[1]!, center[2] - reach[2]!],
    max: [center[0] + reach[0]!, center[1] + reach[1]!, center[2] + reach[2]!],
    material,
    trace(ray) {
      toLocal(ray, center, axes);
      const [rx, ry, rz] = radii;
      const [ox, oy, oz] = [local[0]! / rx, local[1]! / ry, local[2]! / rz];
      const [dx, dy, dz] = [local[3]! / rx, local[4]! / ry, local[5]! / rz];
      const a = dx * dx + dy * dy + dz * dz;
      const b = ox * dx + oy * dy + oz * dz;
      const c = ox * ox + oy * oy + oz * oz - 1;
      const delta = b * b - a * c;
      if (delta < 0) return;
      const t = (-b - Math.sqrt(delta)) / a;
      if (t < EPSILON || t >= ray.t) return;
      record(ray, shape, t, axes, (ox + dx * t) / rx, (oy + dy * t) / ry, (oz + dz * t) / rz);
    },
  };
  return shape;
}

/** Tronco de cone de `from` a `to`: tora, poste, cone (raio 0 numa ponta), aba de chapéu. */
export function rod(from: Vec, to: Vec, r0: number, r1: number, material: Material): Shape {
  const along: Vec = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const height = Math.hypot(...along);
  const axes = axesAlong(along);
  const slope = (r1 - r0) / height;
  const reach = (i: number) => Math.sqrt(Math.max(0, 1 - axes[2][i]! ** 2));
  const bound = (pick: (...n: number[]) => number, sign: number, i: number) =>
    pick(from[i]! + sign * r0 * reach(i), to[i]! + sign * r1 * reach(i));
  const shape: Shape = {
    min: [bound(Math.min, -1, 0), bound(Math.min, -1, 1), bound(Math.min, -1, 2)],
    max: [bound(Math.max, 1, 0), bound(Math.max, 1, 1), bound(Math.max, 1, 2)],
    material,
    trace(ray) {
      toLocal(ray, from, axes);
      const [ox, oy, oz, dx, dy, dz] = local as unknown as [number, number, number, number, number, number];
      // Lateral.
      const radius = r0 + slope * oz;
      const a = dx * dx + dy * dy - slope * slope * dz * dz;
      const b = ox * dx + oy * dy - slope * dz * radius;
      const c = ox * ox + oy * oy - radius * radius;
      const delta = b * b - a * c;
      if (delta >= 0 && Math.abs(a) > 1e-12) {
        const root = Math.sqrt(delta);
        const [t0, t1] = a > 0 ? [(-b - root) / a, (-b + root) / a] : [(-b + root) / a, (-b - root) / a];
        for (const t of [t0, t1]) {
          const z = oz + dz * t;
          if (t < EPSILON || t >= ray.t || z < 0 || z > height || r0 + slope * z < 0) continue;
          const [x, y] = [ox + dx * t, oy + dy * t];
          record(ray, shape, t, axes, x, y, -slope * (r0 + slope * z));
          break;
        }
      }
      // Tampas.
      for (const [z, r, sign] of [[0, r0, -1], [height, r1, 1]] as const) {
        if (dz * sign >= 0) continue;
        const t = (z - oz) / dz;
        if (t < EPSILON || t >= ray.t || (ox + dx * t) ** 2 + (oy + dy * t) ** 2 > r * r) continue;
        record(ray, shape, t, axes, 0, 0, sign);
      }
    },
  };
  return shape;
}

/** Sólido convexo por planos (`normal · p <= distance`): serve para a parede que sobe em bico. */
export function solid(planes: readonly { normal: Vec; distance: number }[], min: Vec, max: Vec, material: Material): Shape {
  const shape: Shape = {
    min,
    max,
    material,
    trace(ray) {
      let near = -Infinity;
      let far = Infinity;
      let face: Vec | null = null;
      for (const { normal, distance } of planes) {
        const speed = dot(normal, ray.d);
        const gap = distance - dot(normal, ray.o);
        if (Math.abs(speed) < 1e-12) {
          if (gap < 0) return;
          continue;
        }
        const t = gap / speed;
        if (speed < 0) {
          if (t > near) {
            near = t;
            face = normal;
          }
        } else far = Math.min(far, t);
      }
      if (!face || near > far || near < EPSILON || near >= ray.t) return;
      record(ray, shape, near, UPRIGHT, face[0], face[1], face[2]);
    },
  };
  return shape;
}

// --- Cena --------------------------------------------------------------------

/** Nó da árvore de caixas: descarta de uma vez as peças longe do raio. */
interface TreeNode {
  min: Vec;
  max: Vec;
  shapes?: readonly Shape[];
  children?: readonly [TreeNode, TreeNode];
}

/** Monta a árvore, dividindo as peças ao meio no lado mais comprido. */
function buildTree(shapes: readonly Shape[]): TreeNode {
  const edge = (pick: (...n: number[]) => number, key: 'min' | 'max'): Vec => [
    shapes.reduce((m, s) => pick(m, s[key][0]), shapes[0]![key][0]),
    shapes.reduce((m, s) => pick(m, s[key][1]), shapes[0]![key][1]),
    shapes.reduce((m, s) => pick(m, s[key][2]), shapes[0]![key][2]),
  ];
  const min = edge(Math.min, 'min');
  const max = edge(Math.max, 'max');
  if (shapes.length <= 3) return { min, max, shapes };
  const sizes = [0, 1, 2].map((i) => max[i]! - min[i]!);
  const axis = sizes.indexOf(Math.max(...sizes));
  const sorted = [...shapes].sort((a, b) => a.min[axis]! + a.max[axis]! - b.min[axis]! - b.max[axis]!);
  const half = sorted.length >> 1;
  return { min, max, children: [buildTree(sorted.slice(0, half)), buildTree(sorted.slice(half))] };
}

/** O raio cruza a caixa do nó antes do que já encontrou? */
function crosses(ray: Ray, { min, max }: TreeNode): boolean {
  let near = 0;
  let far = ray.t;
  for (let i = 0; i < 3; i++) {
    const inverse = 1 / (ray.d[i]! || 1e-12);
    const t0 = (min[i]! - ray.o[i]!) * inverse;
    const t1 = (max[i]! - ray.o[i]!) * inverse;
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
    if (near > far) return false;
  }
  return true;
}

/** Procura o encontro mais próximo. Com `any`, para no primeiro: para sombra basta saber se há algo. */
function search(ray: Ray, node: TreeNode, any: boolean): void {
  if (!crosses(ray, node)) return;
  if (node.shapes) {
    for (const shape of node.shapes) shape.trace(ray);
    return;
  }
  for (const child of node.children!) {
    search(ray, child, any);
    if (any && ray.hit) return;
  }
}

/** Sombra mais fraca que isto não aparece. */
const FAINT = 0.08;

/** Área fotografada, em pixels do jogo, com o centro do tile em (0, 0). */
export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Uma foto: RGBA de 0 a 1, em luz linear e com a cor já multiplicada pela transparência. */
export interface Photo {
  width: number;
  height: number;
  data: Float32Array;
}

/**
 * Fotografa o modelo. `zoom` é quantos pixels da foto valem 1 do jogo. O chão
 * fica transparente e guarda só a sombra, que assim cai sobre a grama ou a
 * estrada de verdade. Sem `shadow`, nem isso: é para quem está no ar.
 */
export function photograph(shapes: readonly Shape[], frame: Frame, zoom: number, grid = 8, shadow = true): Photo {
  const width = frame.width * zoom;
  const height = frame.height * zoom;
  const data = new Float32Array(width * height * 4);
  const tree = buildTree(shapes);
  let random = randomizer(7);
  const ray: Ray = { o: [0, 0, 0], d: [0, 0, 0], t: 0, n: [0, 0, 0], hit: null };

  /** Lança um raio de `(x, y, z)` e diz se algo o bloqueia até `reach`. */
  const blocked = (x: number, y: number, z: number, dx: number, dy: number, dz: number, reach: number): boolean => {
    ray.o[0] = x;
    ray.o[1] = y;
    ray.o[2] = z;
    ray.d[0] = dx;
    ray.d[1] = dy;
    ray.d[2] = dz;
    ray.t = reach;
    ray.hit = null;
    search(ray, tree, true);
    return ray.hit !== null;
  };

  /** Quanto do sol chega: 0 ou 1. O sol é um disco, e a média de muitos raios dá a sombra macia. */
  const sunlight = (x: number, y: number, z: number): number => {
    const blur = 0.05;
    const [a, b, c] = [SUN[0] + (random() - 0.5) * blur, SUN[1] + (random() - 0.5) * blur, SUN[2] + (random() - 0.5) * blur];
    return blocked(x, y, z, a, b, c, 9) ? 0 : 1;
  };

  /** A luz que vem do céu (ou rebate do chão) por uma direção sorteada em volta da normal. */
  const ambient = (x: number, y: number, z: number, n: Vec): Rgb => {
    const angle = random() * Math.PI * 2;
    const height = random() * 2 - 1;
    const ring = Math.sqrt(1 - height * height);
    const [dx, dy, dz] = normalize([n[0] + ring * Math.cos(angle), n[1] + ring * Math.sin(angle), n[2] + height * 0.999]);
    if (blocked(x, y, z, dx, dy, dz, 1.2)) return [0.045, 0.04, 0.035];
    return dz < 0 ? BOUNCE_COLOR : mix(scale(SKY_COLOR, 0.72), SKY_COLOR, dz);
  };

  const samples = grid * grid;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      // Semente por pixel: o que não muda entre dois quadros sai idêntico, não
      // chuvisca na animação e o PNG guarda a repetição quase de graça.
      random = randomizer(py * width + px);
      let [r, g, b, alpha] = [0, 0, 0, 0];
      let [shade, ground] = [0, 0];
      for (let s = 0; s < samples; s++) {
        const sx = (frame.x + (px + ((s % grid) + random()) / grid) / zoom) / PIXELS;
        const sy = -(frame.y + (py + (Math.floor(s / grid) + random()) / grid) / zoom) / PIXELS;
        for (let i = 0; i < 3; i++) {
          ray.o[i] = RIGHT[i]! * sx + UP[i]! * sy - VIEW[i]! * 6;
          ray.d[i] = VIEW[i]!;
        }
        const [ox, oy, oz] = ray.o;
        ray.t = -oz / VIEW[2]; // até o chão
        ray.hit = null;
        search(ray, tree, false);
        const { t } = ray;
        // O TypeScript não vê que `search` preenche `hit`.
        const hit = ray.hit as Shape | null;
        const [x, y, z] = [ox + VIEW[0] * t, oy + VIEW[1] * t, oz + VIEW[2] * t];

        if (!hit) {
          if (!shadow) continue;
          // Chão: só escurece, na medida da luz que falta.
          const sun = sunlight(x, y, 1e-4) * SUN[2] * SUN_COLOR[1];
          const sky = ambient(x, y, 1e-4, [0, 0, 1])[1];
          ground++;
          shade += 0.72 * Math.max(0, 1 - (sun + sky) / (SUN[2] * SUN_COLOR[1] + SKY_COLOR[1] * 0.9));
          continue;
        }

        const n: Vec = [ray.n[0], ray.n[1], ray.n[2]];
        const { material } = hit;
        const [cr, cg, cb] = material.color(x, y, z);
        const lift = 2e-3;
        const [lx, ly, lz] = [x + n[0] * lift, y + n[1] * lift, z + n[2] * lift];
        const facing = dot(n, SUN);
        const sun = facing > 0 ? facing * sunlight(lx, ly, lz) : 0;
        const sky = ambient(lx, ly, lz, n);
        let shine = 0;
        if (material.shine && sun > 0) {
          const halfway = normalize([SUN[0] - VIEW[0], SUN[1] - VIEW[1], SUN[2] - VIEW[2]]);
          shine = material.shine * Math.max(0, dot(n, halfway)) ** 30;
        }
        const glow = material.glow ?? [0, 0, 0];
        // O brilho de cada raio é limitado: um ponto estourado sozinho viraria um pixel branco.
        r += Math.min(1, cr * (sun * SUN_COLOR[0] + sky[0]) + shine + glow[0]);
        g += Math.min(1, cg * (sun * SUN_COLOR[1] + sky[1]) + shine + glow[1]);
        b += Math.min(1, cb * (sun * SUN_COLOR[2] + sky[2]) + shine + glow[2]);
        alpha += 1;
      }
      // Descarta a penumbra quase invisível: ela se espalha até a borda da foto e,
      // cortada ali, desenharia um quadrado escuro em volta da construção.
      alpha += Math.max(0, shade - ground * FAINT) / (1 - FAINT);
      const at = (py * width + px) * 4;
      data[at] = r / samples;
      data[at + 1] = g / samples;
      data[at + 2] = b / samples;
      data[at + 3] = alpha / samples;
    }
  }
  return { width, height, data };
}
