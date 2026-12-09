export interface BuiltinStation {
  key: string;
  name: string;
  description: string;
  url: string;
}

export const BUILTIN_STATIONS: BuiltinStation[] = [
  {
    key: "lofi",
    name: "Groove Salad (Lofi & Chill)",
    description: "Ambient/downtempo beats and chill grooves (SomaFM)",
    url: "https://ice2.somafm.com/groovesalad-128-mp3",
  },
  {
    key: "synthwave",
    name: "The Trip (Synthwave & Progressive)",
    description: "Driving electronic & synthwave rhythms (SomaFM)",
    url: "https://ice2.somafm.com/thetrip-128-mp3",
  },
  {
    key: "jazz",
    name: "Sonic Universe (Nu-Jazz)",
    description: "Transcending the world of jazz with avant-garde grooves (SomaFM)",
    url: "https://ice2.somafm.com/sonicuniverse-128-mp3",
  },
  {
    key: "ambient",
    name: "Drone Zone (Deep Ambient)",
    description: "Served best chilled, safe with most medications (SomaFM)",
    url: "https://ice2.somafm.com/dronezone-128-mp3",
  },
  {
    key: "vaporwave",
    name: "Vaporwaves (80s / Chillwave)",
    description: "All Vaporwave. All the time. (SomaFM)",
    url: "https://ice2.somafm.com/vaporwaves-128-mp3",
  },
];

export function findStation(query: string): BuiltinStation | null {
  const normalized = query.trim().toLowerCase();
  return (
    BUILTIN_STATIONS.find(
      (s) => s.key === normalized || s.name.toLowerCase().includes(normalized),
    ) ?? null
  );
}