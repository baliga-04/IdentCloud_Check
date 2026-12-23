// Extended catalog entries for the Katalog page. Terms follow the WMO International Cloud Atlas
// (https://cloudatlas.wmo.int); heights are typical for the tropics. Photos are the licensed
// Wikimedia Commons files listed in public/credits.txt.
export type Photo = { src: string; credit: string; license: string; source: string };
export type CloudDetail = {
  abbr: string;
  latin: string;
  height: string;
  made: string;
  weather: string;
  species: string[];
  lookalikes: { name: string; how: string }[];
  fact: string;
  photos: Photo[];
};

const commons = (file: string) => "https://commons.wikimedia.org/wiki/File:" + file;

export const details: Record<string, CloudDetail> = {
  Cirrus: {
    abbr: "Ci", latin: "Dari bahasa Latin cirrus, “ikal rambut” atau “jumbai”.",
    height: "7–14 km", made: "Kristal es",
    weather: "Tidak menurunkan hujan sampai ke tanah. Cirrus berkait yang makin rapat dan menebal bisa menandakan perubahan cuaca.",
    species: ["fibratus", "uncinus", "spissatus", "castellanus", "floccus"],
    lookalikes: [
      { name: "Cirrostratus", how: "Cirrostratus berupa selaput yang menyatu dan sering membentuk halo. Serat Cirrus masih terpisah satu sama lain." },
      { name: "Cirrocumulus", how: "Cirrocumulus tersusun dari butiran kecil, bukan untaian serat." },
    ],
    fact: "Ekor melengkung pada Cirrus uncinus adalah kristal es yang jatuh lalu tertiup angin dengan kecepatan berbeda di tiap ketinggian.",
    photos: [
      { src: "/clouds/cirrus.webp", credit: "PiccoloNamek", license: "CC BY-SA 3.0", source: commons("CirrusField-color.jpg") },
      { src: "/clouds/practice/cirrus.webp", credit: "kevinlyfellow", license: "Domain publik", source: commons("Cirrus_Clouds.jpg") },
    ],
  },
  Cirrocumulus: {
    abbr: "Cc", latin: "Gabungan cirrus (jumbai) dan cumulus (tumpukan).",
    height: "7–12 km", made: "Kristal es, kadang tetes air yang sangat dingin",
    weather: "Tidak menurunkan hujan. Biasanya berumur pendek dan cepat berubah bentuk.",
    species: ["stratiformis", "lenticularis", "castellanus", "floccus"],
    lookalikes: [
      { name: "Altocumulus", how: "Butiran Altocumulus lebih besar, selebar 1–3 jari pada lengan terentang, dan punya sisi berbayang. Butiran Cirrocumulus lebih kecil dari satu jari dan tanpa bayangan." },
      { name: "Cirrus", how: "Cirrus berupa serat dan untaian, bukan butiran." },
    ],
    fact: "Pola butirannya yang rapi sering disebut “langit sisik ikan”.",
    photos: [
      { src: "/clouds/cirrocumulus.webp", credit: "LivingShadow", license: "CC BY-SA 3.0", source: commons("Cirrocumulus_20040830.jpg") },
      { src: "/clouds/practice/cirrocumulus.webp", credit: "Mozaika2 (potongan)", license: "CC BY-SA 3.0", source: commons("Cirrocumulos_clouds.JPG") },
    ],
  },
  Cirrostratus: {
    abbr: "Cs", latin: "Gabungan cirrus (jumbai) dan stratus (hamparan).",
    height: "7–12 km", made: "Kristal es",
    weather: "Tidak menurunkan hujan. Di lintang menengah sering mendahului hujan dalam 12–24 jam. Di tropis sering berasal dari landasan Cumulonimbus yang menyebar.",
    species: ["fibratus", "nebulosus"],
    lookalikes: [
      { name: "Altostratus", how: "Di balik Altostratus, matahari tampak seperti di balik kaca buram dan bayangan benda di tanah menghilang. Cirrostratus cukup tipis sehingga bayangan masih terlihat dan halo bisa muncul." },
      { name: "Cirrus", how: "Cirrus berupa serat terpisah, sedangkan Cirrostratus menutup langit sebagai selaput." },
    ],
    fact: "Lingkaran cahaya 22° di sekitar matahari atau bulan (halo) hampir selalu menandakan Cirrostratus.",
    photos: [
      { src: "/clouds/cirrostratus.webp", credit: "The Great Cloudwatcher", license: "CC BY-SA 3.0", source: commons("Cirrostratus_with_mock_sun.jpg") },
      { src: "/clouds/practice/cirrostratus.webp", credit: "Rémi Guillot (potongan)", license: "CC BY-SA 3.0", source: commons("Nuage_cirrostratus.jpg") },
    ],
  },
  Altocumulus: {
    abbr: "Ac", latin: "Dari altus (tinggi) dan cumulus (tumpukan). Dalam istilah WMO berarti awan lapisan menengah.",
    height: "2–7 km", made: "Sebagian besar tetes air, kadang kristal es",
    weather: "Jarang menurunkan hujan. Altocumulus castellanus (bermenara) di pagi hari bisa menandakan potensi badai pada sore harinya.",
    species: ["stratiformis", "lenticularis", "castellanus", "floccus", "volutus"],
    lookalikes: [
      { name: "Cirrocumulus", how: "Butiran Cirrocumulus lebih kecil dan tanpa bayangan." },
      { name: "Stratocumulus", how: "Gumpalan Stratocumulus lebih besar, lebih dari tiga jari pada lengan terentang, dan letaknya lebih rendah." },
    ],
    fact: "Altocumulus lenticularis yang berbentuk lensa di dekat pegunungan sering dikira piring terbang.",
    photos: [
      { src: "/clouds/altocumulus.webp", credit: "Bidgee", license: "CC BY-SA 3.0", source: commons("Altocumulus.jpg") },
      { src: "/clouds/practice/altocumulus.webp", credit: "Rollcloud (potongan)", license: "CC BY 3.0", source: commons("Altocumulusclouds.jpg") },
    ],
  },
  Altostratus: {
    abbr: "As", latin: "Dari altus (tinggi) dan stratus (hamparan).",
    height: "2–7 km", made: "Campuran tetes air dan kristal es, tebalnya bisa beberapa kilometer",
    weather: "Bisa menurunkan hujan ringan atau gerimis yang merata. Jika terus menebal dan turun, Altostratus dapat berubah menjadi Nimbostratus.",
    species: [],
    lookalikes: [
      { name: "Cirrostratus", how: "Cirrostratus lebih tipis, masih menyisakan bayangan di tanah, dan bisa membentuk halo." },
      { name: "Nimbostratus", how: "Nimbostratus lebih gelap, dasarnya lebih rendah dan menurunkan hujan terus-menerus." },
    ],
    fact: "Altostratus tidak punya spesies dalam klasifikasi WMO, hanya varietas seperti translucidus (tembus cahaya) dan opacus (pekat).",
    photos: [
      { src: "/clouds/altostratus.webp", credit: "Famartin", license: "CC BY-SA 4.0", source: commons("2020-12-31_16_06_58_Altostratus_with_a_wavy_undulating_base_above_the_Dulles_section_of_Sterling%2C_Loudoun_County%2C_Virginia.jpg") },
      { src: "/clouds/practice/altostratus.webp", credit: "Kr-val", license: "Domain publik", source: commons("Altostratus_se.jpg") },
    ],
  },
  Nimbostratus: {
    abbr: "Ns", latin: "Dari nimbus (awan hujan) dan stratus (hamparan).",
    height: "Dasar 0,5–3 km, tebal hingga lapisan menengah", made: "Tetes air, tetes hujan, dan kristal es",
    weather: "Menurunkan hujan atau gerimis merata yang bisa berlangsung berjam-jam. Biasanya tanpa petir.",
    species: [],
    lookalikes: [
      { name: "Stratus", how: "Stratus lebih tipis dan terang, biasanya hanya menurunkan gerimis." },
      { name: "Cumulonimbus", how: "Hujan dari Cumulonimbus deras tetapi singkat dan sering disertai petir. Hujan Nimbostratus lebih tenang dan lama." },
    ],
    fact: "Meski dasarnya rendah, WMO menggolongkan Nimbostratus sebagai awan lapisan menengah karena tubuhnya yang tebal.",
    photos: [
      { src: "/clouds/nimbostratus.webp", credit: "LivingShadow (Simon), koreksi warna oleh Togabi", license: "CC BY-SA 3.0", source: commons("Ns1.jpg") },
      { src: "/clouds/practice/nimbostratus.webp", credit: "YuRi YuZi (potongan)", license: "CC BY-SA 4.0", source: commons("Nimbostratus_clouds.jpg") },
    ],
  },
  Stratocumulus: {
    abbr: "Sc", latin: "Gabungan stratus (hamparan) dan cumulus (tumpukan).",
    height: "0,4–2 km", made: "Tetes air",
    weather: "Paling banyak menurunkan gerimis ringan. Sering muncul pada hari yang mendung tetapi kering.",
    species: ["stratiformis", "lenticularis", "castellanus", "floccus", "volutus"],
    lookalikes: [
      { name: "Altocumulus", how: "Altocumulus lebih tinggi sehingga gumpalannya tampak lebih kecil." },
      { name: "Stratus", how: "Stratus rata tanpa gumpalan yang jelas." },
    ],
    fact: "Stratocumulus termasuk awan yang paling sering menutupi lautan di seluruh dunia.",
    photos: [
      { src: "/clouds/stratocumulus.webp", credit: "Rollcloud", license: "Domain publik", source: commons("Flat_Stratocumulus_Cloud.jpg") },
      { src: "/clouds/practice/stratocumulus.webp", credit: "Делфина (potongan)", license: "CC BY-SA 4.0", source: commons("Stratocumulus_clouds.JPG") },
    ],
  },
  Stratus: {
    abbr: "St", latin: "Dari bahasa Latin stratus, “terhampar”.",
    height: "0–0,8 km", made: "Tetes air",
    weather: "Bisa menurunkan gerimis halus dan mengurangi jarak pandang.",
    species: ["nebulosus", "fractus"],
    lookalikes: [
      { name: "Nimbostratus", how: "Nimbostratus lebih gelap dan menurunkan hujan yang lebih lebat." },
      { name: "Stratocumulus", how: "Stratocumulus punya gumpalan atau gulungan, sedangkan Stratus rata." },
    ],
    fact: "Kabut yang terangkat dari permukaan tanah berubah menjadi Stratus. Puncak bukit sering hilang di dalamnya.",
    photos: [
      { src: "/clouds/stratus.webp", credit: "kallerna", license: "CC BY-SA 4.0", source: commons("Stratus_clouds_Vodno_4.jpg") },
      { src: "/clouds/practice/stratus.webp", credit: "The Great Cloudwatcher", license: "CC BY-SA 3.0", source: commons("Stratus_cloud.jpg") },
    ],
  },
  Cumulus: {
    abbr: "Cu", latin: "Dari bahasa Latin cumulus, “tumpukan”.",
    height: "Dasar 0,4–2 km, puncak hingga sekitar 4 km", made: "Tetes air",
    weather: "Cumulus kecil (humilis) menandakan cuaca cerah. Cumulus yang menjulang (congestus) bisa menurunkan hujan singkat.",
    species: ["humilis", "mediocris", "congestus", "fractus"],
    lookalikes: [
      { name: "Stratocumulus", how: "Stratocumulus menyatu dalam lapisan yang lebar, sedangkan Cumulus berdiri terpisah." },
      { name: "Cumulonimbus", how: "Puncak Cumulus masih bulat dan tegas. Jika puncaknya mulai berserat atau melebar seperti landasan, itu Cumulonimbus." },
    ],
    fact: "Di Indonesia, Cumulus biasanya mulai tumbuh menjelang siang ketika matahari memanaskan permukaan tanah.",
    photos: [
      { src: "/clouds/cumulus.webp", credit: "Kr-val", license: "Domain publik", source: commons("Cumulusmediocrissweden.jpg") },
      { src: "/clouds/practice/cumulus.webp", credit: "Dominiktesla", license: "CC BY-SA 3.0", source: commons("Cumulus_Clouds.JPG") },
    ],
  },
  Cumulonimbus: {
    abbr: "Cb", latin: "Gabungan cumulus (tumpukan) dan nimbus (awan hujan).",
    height: "Dasar 0,4–2 km, puncak 12–16 km di tropis", made: "Tetes air, kristal es, dan butiran es",
    weather: "Hujan lebat, petir, angin kencang, kadang hujan es dan puting beliung. Jika mendengar guntur, segera cari tempat berlindung.",
    species: ["calvus", "capillatus"],
    lookalikes: [
      { name: "Cumulus", how: "Cumulus congestus masih punya puncak bulat yang tegas, tanpa serat es dan tanpa petir." },
      { name: "Nimbostratus", how: "Nimbostratus berupa lapisan rata tanpa menara, dengan hujan yang lebih tenang." },
    ],
    fact: "Puncaknya yang melebar seperti landasan (incus) terbentuk saat awan menabrak lapisan tropopause dan menyebar ke samping.",
    photos: [
      { src: "/clouds/cumulonimbus.webp", credit: "Kamil Nowacki", license: "CC BY-SA 4.0", source: commons("Cumulonimbus_incus_over_Warsaw%2C_Poland.jpg") },
      { src: "/clouds/practice/cumulonimbus.webp", credit: "Bidgee", license: "CC BY 3.0", source: commons("Cumulonimbus_incus_cloud.jpg") },
    ],
  },
};

export const slug = (name: string) => "awan-" + name.toLowerCase();
