// Playful replies for photos that are not the sky. The context comes from simple colour
// statistics, the camera tilt and the hour; the line is picked at random from that context.
// Heuristics only: a guess at what the photo shows, never a claim about the person.
import { area, SIDE } from "./classifier";

export type SceneKind = "orang" | "bawah" | "malam" | "gelap" | "silau" | "hijau" | "hangat" | "plafon" | "barang" | "mendatar" | "umum";
export type SceneHints = { elevation?: number; hour?: number };
export type Quip = { kind: SceneKind; text: string };

const lines: Record<SceneKind, string[]> = {
  orang: [
    "Wajahnya cerah, tapi kami lebih tertarik ke langit di belakangmu.",
    "Ini jelas bukan Cumulus. Kecuali Cumulus sekarang punya alis.",
    "Swafoto terdeteksi. Awannya mungkin sedang bersembunyi di belakang kepalamu.",
    "Model kami hafal sepuluh jenis awan. Sayangnya, kamu tidak termasuk.",
    "Pose bagus. Sekarang coba pose yang sama, tapi kameranya menghadap ke langit.",
    "Kalau ini awan, berarti awan baru saja belajar tersenyum.",
  ],
  bawah: [
    "Kamera menunduk {sudut} ke bawah. Awan jarang tinggal di lantai, apalagi di meja makan.",
    "Langit ada di arah sebaliknya. Iya, yang di atas itu.",
    "Sudut {sudut} di bawah cakrawala. Ini pengamatan awan atau inspeksi ubin?",
    "Kecuali kamu sedang di dalam pesawat, awan biasanya tidak ada di bawah kaki.",
    "Gravitasi menarik ponselmu ke bawah. Lawan sedikit, angkat ke langit.",
  ],
  malam: [
    "Sudah {jam}. Awan juga butuh cahaya untuk difoto. Coba lagi besok pagi.",
    "Langit malam memang romantis, tapi model kami tidak bisa melihat dalam gelap.",
    "Jam {jam}, dan yang terlihat hanya hitam. Awannya mungkin sudah tidur.",
    "Kami bukan teleskop. Untuk awan, tunggu matahari terbit dulu.",
  ],
  gelap: [
    "Gelap gulita. Bahkan model kami tidak bisa melihat awan dengan mata tertutup.",
    "Ini foto langit atau foto bagian dalam saku? Kami sungguh tidak bisa membedakannya.",
    "Terlalu gelap. Awannya mungkin ada, tapi sedang bersembunyi dengan sangat baik.",
    "Kamera menangkap kegelapan yang sangat artistik. Sayang, bukan awan.",
    "Lensanya tertutup jari, atau langitnya memang sedang berduka?",
  ],
  silau: [
    "Silau sekali. Kamu memotret matahari atau menguji ketahanan sensor kamera?",
    "Cahayanya terlalu bersemangat sampai awannya hilang.",
    "Putih semua. Ini awan, kertas HVS, atau layar dengan kecerahan maksimal?",
    "Jangan tatap matahari langsung. Kameramu juga punya perasaan.",
  ],
  hijau: [
    "Banyak hijau. Pohonnya bagus, tapi ini katalog awan, bukan katalog tanaman.",
    "Daun bukan awan, walaupun sama-sama bisa bergoyang ditiup angin.",
    "Kami melihat rumput dan pepohonan. Langitnya kelihatannya sedang izin.",
    "Hijau royo-royo. Awannya ada di atas pucuk pohon itu.",
  ],
  hangat: [
    "Kelihatannya menggugah selera, tapi model kami hanya makan foto awan.",
    "Ini lebih cocok untuk ulasan kuliner daripada katalog awan.",
    "Warnanya hangat dan menggoda. Awan biasanya lebih pucat dan kurang gurih.",
    "Kalau ini makanan, semoga enak. Kalau ini awan, langitmu sedang sangat aneh.",
    "Kami tidak menilai rasa. Kami menilai awan, dan di sini tidak ada awan.",
  ],
  plafon: [
    "Langit-langit kamar bukan langit. Namanya saja yang mirip.",
    "Sepertinya kamu di dalam ruangan. Awan jarang masuk tanpa izin.",
    "Plafon terdeteksi. Langitnya tidak akan ke mana-mana, keluarlah sebentar.",
    "Lampu dan kipas angin bukan Cirrus, meskipun sama-sama di atas kepala.",
    "Langkah pertama memotret awan: buka pintu.",
  ],
  barang: [
    "Ini lebih mirip lantai dan barang-barang daripada langit. Awan jarang tergeletak di bawah.",
    "Kami melihat benda-benda, bukan awan. Awan tidak pernah lupa dirapikan.",
    "Sudut pandang yang menarik, tapi terlalu dekat ke tanah. Awan mulai dari ratusan meter di atas kepala.",
    "Foto ini lebih cocok untuk katalog barang daripada katalog awan.",
    "Langitnya ada di arah yang berlawanan. Coba angkat kameranya, pelan-pelan saja.",
    "Barang-barang ini tidak akan melayang jadi awan, seberapa lama pun ditunggu.",
  ],
  mendatar: [
    "Kamera mengarah hampir lurus ke depan. Orang, gedung, dan pohon memang menarik, tapi belum setinggi awan.",
    "Kamera mengarah {posisi}. Angkat lebih tinggi, awannya menunggu di atas sana.",
    "Yang di depan itu cakrawala. Awan lebih suka posisi yang lebih tinggi.",
    "{Posisi}? Awan biasanya ada di atas kepala, bukan setinggi mata.",
  ],
  umum: [
    "Kami sudah melihat dengan saksama. Ini bukan langit, dan kami cukup yakin soal itu.",
    "Foto yang menarik. Sayangnya, satu-satunya yang kami pahami adalah awan.",
    "Model kami bingung, dan itu jarang terjadi.",
    "Ini mungkin karya seni. Tapi untuk identifikasi awan, kami butuh langit.",
    "Tidak ada awan yang terlihat. Kecuali awan sedang menyamar dengan sangat baik.",
  ],
};

type Stats = { mean: number; dark: number; clipped: number; blue: number; green: number; warm: number; neutral: number; skinCenter: number; skinEdge: number; texture: number };

export function sceneStats(pixels: Uint8Array): Stats {
  if (pixels.length !== area * 3) throw Error("Ukuran bingkai tidak sesuai.");
  let light = 0, dark = 0, clipped = 0, blue = 0, green = 0, warm = 0, neutral = 0, skin = 0, center = 0, edgeSkin = 0, texture = 0;
  const luma = (k: number) => 0.299 * pixels[3 * k] + 0.587 * pixels[3 * k + 1] + 0.114 * pixels[3 * k + 2];
  for (let i = 0; i < area; i++) {
    const r = pixels[3 * i], g = pixels[3 * i + 1], b = pixels[3 * i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    light += y;
    if (y < 45) dark++;
    if (y > 250) clipped++;
    if (b > r + 18 && b >= g - 6) blue++;
    if (g > r + 10 && g > b + 10) green++;
    if (r > 120 && r > g + 15 && g > b + 5) warm++;
    if (y >= 45 && Math.max(r, g, b) - Math.min(r, g, b) < 28) neutral++;
    const x = i % SIDE, row = (i - x) / SIDE;
    if (x > 0 && row > 0) texture += Math.abs(y - luma(i - 1)) + Math.abs(y - luma(i - SIDE));
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const isSkin = y > 60 && cb >= 77 && cb <= 127 && cr >= 137 && cr <= 173;
    if (x >= SIDE / 4 && x < SIDE * 3 / 4 && row >= SIDE / 5 && row < SIDE * 4 / 5) {
      center++;
      if (isSkin) skin++;
    } else if (isSkin) edgeSkin++;
  }
  return { mean: light / area, dark: dark / area, clipped: clipped / area, blue: blue / area, green: green / area,
    warm: warm / area, neutral: neutral / area, skinCenter: skin / center, skinEdge: edgeSkin / (area - center),
    texture: texture / ((SIDE - 1) * (SIDE - 1)) };
}

export function sceneKind(stats: Stats, hints: SceneHints = {}): SceneKind {
  const { elevation, hour } = hints;
  if (elevation !== undefined && elevation <= -15) return "bawah";
  if (stats.dark > 1 / 3 || stats.mean < 40) return hour !== undefined && (hour >= 19 || hour < 5) ? "malam" : "gelap";
  if (stats.clipped > 1 / 3) return "silau";
  // A face fills the middle more than the edges; a plate of food or a warm wall fills everything.
  if (stats.skinCenter > 0.25 && stats.skinEdge < stats.skinCenter * 0.6) return "orang";
  if (stats.green > 0.3) return "hijau";
  if (stats.warm > 0.3 && stats.blue < 0.06) return "hangat";
  // Grey without blue: a bright, smooth, evenly lit frame reads as a ceiling; anything darker or
  // busier reads as a floor or objects, so the reply does not assume which way the camera faced.
  if (stats.blue < 0.05 && stats.neutral > 0.35) {
    return stats.mean > 150 && stats.texture < 8 && stats.dark < 0.1 ? "plafon" : "barang";
  }
  if (elevation !== undefined && elevation < 20) return "mendatar";
  return "umum";
}

const last = new Map<SceneKind, number>();

// Picks a line for the context, never the same one twice in a row.
export function quipFor(kind: SceneKind, hints: SceneHints = {}, random = Math.random): string {
  const pool = lines[kind];
  let index = Math.floor(random() * pool.length) % pool.length;
  if (pool.length > 1 && index === last.get(kind)) index = (index + 1) % pool.length;
  last.set(kind, index);
  const clock = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  const degrees = hints.elevation === undefined ? undefined : Math.round(hints.elevation);
  const angle = degrees === undefined ? "beberapa derajat" : Math.abs(degrees) + "°";
  // Says which side of the horizon the lens points, so a negative tilt never reads as upward.
  const position = degrees === undefined ? "terlalu rendah" : degrees === 0 ? "tepat ke cakrawala"
    : Math.abs(degrees) + "° " + (degrees < 0 ? "di bawah" : "di atas") + " cakrawala";
  return pool[index].replace("{jam}", "pukul " + clock).replace("{sudut}", angle)
    .replace("{posisi}", position).replace("{Posisi}", position[0].toUpperCase() + position.slice(1));
}

export function sceneQuip(pixels: Uint8Array, hints: SceneHints = {}, random = Math.random): Quip {
  const kind = sceneKind(sceneStats(pixels), hints);
  return { kind, text: quipFor(kind, hints, random) };
}

export const quipLines = lines;
