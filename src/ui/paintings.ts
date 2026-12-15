/**
 * Period battle paintings used as backgrounds (battle select, loading screen) and credited in About.
 * All are public domain: painted before 1931 and the painters died more than 70 years ago (all but Lady
 * Butler, d. 1933, more than 100); Commons tags the scans PD-Art. The pixel-art
 * PNGs in public/paintings/ are made from the Commons scans by tools/paintings/pixelate.ts.
 */

export interface Painting {
  /** File stem: public/paintings/<id>.png */
  id: string;
  /** Battle id from public/battles/index.json; absent for the general (menu) painting. */
  battle?: string;
  title: string;
  /** English title when `title` is in another language. */
  titleEn?: string;
  painter: string;
  /** Painter's life dates, e.g. "1846–1933". */
  painterLife: string;
  year: string;
  /** Holding collection. */
  collection: string;
  /** Commons file page (credit link). */
  commons: string;
  /** Commons file name, for the conversion tool's download. */
  commonsFile: string;
  /** Licence as tagged on Commons. */
  license: string;
  /** CSS object-position: the part of the painting kept when it is cropped to the screen. */
  focus: string;
}

export const PAINTINGS: readonly Painting[] = [
  {
    id: 'campagne-de-france',
    title: '1814, Campagne de France',
    titleEn: 'The French Campaign, 1814',
    painter: 'Ernest Meissonier',
    painterLife: '1815–1891',
    year: '1864',
    collection: "Musée d'Orsay, Paris",
    commons: 'https://commons.wikimedia.org/wiki/File:Jean-Louis-Ernest_Meissonier-Campagne_de_France.jpg',
    commonsFile: 'Jean-Louis-Ernest Meissonier-Campagne de France.jpg',
    license: 'Public domain (PD-Art, PD-old-auto-expired)',
    focus: '50% 40%',
  },
  {
    id: 'waterloo',
    battle: 'waterloo',
    title: 'Scotland Forever!',
    painter: 'Elizabeth Thompson, Lady Butler',
    painterLife: '1846–1933',
    year: '1881',
    collection: 'Leeds Art Gallery',
    commons: 'https://commons.wikimedia.org/wiki/File:Scotland_Forever!.jpg',
    commonsFile: 'Scotland Forever!.jpg',
    license: 'Public domain (PD-Art, PD-old-auto-expired)',
    focus: '50% 50%',
  },
  {
    id: 'austerlitz',
    battle: 'austerlitz',
    title: "La bataille d'Austerlitz, 2 décembre 1805",
    titleEn: 'The Battle of Austerlitz, 2 December 1805',
    painter: 'François Gérard',
    painterLife: '1770–1837',
    year: '1810',
    collection: 'Château de Versailles',
    commons: "https://commons.wikimedia.org/wiki/File:La_bataille_d'Austerlitz._2_decembre_1805_(Fran%C3%A7ois_G%C3%A9rard).jpg",
    commonsFile: "La bataille d'Austerlitz. 2 decembre 1805 (François Gérard).jpg",
    license: 'Public domain (PD-Art, PD-old-100-expired)',
    focus: '60% 40%',
  },
  {
    id: 'borodino',
    battle: 'borodino',
    title: 'Bataille de la Moskowa, 7 septembre 1812',
    titleEn: 'The Battle of Borodino (Moskva), 7 September 1812',
    painter: 'Louis-François Lejeune',
    painterLife: '1775–1848',
    year: '1822',
    collection: 'Château de Versailles',
    commons: 'https://commons.wikimedia.org/wiki/File:Battle_of_Borodino_1812.png',
    commonsFile: 'Battle of Borodino 1812.png',
    license: 'Public domain (PD-Art, PD-old-100-1923)',
    focus: '50% 45%',
  },
  {
    id: 'leipzig',
    battle: 'leipzig',
    title: 'Battle of Leipzig, 2–7 October 1813 (Old Style)',
    painter: 'Alexander Sauerweid',
    painterLife: '1782–1844',
    year: '1844',
    collection: 'Military Historical Museum of Artillery, Engineers and Signal Corps, St Petersburg',
    commons: 'https://commons.wikimedia.org/wiki/File:Sauerweid_A.I._Battle_of_Leipzig,_from_2_to_7_october_1813.jpg',
    commonsFile: 'Sauerweid A.I. Battle of Leipzig, from 2 to 7 october 1813.jpg',
    license: 'Public domain (PD-Art, PD-old-auto-expired)',
    focus: '50% 50%',
  },
];

/** The general painting, shown before a battle is chosen and for battles without their own. */
export const DEFAULT_PAINTING: Painting = PAINTINGS[0]!;

/** The painting for a battle, or the default. */
export function paintingFor(battle: string | null | undefined): Painting {
  return PAINTINGS.find((p) => p.battle === battle) ?? DEFAULT_PAINTING;
}

/** URL of the pixel-art PNG under the site root (`import.meta.env.BASE_URL` without the trailing slash). */
export function paintingUrl(root: string, p: Painting): string {
  return `${root}/paintings/${p.id}.png`;
}

/** One-line credit: "Scotland Forever! (1881), Elizabeth Thompson, Lady Butler. Leeds Art Gallery." */
export function paintingCredit(p: Painting): string {
  return `${p.title} (${p.year}), ${p.painter}. ${p.collection}.`;
}
