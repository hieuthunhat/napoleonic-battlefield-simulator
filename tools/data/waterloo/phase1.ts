/**
 * Phase 1, 11:00-13:30: deployment of both armies, Reille's attack on Hougoumont (to the north-gate break-in,
 * Woodford's relief and Saltoun's recovery of the great orchard), the Grand Battery deploying and opening, and
 * d'Erlon's corps formed in columns behind it. The Prussians are not yet on the map (Bülow's advance guard is at
 * Chapelle-Saint-Lambert, off the east edge), nor is Chassé (Braine-l'Alleud, off the west edge).
 *
 * Narrative and times: Siborne (1844; Arber ed. 1900), chapters IX-XI, unless a keyframe says otherwise.
 */
import { ESTIMATED } from '../lib/builder';
import { along, bearing, local, rel, type Vec } from '../lib/geo';
import { src, type Dep, type Waterloo } from './common';

/** D'Erlon's ridge, from the summit behind La Belle Alliance north-east towards Frischermont. */
const R1: Vec[] = [[2680, 2960], [3000, 2800], [3400, 2600], [3800, 2380], [4180, 2180]];
/** Reille's line, from La Belle Alliance west and round Hougoumont at 300-440 yards to the Nivelles road. */
const R2: Vec[] = [[2540, 3010], [2200, 3130], [1850, 3330], [1550, 3420], [1250, 3350], [1050, 3180], [950, 2950]];
/** The intervening ridge east of the Charleroi road, 600-800 yards from the Allied line (Siborne). */
export const GB_RIDGE: Vec[] = [[2560, 2350], [3300, 2290], [3890, 2150]];

/** The Grand Battery, from the left (on the Charleroi road) to the right. 12-pdrs on the left (Siborne). */
export const GRAND_BATTERY = [
  'fr-i-art-12pdr', 'fr-ii-art-12pdr', 'fr-vi-art-12pdr',
  'fr-guard-art-12pdr1', 'fr-guard-art-12pdr2', 'fr-guard-art-12pdr3',
  'fr-i-1div-art', 'fr-i-2div-art', 'fr-i-3div-art', 'fr-i-4div-art',
];
/**
 * Layout: 80 guns at the renderer's 20 m a gun need 1,600 m and the ridge has ~1,350, so the ten batteries stand
 * in five pairs, one battery on the crest and its partner GB_SECOND_LINE metres behind it. The pairs leave four
 * ~110 m intervals (and the east end) through which d'Erlon's columns advance, as they did through the guns.
 */
const GB_START = 80; // first pair's centre, metres along GB_RIDGE from the chaussée
const GB_PAIR_SPACING = 270;
const GB_SECOND_LINE = 40; // metres behind the crest for the second battery of each pair
/** Centres (metres along GB_RIDGE) of the intervals between the pairs, west to east, plus the east end. */
export const GB_GAPS = [215, 485, 755, 1025, 1294];
/** Time of the "Grand Battery in position" event: every battery's march must end by then. */
const GB_IN_POSITION = '12:45';

/** A point `back` metres behind the Grand Battery ridge at `s` metres along it (towards the French side). */
export function behindGb(s: number, back: number): Vec {
  const { p } = along(GB_RIDGE, s);
  return [p[0] + back * 0.17, p[1] + back * 0.985];
}

/** Point and facing on a deployment line: facing is the line's left (`left`) or right normal. */
function onLine(poly: Vec[], s: number, side: 'left' | 'right'): { p: Vec; f: number } {
  const { p, dir } = along(poly, s);
  return { p, f: (dir + (side === 'left' ? 270 : 90)) % 360 };
}

function allied(w: Waterloo): void {
  const g = w.g;
  const deps: Dep[] = [
    // Hill's right: Mitchell on the plateau west of the Nivelles road; Clinton's division in reserve
    { id: 'br-4div-4bde', pos: [1080, 2250], facing: 215, formation: 'column', note: "Mitchell's brigade: light troops along the Hougoumont avenue and the hollow way, the rest in support west of the Nivelles road" },
    { id: 'br-2div-3bde', pos: [1450, 1520], facing: 200, formation: 'column', note: "Adam's brigade between Merbe-Braine and the Nivelles road" },
    { id: 'br-2div-1kglbde', pos: [1250, 2000], facing: 205, formation: 'column', note: 'Du Plat: open column near the foot of the slope to the Nivelles road' },
    { id: 'br-2div-3hanbde', pos: [950, 1150], facing: 180, formation: 'column', note: "Halkett's Hanoverians in contiguous close columns by Merbe-Braine" },
    { id: 'br-2div-art-bolton', pos: [1060, 2100], facing: 205, formation: 'battery' },
    { id: 'br-2div-art-sympher', pos: [1000, 1980], facing: 205, formation: 'battery' },
    { id: 'al-cav-art-webbersmith', pos: [900, 2050], facing: 200, formation: 'battery', note: "Webber Smith's troop with Clinton's division, lower down the slope west of the Nivelles road" },
    { id: 'al-cav-art-mercer', pos: [1250, 1560], facing: 195, formation: 'battery', note: "Mercer's troop in reserve" },
    // second line: cavalry from the right
    { id: 'br-cav-5bde', pos: [1480, 1950], facing: 200, formation: 'column', note: "Grant's brigade near the Nivelles road" },
    { id: 'br-cav-3bde', pos: [1680, 1900], facing: 195, formation: 'column' },
    { id: 'br-cav-1hanbde', pos: [1680, 1745], facing: 195, formation: 'column', note: 'Cumberland Hussars formed in rear of Dörnberg' },
    { id: 'br-cav-7bde', pos: [1900, 1760], facing: 190, formation: 'column', note: 'In rear of the right of Alten' },
    { id: 'al-cav-art-bull', pos: [1500, 1700], facing: 195, formation: 'battery' },
    // Cooke's Guards en échiquier on the crest, Coldstream on the right and most advanced
    { id: 'br-1div-2bde-coldstream-2', pos: [1330, 2270], facing: 200, formation: 'column', morale: 85 },
    { id: 'br-1div-2bde-3gds-2', pos: [1460, 2210], facing: 200, formation: 'column', morale: 85 },
    { id: 'br-1div-1bde-1gds-3', pos: [1640, 2120], facing: 195, formation: 'column', morale: 85 },
    { id: 'br-1div-1bde-1gds-2', pos: [1530, 2050], facing: 195, formation: 'column', morale: 85, note: 'In right rear of the 3rd Bn, on the reverse slope' },
    { id: 'br-1div-art-sandham', pos: [1450, 2300], facing: 200, formation: 'battery' },
    { id: 'br-1div-art-kuhlmann', pos: [1760, 2060], facing: 195, formation: 'battery' },
    // Hougoumont: Guards light companies relieved in the wood by the Nassauers and Hanoverians shortly before 11:30
    { id: 'br-1div-2bde-ltcoys', pos: g.at('hg-house'), facing: 200, formation: 'garrison', morale: 85, note: "Macdonell's light companies (Coldstream and 3rd Guards) hold the buildings and gardens of Hougoumont, loopholed and with platforms along the walls" },
    { id: 'br-1div-1bde-ltcoys', pos: g.at('hg-great-orchard'), facing: 150, formation: 'open-order', morale: 85, note: "Saltoun's light companies in the great orchard" },
    { id: 'nl-2div-2bde-nassau2-1', pos: [1400, 2960], facing: 205, formation: 'open-order', morale: 75, note: '1/2nd Nassau holds the wood' },
    { id: 'br-3div-1hanbde-hougoumont', pos: [1545, 3075], facing: 190, formation: 'open-order', morale: 75, note: 'Hanoverian Feldjäger company and 100 men of Lüneburg in the wood' },
    // Alten's division, right to left: C. Halkett (more forward), Kielmansegge, Ompteda (left on the chaussée)
    { id: 'br-3div-5bde', pos: [1880, 1920], facing: 195, formation: 'column' },
    { id: 'br-3div-1hanbde', pos: [2080, 1800], facing: 190, formation: 'column' },
    { id: 'br-3div-art-lloyd', pos: [1990, 1930], facing: 190, formation: 'battery' },
    { id: 'br-3div-art-cleeves', pos: [2230, 1880], facing: 185, formation: 'battery', note: "Cleeves' battery in front of Alten's division" },
    { id: 'br-3div-2kglbde-1lt', pos: [2405, 1690], facing: 185, formation: 'column', note: 'A little in rear of the cross road, left on the Charleroi road' },
    { id: 'br-3div-2kglbde-1lt-det', pos: [2405, 1650], facing: 185, formation: 'column' },
    { id: 'br-3div-2kglbde-5line', pos: [2320, 1700], facing: 185, formation: 'column' },
    { id: 'br-3div-2kglbde-5line-ltcoy', pos: [2320, 1668], facing: 185, formation: 'column' },
    { id: 'br-3div-2kglbde-8line', pos: [2360, 1625], facing: 185, formation: 'column', note: 'Second line, fronting the interval between the 1st Light and 5th Line' },
    { id: 'br-3div-2kglbde-2lt', pos: g.at('lhs-yard'), facing: 180, formation: 'garrison', morale: 85, note: "Baring's 2nd Light Bn holds La Haye Sainte: three companies in the orchard, two in the buildings, one in the garden" },
    { id: 'na-bde', pos: [2000, 1700], facing: 190, formation: 'column', morale: 70, note: "Kruse's Nassauers in second and third line behind Kielmansegge and Halkett" },
    { id: 'br-cav-1bde', pos: [2250, 1500], facing: 180, formation: 'line', note: 'Household Brigade right of the Charleroi road, in rear of Alten' },
    { id: 'al-cav-art-ramsay', pos: [2250, 1400], facing: 180, formation: 'battery' },
    // Picton's division and Bylandt east of the chaussée (Siborne: Bylandt deployed on the exterior slope)
    { id: 'al-reserve-art-ross', pos: [2500, 1690], facing: 175, formation: 'battery', confidence: ESTIMATED },
    { id: 'br-5div-8bde', pos: [2650, 1610], facing: 170, formation: 'line', note: 'Kempt: line of battalion columns just behind the hedge of the Wavre road, right on the Charleroi road; 95th in the sandpit' },
    { id: 'nl-2div-1bde', pos: [2800, 1720], facing: 170, formation: 'line', morale: 65, note: "Bylandt deployed on the exterior slope (Siborne; some modern accounts have it already behind the hedge)" },
    { id: 'br-5div-art-rogers', pos: [2660, 1668], facing: 170, formation: 'battery', confidence: ESTIMATED },
    { id: 'nl-2div-art-bijleveld', pos: [2960, 1630], facing: 170, formation: 'battery', note: 'Half the battery with Bylandt behind the hedge, half with the Nassauers west of the Papelotte lane' },
    { id: 'br-5div-9bde', pos: [3010, 1430], facing: 170, formation: 'line', note: 'Pack: 200 yards behind the Wavre road, left on the knoll behind Best' },
    { id: 'br-6div-4hanbde', pos: [3265, 1460], facing: 165, formation: 'column', morale: 70, note: 'Best: Landwehr battalions of Lüneburg, Verden and Osterode in front line, Münden in reserve, behind the knoll' },
    { id: 'br-4div-art-rettberg', pos: [3140, 1610], facing: 165, formation: 'battery', note: 'On the knoll, a natural fieldwork' },
    { id: 'br-5div-5hanbde', pos: [3420, 1470], facing: 160, formation: 'column', morale: 70, note: 'Vincke: the left of the infantry, behind the junction of the Papelotte lane with the Wavre road' },
    { id: 'br-5div-art-braun', pos: [3420, 1600], facing: 160, formation: 'battery', confidence: ESTIMATED },
    { id: 'br-cav-2bde', pos: [2620, 1290], facing: 175, formation: 'line', note: 'Union Brigade left of the Charleroi road, in rear of Picton' },
    { id: 'al-cav-art-whinyates', pos: [2550, 1400], facing: 175, formation: 'battery', confidence: ESTIMATED },
    { id: 'br-cav-4bde', pos: [3500, 1330], facing: 165, formation: 'column', note: 'Vandeleur in columns of squadrons, right on a hedged lane' },
    { id: 'br-cav-6bde', pos: [3800, 1100], facing: 150, formation: 'line', note: 'Vivian on the extreme left, in rear of the Wavre road; picquet in Smohain' },
    { id: 'al-cav-art-gardiner', pos: [3700, 1260], facing: 155, formation: 'battery', confidence: ESTIMATED },
    // Saxe-Weimar's brigade in the Smohain valley
    { id: 'nl-2div-2bde-nassau2-2', pos: [3650, 1700], facing: 170, formation: 'column', morale: 70, note: 'On the exterior slope west of the lane from Papelotte' },
    { id: 'nl-2div-2bde-nassau2-3', pos: [4070, 1690], facing: 170, formation: 'garrison', morale: 70, note: "Papelotte farm. Siborne puts only this battalion's light company (Capt. Rettberg) in the farm and the rest on the slope west of the lane; with one OOB leaf the battalion is shown in the farm" },
    { id: 'nl-2div-2bde-oranjenassau-1', pos: rel(g.at('La Haie'), 10, -60), facing: 175, formation: 'garrison', morale: 70, note: 'Orange-Nassau holds La Haie and Smohain' },
    { id: 'nl-2div-2bde-oranjenassau-2', pos: g.at('Smohain'), facing: 180, formation: 'garrison', morale: 70 },
    { id: 'nl-2div-2bde-jager', pos: [4600, 1650], facing: 180, formation: 'open-order', morale: 70, confidence: ESTIMATED },
    // reserves
    { id: 'br-6div-10bde', pos: [2470, 960], facing: 175, formation: 'column', note: "Lambert's brigade, just arrived from Ghent, near Mont-Saint-Jean farm" },
    { id: 'br-6div-art-sinclair', pos: [2480, 1060], facing: 175, formation: 'battery', confidence: ESTIMATED },
    { id: 'al-reserve-art-beane', pos: [2200, 1150], facing: 180, formation: 'battery', confidence: ESTIMATED },
    { id: 'nl-cavdiv-hvbde', pos: [2050, 860], facing: 180, formation: 'column', morale: 70, note: "Collaert's division in rear of the centre, in the angle of the two chaussées" },
    { id: 'nl-cavdiv-1ltbde', pos: [1930, 1000], facing: 180, formation: 'column', morale: 70 },
    { id: 'nl-cavdiv-2ltbde', pos: [2150, 1000], facing: 180, formation: 'column', morale: 70 },
    { id: 'nl-cavdiv-art-petter', pos: [2000, 1100], facing: 180, formation: 'battery', confidence: ESTIMATED },
    { id: 'nl-cavdiv-art-gey', pos: [2330, 880], facing: 180, formation: 'battery', confidence: ESTIMATED },
    { id: 'bw-2bde', pos: [1750, 1050], facing: 185, formation: 'column', morale: 70, note: 'Brunswickers between Merbe-Braine and the Nivelles road, left on the road' },
    { id: 'bw-1bde', pos: [1600, 1080], facing: 185, formation: 'column', morale: 70 },
    { id: 'bw-cav', pos: [1430, 1100], facing: 185, formation: 'column', morale: 70 },
    { id: 'bw-art-heinemann', pos: [1620, 1200], facing: 185, formation: 'battery' },
    { id: 'bw-art-moll', pos: [1800, 1180], facing: 185, formation: 'battery' },
    { id: 'bw-advgd', pos: [700, 1050], facing: 200, formation: 'column', morale: 70, note: 'Detached to the right of Merbe-Braine' },
  ];
  w.deploy('11:00', deps.map((d) => ({ morale: 80, ...d })));
}

function french(w: Waterloo): void {
  const deps: Dep[] = [];
  const add = (id: string, pos: Vec, facing: number, formation: Dep['formation'], extra: Partial<Dep> = {}) =>
    deps.push({ id, pos, facing, formation, morale: 85, ...extra });
  const placeRow = (anchor: Vec, f: number, items: { id: string; formation: Dep['formation'] }[], gap: number, extra: Partial<Dep> = {}) => {
    for (const [id, p] of w.row(anchor, f, items, gap)) add(id, p, f, items.find((i) => i.id === id)!.formation, extra);
  };

  // I Corps: Quiot (Allix's division) next to La Belle Alliance, then Donzelot, Marcognet, Durutte opposite Papelotte.
  // Each division in two deployed lines 60 yards apart; its battery in front.
  const dErlon: [string, number][] = [['fr-i-1div', 227], ['fr-i-2div', 666], ['fr-i-3div', 1093], ['fr-i-4div', 1460]];
  for (const [div, s] of dErlon) {
    const { p, f } = onLine(R1, s, 'left');
    const note = div === 'fr-i-1div' ? "Modern order (Quiot's division by the road); Siborne puts Donzelot on the left" : undefined;
    add(`${div}-1bde`, p, f, 'line', { note });
    add(`${div}-2bde`, local(p, f, 0, 55), f, 'line');
    add(`${div}-art`, local(p, f, 0, -60), f, 'battery');
  }
  {
    const { p, f } = onLine(R1, 415, 'left');
    add('fr-i-art-12pdr', local(p, f, 0, -60), f, 'battery');
  }
  // Jacquinot in the valley on the right, Smohain and Frischermont in front; horse battery on his right
  add('fr-i-1cavdiv-1bde', [4380, 2200], 345, 'line');
  add('fr-i-1cavdiv-2bde', [4400, 2270], 345, 'line');
  add('fr-i-1cavdiv-art', [4560, 2230], 345, 'battery');
  // Milhaud's cuirassiers on a parallel ridge 200 yards behind the centre of I Corps; Guard light cavalry 200 yards further back
  {
    const { p, f } = onLine(R1, 917, 'left');
    placeRow(local(p, f, 0, 240), f, [{ id: 'fr-ivcav-13div-1bde', formation: 'line' }, { id: 'fr-ivcav-14div-1bde', formation: 'line' }], 40);
    placeRow(local(p, f, 0, 295), f, [
      { id: 'fr-ivcav-13div-art', formation: 'battery' }, { id: 'fr-ivcav-13div-2bde', formation: 'line' },
      { id: 'fr-ivcav-14div-2bde', formation: 'line' }, { id: 'fr-ivcav-14div-art', formation: 'battery' },
    ], 30);
    placeRow(local(p, f, 0, 475), f, [{ id: 'fr-guard-lcav-chass', formation: 'line' }], 0, { morale: 90 });
    placeRow(local(p, f, 0, 535), f, [
      { id: 'fr-guard-lcav-art1', formation: 'battery' }, { id: 'fr-guard-lcav-lanc', formation: 'line' }, { id: 'fr-guard-lcav-art2', formation: 'battery' },
    ], 30, { morale: 90 });
  }

  // II Corps: Bachelu from La Belle Alliance down into the valley, Foy facing the south of Hougoumont, Jérôme along its west
  {
    const { p, f } = onLine(R2, 220, 'right');
    add('fr-ii-5div-1bde', p, f, 'line');
    add('fr-ii-5div-2bde', local(p, f, 0, 55), f, 'line');
    add('fr-ii-5div-art', local(p, f, 0, -60), f, 'battery');
  }
  {
    const { p, f } = onLine(R2, 520, 'right');
    add('fr-ii-art-12pdr', local(p, f, 0, -60), f, 'battery');
  }
  const foy = onLine(R2, 920, 'right');
  placeRow(foy.p, foy.f, ['92-1', '92-2', '93-1', '93-2'].map((b) => ({ id: `fr-ii-9div-1bde-${b}`, formation: 'line' as const })), 12);
  add('fr-ii-9div-2bde', local(foy.p, foy.f, 0, 55), foy.f, 'line');
  {
    const o = onLine(R2, 1110, 'right');
    add('fr-ii-9div-art', local(o.p, o.f, 0, -60), o.f, 'battery');
  }
  const jer = onLine(R2, 1560, 'right');
  placeRow(jer.p, jer.f, ['1leg-1', '1leg-2', '1leg-3', '3lig-1', '3lig-2'].map((b) => ({ id: `fr-ii-6div-1bde-${b}`, formation: 'line' as const })), 12);
  placeRow(local(jer.p, jer.f, 0, 55), jer.f, ['2lig-1', '2lig-2', '2lig-3', '1lig-1', '1lig-2', '1lig-3'].map((b) => ({ id: `fr-ii-6div-2bde-${b}`, formation: 'line' as const })), 12);
  {
    const o = onLine(R2, 1880, 'right');
    add('fr-ii-6div-art', local(o.p, o.f, 0, -40), o.f, 'battery');
  }
  // Piré across the Nivelles road, three deployed lines on the reverse slope; horse battery on the height by the road
  add('fr-ii-2cavdiv-1bde', [620, 3300], 20, 'line');
  add('fr-ii-2cavdiv-2bde', [645, 3365], 20, 'line');
  add('fr-ii-2cavdiv-art', [690, 3170], 25, 'battery');
  // Kellermann 200 yards behind the centre of II Corps, horse batteries on the flanks; Guyot's Guard heavy cavalry behind him
  placeRow(local(foy.p, foy.f, 0, 235), foy.f, [
    { id: 'fr-iiicav-11div-art', formation: 'battery' }, { id: 'fr-iiicav-11div-1bde', formation: 'line' },
    { id: 'fr-iiicav-11div-2bde', formation: 'line' }, { id: 'fr-iiicav-12div-art', formation: 'battery' },
  ], 30);
  placeRow(local(foy.p, foy.f, 0, 290), foy.f, [{ id: 'fr-iiicav-12div-1bde', formation: 'line' }, { id: 'fr-iiicav-12div-2bde', formation: 'line' }], 30);
  placeRow(local(foy.p, foy.f, 0, 470), foy.f, [{ id: 'fr-guard-hcav-gren', formation: 'line' }], 0, { morale: 90 });
  placeRow(local(foy.p, foy.f, 0, 530), foy.f, [
    { id: 'fr-guard-hcav-art1', formation: 'battery' }, { id: 'fr-guard-hcav-drag', formation: 'line' }, { id: 'fr-guard-hcav-art2', formation: 'battery' },
  ], 30, { morale: 90 });

  // Lobau's two divisions in close column along the west side of the chaussée; batteries on their left flank
  add('fr-vi-19div-1bde', [2490, 3240], 0, 'column');
  add('fr-vi-19div-2bde', [2490, 3340], 0, 'column');
  add('fr-vi-20div-1bde', [2490, 3580], 0, 'column');
  add('fr-vi-20div-2bde', [2490, 3660], 0, 'column');
  add('fr-vi-19div-art', [2350, 3250], 0, 'battery');
  add('fr-vi-art-12pdr', [2350, 3400], 0, 'battery');
  add('fr-vi-20div-art', [2350, 3560], 0, 'battery');
  add('fr-vi-art-horse', [2370, 3690], 0, 'battery');
  // Domon and Subervie in close column on the other side of the road, horse batteries on their right
  add('fr-3cavdiv-1bde', [2760, 3240], 0, 'column');
  add('fr-3cavdiv-2bde', [2760, 3320], 0, 'column');
  add('fr-5cavdiv-1bde', [2760, 3420], 0, 'column');
  add('fr-5cavdiv-2bde', [2760, 3510], 0, 'column');
  add('fr-3cavdiv-art', [2890, 3280], 0, 'battery');
  add('fr-5cavdiv-art', [2890, 3470], 0, 'battery');

  // The Imperial Guard in front of Rossomme: lines of battalions 20 yards apart, the chaussée between the two halves
  const guard = { morale: 95, confidence: ESTIMATED, note: undefined as string | undefined };
  const W = 2470;
  const E = 2720;
  add('fr-guard-gren-3', [W, 3850], 0, 'column', { ...guard, note: 'Middle Guard; the order of the six lines is not given by Siborne' });
  add('fr-guard-chass-3', [E, 3850], 0, 'column', guard);
  add('fr-guard-gren-4', [W, 3905], 0, 'column', guard);
  add('fr-guard-chass-4', [E, 3905], 0, 'column', guard);
  add('fr-guard-gren-2', [W, 3965], 0, 'column', guard);
  add('fr-guard-chass-2', [E, 3965], 0, 'column', guard);
  add('fr-guard-gren-1', [W, 4030], 0, 'column', guard);
  add('fr-guard-chass-1', [E, 4030], 0, 'column', guard);
  add('fr-guard-yg-1bde', [W, 4130], 0, 'column', guard);
  add('fr-guard-yg-2bde', [E, 4130], 0, 'column', guard);
  add('fr-guard-gren-art1', [2250, 3880], 0, 'battery', guard);
  add('fr-guard-chass-art1', [2250, 3990], 0, 'battery', guard);
  add('fr-guard-yg-art1', [2250, 4100], 0, 'battery', guard);
  add('fr-guard-gren-art2', [2900, 3880], 0, 'battery', guard);
  add('fr-guard-chass-art2', [2900, 3990], 0, 'battery', guard);
  add('fr-guard-yg-art2', [2900, 4100], 0, 'battery', guard);
  add('fr-guard-art-12pdr1', [2250, 4240], 0, 'battery', guard);
  add('fr-guard-art-12pdr2', [2420, 4240], 0, 'battery', guard);
  add('fr-guard-art-12pdr3', [2730, 4240], 0, 'battery', guard);
  add('fr-guard-art-12pdr4', [2900, 4240], 0, 'battery', guard);
  w.deploy('11:00', deps);
}

/** Bauduin, Soye and Gauthier against Hougoumont; the garrison; Woodford; the batteries round the post. */
function hougoumont(w: Waterloo): void {
  const { b, g } = w;
  const sib = src('siborne');
  const sa = src('sibAdkin');
  const L = (n: string) => `fr-ii-6div-1bde-${n}`;
  const S = (n: string) => `fr-ii-6div-2bde-${n}`;
  const F = (n: string) => `fr-ii-9div-1bde-${n}`;
  const MAC = 'br-1div-2bde-ltcoys';
  const SAL = 'br-1div-1bde-ltcoys';
  const NAS = 'nl-2div-2bde-nassau2-1';
  const HAN = 'br-3div-1hanbde-hougoumont';
  const COLD = 'br-1div-2bde-coldstream-2';

  // 11:25-11:35 Bauduin: the right of Jérôme's division advances on the SW boundary of the wood and extends into skirmishers
  for (const id of [L('1leg-1'), L('1leg-2'), L('1leg-3'), L('3lig-1'), L('3lig-2')]) b.hold(id, '11:25', { state: 'marching', formation: 'column', src: sib });
  b.kf(L('1leg-1'), '11:35', { confidence: 'reconstructed', pos: [1265, 3010], facing: 50, formation: 'open-order', state: 'engaged', src: sib, note: 'The 1er Léger extends into a line of skirmishers against the wood' });
  b.kf(L('1leg-2'), '11:35', { confidence: 'reconstructed', pos: [1320, 3100], facing: 45, formation: 'open-order', state: 'engaged', src: sib });
  b.kf(L('1leg-3'), '11:35', { confidence: 'reconstructed', pos: [1430, 3185], facing: 30, formation: 'open-order', state: 'engaged', src: sib });
  b.kf(L('3lig-1'), '11:35', { confidence: 'reconstructed', pos: [1185, 3175], facing: 40, state: 'holding', src: sib, note: 'Supporting column' });
  b.kf(L('3lig-2'), '11:35', { confidence: 'reconstructed', pos: [1265, 3235], facing: 40, state: 'holding', src: sib });
  b.hold(NAS, '11:33', { state: 'engaged', src: sib });
  b.hold(HAN, '11:33', { state: 'engaged', src: sib });
  // 11:50 into the wood, driving the Nassauers and Hanoverian riflemen
  b.kf(L('1leg-1'), '11:50', { confidence: 'reconstructed', pos: [1340, 2990], men: 320, morale: 80, src: sib, note: 'Into the wood; General Bauduin is killed leading the brigade' });
  b.kf(L('1leg-2'), '11:50', { confidence: 'reconstructed', pos: [1425, 3060], men: 320, src: sib });
  b.kf(L('1leg-3'), '11:50', { confidence: 'reconstructed', pos: [1535, 3110], facing: 10, men: 325, src: sib });
  b.kf(L('3lig-1'), '11:50', { confidence: 'reconstructed', pos: [1215, 3150], state: 'marching', src: sib });
  b.kf(L('3lig-2'), '11:50', { confidence: 'reconstructed', pos: [1330, 3180], state: 'marching', src: sib });
  b.hold(L('3lig-2'), '12:10', { state: 'marching', src: sib });
  b.kf(NAS, '11:50', { confidence: 'reconstructed', pos: [1440, 2905], men: 820, morale: 60, src: sib, note: 'Driven back through the wood' });
  b.kf(HAN, '11:50', { confidence: 'reconstructed', pos: [1585, 2965], facing: 210, men: 260, morale: 55, src: sib });
  // 11:55-12:05 the Guards light companies relieve them and clear much of the wood; Nassau to the garden, Hanoverians behind
  b.hold(SAL, '11:30', { state: 'holding', src: sib });
  b.hold(SAL, '11:58', { src: sib });
  b.hold(MAC, '11:30', { state: 'holding', src: sib });
  b.hold(MAC, '11:49', { src: sib });
  b.kf(MAC, '11:55', { confidence: ESTIMATED, pos: g.at('hg-west-lane'), formation: 'open-order', facing: 205, state: 'marching', waypoints: [g.at('hg-north-gate'), [1215, 2752]], src: sib });
  b.kf(SAL, '12:04', { confidence: 'reconstructed', pos: [1545, 3010], facing: 190, state: 'engaged', src: sib, note: 'Saltoun dashes into the wood to relieve the Nassauers and Hanoverians' });
  b.kf(MAC, '12:00', { confidence: 'reconstructed', pos: [1310, 2930], facing: 205, state: 'engaged', src: sib, note: 'Into the wood with Saltoun; a few men stay in the buildings (not shown: one OOB leaf)' });
  b.kf(NAS, '11:51', { confidence: ESTIMATED, formation: 'column', state: 'marching', src: sib });
  b.kf(NAS, '11:56', { confidence: 'reconstructed', pos: g.at('hg-garden'), facing: 151, formation: 'garrison', state: 'holding', men: 800, morale: 65, src: sib, note: 'Withdrawn into the walled garden; loopholes and platforms along the wall' });
  b.kf(HAN, '12:02', { confidence: 'reconstructed', pos: g.at('hg-little-orchard'), facing: 190, formation: 'open-order', state: 'rallying', men: 240, morale: 50, waypoints: [[1700, 2800], [1680, 2570], [1430, 2580]], src: sib });
  b.hold(HAN, '12:15', { state: 'holding', morale: 55, src: sib });
  b.hold(L('1leg-1'), '11:53', { src: sib });
  b.kf(L('1leg-1'), '12:05', { confidence: 'reconstructed', pos: [1290, 3045], men: 305, morale: 70, src: sib, note: 'Checked and pushed back to the edge of the wood' });
  b.kf(L('1leg-2'), '12:05', { confidence: 'reconstructed', pos: [1375, 3140], men: 305, morale: 70, src: sib });
  b.kf(L('1leg-3'), '12:05', { confidence: 'reconstructed', pos: [1495, 3190], men: 310, morale: 70, src: sib });
  // 12:05-12:25 Jérôme sends Soye's brigade; part of Foy's division attacks the front (Gauthier)
  for (const n of ['1lig-1', '1lig-2', '1lig-3', '2lig-1', '2lig-2', '2lig-3']) b.hold(S(n), '12:05', { state: 'marching', formation: 'column', src: sib });
  b.kf(S('1lig-1'), '12:25', { confidence: 'reconstructed', pos: [1260, 3115], facing: 30, state: 'engaged', src: sib, note: "Soye's brigade reinforces the attack on the wood" });
  b.kf(S('1lig-2'), '12:25', { confidence: 'reconstructed', pos: [1410, 3080], facing: 20, state: 'engaged', src: sib });
  b.hold(S('1lig-3'), '12:14', { src: sib });
  b.kf(S('1lig-3'), '12:25', { confidence: 'reconstructed', pos: [1490, 3060], waypoints: [[1290, 3255], [1490, 3160]], facing: 10, state: 'engaged', src: sib });
  b.kf(S('2lig-1'), '12:25', { confidence: 'reconstructed', pos: [1150, 2935], facing: 45, formation: 'open-order', state: 'engaged', src: sib, note: 'Against the right (west) of the buildings' });
  b.kf(S('2lig-2'), '12:25', { confidence: 'reconstructed', pos: [1125, 3040], facing: 40, state: 'holding', src: sib });
  b.kf(S('2lig-3'), '12:25', { confidence: 'reconstructed', pos: [1200, 3110], facing: 40, state: 'holding', src: sib });
  for (const n of ['92-1', '92-2', '93-1', '93-2']) b.hold(F(n), '12:05', { state: 'marching', formation: 'column', src: sib });
  b.kf(F('92-1'), '12:25', { confidence: 'reconstructed', pos: [1690, 3010], facing: 330, formation: 'open-order', state: 'engaged', src: sib, note: "Part of Foy's division attacks the front of Hougoumont, east of the wood" });
  b.kf(F('92-2'), '12:25', { confidence: 'reconstructed', pos: [1795, 2990], facing: 330, state: 'engaged', src: sib });
  b.kf(F('93-1'), '12:25', { confidence: 'reconstructed', pos: [1740, 3110], facing: 330, state: 'holding', src: sib });
  b.kf(F('93-2'), '12:25', { confidence: 'reconstructed', pos: [1830, 3080], facing: 330, state: 'holding', src: sib });
  // 12:20 the Guards light companies are driven out: Macdonell's to the lane and haystack west, Saltoun's to the orchard
  b.kf(L('1leg-1'), '12:20', { confidence: 'reconstructed', pos: [1230, 3000], facing: 20, men: 300, morale: 75, src: sib });
  b.kf(L('1leg-2'), '12:20', { confidence: 'reconstructed', pos: [1390, 2960], facing: 340, men: 300, morale: 75, src: sib });
  b.kf(L('1leg-3'), '12:20', { confidence: 'reconstructed', pos: [1490, 2950], facing: 330, men: 305, morale: 75, src: sib });
  b.hold(L('3lig-1'), '12:08', { state: 'marching', src: sib });
  b.kf(L('3lig-1'), '12:20', { confidence: 'reconstructed', pos: [1340, 3040], facing: 30, state: 'engaged', src: sib });
  b.kf(L('3lig-2'), '12:20', { confidence: 'reconstructed', pos: [1440, 3030], facing: 20, state: 'engaged', src: sib });
  b.kf(MAC, '12:20', { confidence: 'reconstructed', pos: g.at('hg-west-lane'), facing: 225, men: 190, src: sib, note: 'Forced out of the wood: into the lane west of the buildings and behind the haystack' });
  b.kf(MAC, '12:28', { confidence: ESTIMATED, formation: 'column', state: 'marching', men: 187, src: sib });
  b.kf(SAL, '12:20', { confidence: 'reconstructed', pos: g.at('hg-great-orchard'), facing: 160, men: 155, morale: 75, src: sib });
  b.hold(NAS, '12:20', { state: 'engaged', src: sib });
  // 12:25 the rush on the garden: the loopholed wall thirty yards behind the hedge
  b.kf(L('1leg-2'), '12:25', { confidence: 'reconstructed', pos: [1415, 2886], facing: 331, men: 290, src: sib, note: 'Rushes the garden and is cut down by fire from the loopholed wall' });
  b.kf(L('1leg-3'), '12:25', { confidence: 'reconstructed', pos: [1525, 2823], facing: 331, men: 295, src: sib });
  b.kf(L('1leg-2'), '12:40', { men: 255, morale: 50, state: 'wavering', confidence: ESTIMATED, src: sib });
  b.kf(L('1leg-3'), '12:40', { men: 265, morale: 55, confidence: ESTIMATED, src: sib });
  b.kf(NAS, '12:40', { men: 780, morale: 70, confidence: ESTIMATED, src: sib });
  b.kf(L('1leg-2'), '12:55', { pos: [1410, 2950], facing: 330, state: 'engaged', morale: 55, men: 250, confidence: ESTIMATED, src: sib, note: 'Back under cover of the hedge and trees, keeping up a popping fire' });
  b.kf(L('1leg-3'), '12:55', { pos: [1522, 2890], men: 260, confidence: ESTIMATED, src: sib });

  // 12:30-12:45 the north gate: Macdonell's men, outflanked, fall back into the yard; the French force the gate
  b.kf(L('1leg-1'), '12:30', { confidence: 'reconstructed', pos: [1185, 2835], facing: 30, men: 295, src: sib, note: "Jérôme's light troops go round the right (west) of the buildings" });
  b.kf(S('2lig-1'), '12:30', { confidence: 'reconstructed', pos: [1160, 2890], src: sib });
  b.kf(MAC, '12:33', { confidence: 'reconstructed', pos: [1299, 2770], facing: 200, formation: 'garrison', state: 'holding', men: 185, waypoints: [[1218, 2752], [1262, 2722]], src: sib, note: 'Outflanked, they withdraw into the great yard by the north gate and barricade it' });
  b.kf(L('1leg-1'), '12:34', { confidence: 'reconstructed', pos: [1232, 2728], facing: 130, formation: 'column', waypoints: [[1208, 2752]], src: sa });
  b.kf(L('1leg-1'), '12:36', { pos: [1236, 2718], meleeWith: [MAC], men: 290, src: sa, confidence: 'documented', note: 'The north gate is forced (traditionally by Sous-Lt Legros, "l\'Enfonceur", of the 1er Léger); the party inside is a few dozen men, not the battalion' });
  b.kf(MAC, '12:36', { pos: [1297, 2767], meleeWith: [L('1leg-1')], src: sa, confidence: 'documented', note: 'Struggle in the north yard' });
  b.kf(L('1leg-1'), '12:44', { meleeWith: [MAC], men: 262, src: sa, confidence: 'reconstructed' });
  b.kf(MAC, '12:44', { meleeWith: [L('1leg-1')], men: 178, src: sa, confidence: 'reconstructed' });
  b.kf(L('1leg-1'), '12:45', { confidence: 'reconstructed', pos: [1225, 2715], state: 'engaged', formation: 'open-order', facing: 330, morale: 60, src: sib, note: 'The gate is forced shut; every Frenchman inside is killed but a drummer boy' });
  b.kf(MAC, '12:45', { confidence: 'reconstructed', pos: [1299, 2770], state: 'engaged', morale: 85, src: sib, note: 'Macdonell, Wyndham, Gooch, Hervey and Sgt Graham close the gate' });
  // 12:45-13:00 the skirmishers pass round the rear of Hougoumont, over the avenue, and shoot up Webber Smith's battery
  b.kf(L('1leg-1'), '12:55', { confidence: 'reconstructed', pos: [1150, 2585], facing: 20, men: 255, waypoints: [[1170, 2690]], src: sib });
  b.kf(S('2lig-1'), '12:45', { confidence: 'reconstructed', pos: [1160, 2812], facing: 60, src: sib });
  b.kf(S('2lig-1'), '13:00', { confidence: 'reconstructed', pos: [1232, 2700], facing: 100, men: 520, src: sib, note: 'Supports gather by the wall of the farmyard and try the gate again' });
  // Woodford's four companies of the Coldstream (no separate leaf: the battalion moves; 4 companies went at first)
  b.hold(COLD, '13:00', { state: 'holding', src: sib });
  b.kf(COLD, '13:07', { confidence: 'reconstructed', pos: [1185, 2480], facing: 195, formation: 'line', state: 'engaged', src: sib, note: "Woodford's four companies come down to check the skirmishers (only part of the battalion at this stage)" });
  b.kf(L('1leg-1'), '13:05', { confidence: 'reconstructed', pos: [1160, 2640], facing: 10, formation: 'column', men: 250, morale: 50, src: sib, note: 'Falls back on the farmyard wall' });
  b.kf(COLD, '13:12', { confidence: 'reconstructed', pos: [1180, 2585], src: sib, note: 'Woodford charges; the French give way at once' });
  b.kf(L('1leg-1'), '13:12', { confidence: 'reconstructed', state: 'wavering', men: 245, morale: 40, src: sib });
  b.kf(L('1leg-1'), '13:20', { confidence: 'reconstructed', pos: [1090, 2840], state: 'rallying', men: 240, morale: 40, waypoints: [[1110, 2740]], src: sib });
  b.kf(S('2lig-1'), '13:12', { confidence: 'reconstructed', pos: [1205, 2712], state: 'wavering', men: 505, morale: 45, src: sib });
  b.kf(S('2lig-1'), '13:20', { confidence: 'reconstructed', pos: [1150, 2950], state: 'rallying', facing: 40, men: 500, morale: 45, src: sib });
  b.kf(COLD, '13:22', { confidence: 'reconstructed', pos: [1195, 2690], facing: 215, men: 935, src: sib, note: 'Part enters the farm by the side door in the lane; the rest hold the inclosures towards the Nivelles road' });
  b.hold(L('1leg-1'), '13:30', { state: 'holding', morale: 45, src: sib });
  b.hold(S('2lig-1'), '13:30', { state: 'holding', morale: 50, src: sib });
  b.kf(MAC, '13:10', { confidence: ESTIMATED, men: 176, src: sib, note: 'A grenadier climbing the gate is shot by Sgt Graham' });

  // 12:45-13:25 the great orchard: a column tries to turn the garden; Saltoun charges it; Foy's light troops push him back; he retakes the orchard
  b.kf(L('3lig-2'), '12:45', { confidence: 'reconstructed', pos: [1615, 2810], facing: 330, formation: 'column', state: 'engaged', men: 470, src: sib, note: 'Debouching from the wood into the orchard to turn the garden' });
  b.kf(SAL, '12:45', { confidence: 'reconstructed', facing: 170, src: sib });
  b.kf(SAL, '12:50', { confidence: 'reconstructed', pos: [1585, 2745], state: 'engaged', men: 150, src: sib, note: 'Saltoun charges the head of the column and drives it back into the wood' });
  b.kf(L('3lig-2'), '12:50', { confidence: 'reconstructed', state: 'wavering', men: 455, morale: 50, src: sib });
  b.kf(L('3lig-2'), '12:58', { confidence: 'reconstructed', pos: [1510, 2985], waypoints: [[1600, 2905]], state: 'rallying', men: 450, src: sib });
  b.hold(L('3lig-2'), '13:15', { state: 'holding', morale: 55, src: sib });
  b.kf(F('92-1'), '13:00', { confidence: 'reconstructed', pos: [1705, 2770], facing: 320, src: sib });
  b.kf(F('92-1'), '13:10', { confidence: 'reconstructed', pos: [1690, 2640], facing: 290, men: 395, src: sib, note: "Foy's light troops creep along the eastern hedge of the inclosures" });
  b.kf(F('92-2'), '13:00', { confidence: 'reconstructed', pos: [1720, 2860], facing: 320, formation: 'column', src: sib });
  b.kf(F('92-2'), '13:10', { confidence: 'reconstructed', pos: [1640, 2790], state: 'engaged', men: 400, src: sib, note: 'Direct attack on the front of the orchard' });
  b.kf(F('93-1'), '13:10', { confidence: 'reconstructed', pos: [1760, 2930], src: sib });
  b.kf(SAL, '13:00', { confidence: 'reconstructed', pos: g.at('hg-great-orchard'), src: sib });
  b.kf(SAL, '13:15', { confidence: 'reconstructed', pos: g.at('hg-hollow-way'), facing: 160, men: 135, morale: 60, src: sib, note: 'Gradually withdraws, tree by tree, to the hollow way in rear of the orchard' });
  b.kf(SAL, '13:25', { confidence: 'reconstructed', pos: g.at('hg-orchard-front'), facing: 160, men: 130, morale: 75, src: sib, note: 'Reinforced by two companies of the 3rd Guards along the hedge, Saltoun clears the orchard and reoccupies its front hedge' });
  b.kf(F('92-1'), '13:25', { confidence: 'reconstructed', pos: [1790, 2720], facing: 300, men: 385, morale: 55, src: sib, note: 'Driven down the outer hedge into the hollow' });
  b.kf(F('92-2'), '13:25', { confidence: 'reconstructed', pos: [1700, 2880], formation: 'column', men: 385, morale: 55, src: sib });

  // batteries round Hougoumont
  b.hold('br-1div-art-sandham', '11:35', { state: 'engaged', src: sib, confidence: 'documented', note: "Sandham's battery fires the first Allied shot, a howitzer shell over a column moving on Hougoumont" });
  b.hold('br-3div-art-cleeves', '11:38', { state: 'engaged', src: sib });
  b.hold('fr-ii-6div-art', '11:38', { state: 'engaged', src: sib });
  b.hold('fr-ii-9div-art', '11:40', { state: 'engaged', src: sib });
  b.hold('fr-ii-5div-art', '11:45', { state: 'engaged', src: sib });
  b.hold('br-1div-art-kuhlmann', '11:45', { state: 'engaged', src: sib, confidence: ESTIMATED });
  b.hold('br-3div-art-lloyd', '11:45', { state: 'engaged', src: sib, confidence: ESTIMATED });
  b.march('al-cav-art-bull', '11:35', '11:47', [[1585, 1900], [1580, 2120], [1560, 2230]], { facing: 195, state: 'engaged', src: sib, note: "Bull's howitzer troop, on the ridge in rear of the great orchard, shells the French out of the inclosures by the wood" }, { src: sib });
  // Kellermann's twelve horse guns pushed into the front line facing Hougoumont
  const lp = (s: number, back: number): Vec => {
    const o = onLine(R2, s, 'right');
    return local(o.p, o.f, 0, back);
  };
  b.march('fr-iiicav-11div-art', '11:38', '11:52', [lp(1270, 150), lp(1270, 0), lp(1230, -70)], { facing: 25, state: 'engaged', src: sib, note: 'Kellermann pushes his horse artillery into the front line facing Hougoumont' }, { src: sib });
  b.march('fr-iiicav-12div-art', '11:38', '11:50', [lp(600, 150), lp(600, 0), lp(660, -80)], { facing: 335, state: 'engaged', src: sib }, { src: sib });
  // Piré's horse battery duels with Bull, then Bolton, Sympher and Webber Smith
  b.hold('fr-ii-2cavdiv-art', '11:55', { state: 'engaged', src: sib });
  b.hold('br-2div-art-bolton', '12:05', { state: 'engaged', src: sib, note: "Two guns under Napier first, then the whole battery, fire up the valley at Jérôme's columns" });
  b.hold('br-2div-art-sympher', '12:08', { state: 'engaged', src: sib });
  b.hold('al-cav-art-webbersmith', '12:00', { state: 'engaged', src: sib });
  b.march('al-cav-art-webbersmith', '12:08', '12:20', [[1000, 2165], [1170, 2170], [1235, 2395]], { facing: 200, state: 'engaged', src: sib, note: 'Moves across the Nivelles road to the front of the extreme right of the first line' }, { src: sib });
  b.kf('al-cav-art-webbersmith', '12:56', { confidence: 'reconstructed', state: 'wavering', men: 160, morale: 45, src: sib, note: 'Skirmishers in the broken ground and high corn below kill gunners and horses' });
  b.kf('al-cav-art-webbersmith', '13:02', { confidence: 'reconstructed', pos: [1185, 2290], state: 'rallying', men: 155, morale: 50, src: sib, note: 'Withdrawn into a hollow way leading to the Nivelles road to refit' });
  b.hold('al-cav-art-webbersmith', '13:20', { state: 'holding', morale: 60, src: sib });
  // Adam moves up to the plateau when the attack on Hougoumont begins
  b.hold('br-2div-3bde', '11:35', { state: 'marching', src: sib });
  b.kf('br-2div-3bde', '11:50', { confidence: 'reconstructed', pos: [1180, 1830], facing: 205, state: 'holding', src: sib, note: 'Advanced beyond the cross road onto the plateau overlooking the Nivelles road' });
}

function grandBatteryAndDerlon(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  const sa = src('sibAdkin');
  // The batteries leave their stations from noon, in column of route. The Guard 12-pdrs and Lobau's come up the
  // chaussée from behind Rossomme (between the halves of the Guard, then between Lobau and Domon, past La Belle
  // Alliance); Reille's crosses behind Bachelu's front; I Corps' batteries come straight forward.
  // the Brussels-Charleroi chaussée (features.geojson road-brussels-charleroi), Rossomme to La Belle Alliance
  const road: Vec[] = [
    [2610, 4222], [2618, 4183], [2633, 4012], [2627, 3922], [2645, 3781], [2649, 3710], [2653, 3632], [2656, 3426],
    [2646, 3365], [2643, 3215], [2635, 3162], [2631, 3070], [2612, 2938], [2619, 2898], [2608, 2841],
  ];
  const fromRoad = (y: number): Vec[] => road.filter((q) => q[1] <= y);
  const routes: Record<string, { start: string; end: string; via: Vec[] }> = {
    'fr-vi-art-12pdr': { start: '11:46', end: '12:16', via: [[2440, 3470], [2600, 3470], ...fromRoad(3440)] },
    'fr-guard-art-12pdr2': { start: '11:42', end: '12:30', via: road },
    'fr-guard-art-12pdr3': { start: '11:48', end: '12:36', via: road },
    'fr-guard-art-12pdr1': { start: '11:55', end: '12:43', via: [[2400, 4262], ...road, [2700, 2420]] },
    'fr-i-art-12pdr': { start: '12:02', end: '12:28', via: [] },
    'fr-ii-art-12pdr': { start: '12:02', end: '12:34', via: [[2250, 2930], [2470, 2760]] },
  };
  // five pairs (crest + second line), intervals between them for the infantry (see GB_PAIR_SPACING)
  GRAND_BATTERY.forEach((id, i) => {
    const s = GB_START + GB_PAIR_SPACING * Math.floor(i / 2);
    const { p: crest } = along(GB_RIDGE, s);
    const f = bearing(crest, [crest[0] - 60, 1650]);
    const p = i % 2 ? local(crest, f, 0, GB_SECOND_LINE) : crest;
    const r = routes[id] ?? { start: '12:10', end: '12:35', via: [] as Vec[] };
    const guard = id.startsWith('fr-guard');
    if (b.minutes(r.end) > b.minutes(GB_IN_POSITION)) throw new Error(`${id} arrives after the 'in position' event`);
    b.march(id, r.start, r.end, [...r.via, p], {
      facing: f, state: 'holding', confidence: guard ? ESTIMATED : 'reconstructed', src: sa,
      note: i === 0 ? 'The Grand Battery forms on the intervening ridge, left on the Charleroi road (Siborne counts 74 guns; the ~80-gun account with three Guard 12-pdr companies is followed here)' : undefined,
    }, { src: sa });
    b.kf(id, '13:00', { confidence: 'reconstructed', state: 'engaged', morale: 85, src: sa, note: i === 0 ? 'The Grand Battery opens on the Allied centre and left' : undefined });
    b.kf(id, '13:30', { men: b.node(id).men - 5, confidence: ESTIMATED, src: sa });
  });

  // d'Erlon forms his divisions in columns and moves them up to the inner brow behind the guns: the first
  // brigade of each division leads, the second follows ten minutes later so the columns never telescope
  // each column stands behind an interval of the Grand Battery (Marcognet's 25e/45e brigade leads, Siborne)
  const col = behindGb;
  const forming: [string, Vec, number, boolean][] = [
    ['fr-i-1div-1bde', [2545, 2495], 350, true],
    ['fr-i-1div-2bde', col(GB_GAPS[0]!, 150), 350, false],
    ['fr-i-2div-1bde', col(GB_GAPS[1]!, 140), 350, true],
    ['fr-i-2div-2bde', col(GB_GAPS[1]!, 262), 350, false],
    // the 21e/46e (first line) move first to the rear slot; the 25e/45e pass north of them to the front slot
    ['fr-i-3div-1bde', col(GB_GAPS[2]!, 255), 355, true],
    ['fr-i-3div-2bde', col(GB_GAPS[2]!, 140), 355, false],
    ['fr-i-4div-1bde', col(GB_GAPS[3]!, 150), 5, true],
    ['fr-i-4div-2bde', col(GB_GAPS[4]!, 150), 10, true],
  ];
  for (const [id, pos, f, lead] of forming) {
    if (lead) {
      const k = b.last(id)!;
      b.hold(id, '12:35', { state: 'forming-up', src: sib });
      // a first-line brigade forms column a little ahead, clear of the second line
      const front = id.endsWith('-1bde');
      b.kf(id, '12:38', { pos: front ? local(k.pos as Vec, k.facing, 0, -50) : (k.pos as Vec), formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
    } else {
      b.hold(id, '12:45', { state: 'forming-up', formation: 'column', src: sib });
      b.hold(id, '12:50', { state: 'marching', src: sib });
    }
    const t2 = lead ? '13:00' : '13:10';
    b.kf(id, t2, { pos, facing: f, state: 'forming-up', confidence: 'reconstructed', src: sib, note: id === 'fr-i-1div-1bde' ? "Quiot's brigade forms by the chaussée to attack La Haye Sainte" : undefined });
    b.hold(id, '13:30', { morale: 85, src: sib, confidence: 'reconstructed', note: id === 'fr-i-2div-1bde' ? 'Formed in columns of deployed battalions behind the guns, ready to advance' : undefined });
  }
  // Allied guns answer; the most exposed battalions suffer
  for (const id of ['al-reserve-art-ross', 'br-5div-art-rogers', 'nl-2div-art-bijleveld', 'br-4div-art-rettberg', 'br-5div-art-braun']) {
    b.hold(id, '13:02', { state: 'engaged', confidence: ESTIMATED, src: sib });
  }
  // losses start when the Grand Battery opens: hold men and morale until 13:00
  for (const id of ['nl-2div-1bde', 'br-5div-8bde', 'br-5div-9bde', 'br-6div-4hanbde', 'nl-2div-art-bijleveld']) b.hold(id, '13:00', { src: sib });
  b.kf('nl-2div-1bde', '13:30', { men: 2440, morale: 55, confidence: ESTIMATED, src: sib, note: "Still deployed on the exterior slope under the Grand Battery (Siborne). Modern research (e.g. de Wit) holds that Bylandt had already been drawn back behind the hedge of the Ohain road; Siborne's position is followed" });
  b.kf('br-5div-8bde', '13:30', { men: 1895, confidence: ESTIMATED, src: sib });
  b.kf('br-5div-9bde', '13:30', { men: 1672, confidence: ESTIMATED, src: sib });
  b.kf('br-6div-4hanbde', '13:30', { men: 2565, confidence: ESTIMATED, src: sib });
  b.kf('nl-2div-art-bijleveld', '13:30', { men: 205, confidence: ESTIMATED, src: sib });
}

function rightFlankAndOutposts(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  // ~12:00 a French cavalry reconnaissance from the low ground by Papelotte; Best forms squares
  b.hold('br-6div-4hanbde', '11:56', { src: sib });
  b.kf('br-6div-4hanbde', '11:58', { confidence: 'reconstructed', formation: 'square', src: sib, note: 'Best forms battalion squares against the French cavalry (one OOB leaf, drawn by the renderer as a chequer of battalion sub-squares)' });
  b.hold('br-6div-4hanbde', '12:08', { src: sib });
  b.kf('br-6div-4hanbde', '12:10', { confidence: 'reconstructed', formation: 'column', src: sib, note: 'The cavalry gone, back into column' });
  b.hold('fr-i-1cavdiv-1bde', '11:48', { state: 'marching', formation: 'column', src: sib });
  b.kf('fr-i-1cavdiv-1bde', '12:00', { pos: [3470, 1860], facing: 320, state: 'holding', waypoints: [[3920, 2060]], confidence: ESTIMATED, src: sib, note: 'A strong reconnaissance to see whether the knoll held by Best and Rettberg is entrenched' });
  b.kf('fr-i-1cavdiv-1bde', '12:05', { state: 'marching', confidence: ESTIMATED, src: sib });
  b.kf('fr-i-1cavdiv-1bde', '12:20', { pos: [4380, 2200], facing: 345, formation: 'line', state: 'holding', waypoints: [[3920, 2060]], confidence: ESTIMATED, src: sib });
  // ~13:00 Domon and Subervie sent to the right, towards the Wood of Paris (they arrive in phase 2)
  // in parallel lanes, eastward behind Milhaud and the Guard light cavalry; artillery in column of route
  const lanes: [string, number][] = [
    ['fr-3cavdiv-1bde', 800], ['fr-3cavdiv-2bde', 800], ['fr-3cavdiv-art', 800],
    ['fr-5cavdiv-1bde', 800], ['fr-5cavdiv-2bde', 800], ['fr-5cavdiv-art', 800],
  ];
  for (const [id, dx] of lanes) {
    const arty = b.node(id).arm === 'artillery';
    const p = b.last(id)!.pos as Vec;
    b.hold(id, '13:10', { state: 'marching', src: src('sibHof') });
    b.hold(id, '13:11', { facing: arty ? 180 : 90, formation: arty ? 'battery' : 'column', state: 'marching', src: src('sibHof') });
    b.kf(id, '13:30', { pos: [p[0] + dx, p[1]], confidence: ESTIMATED, src: src('sibHof'), note: id === 'fr-3cavdiv-1bde' ? 'Domon and Subervie move off to the right to watch for the troops seen at Saint-Lambert' : undefined });
  }
}

function events(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  const sa = src('sibAdkin');
  b.event('11:00', "Both armies stand ready. Wellington's Anglo-Allied army holds the Mont-Saint-Jean ridge, with outposts in Hougoumont, La Haye Sainte, Papelotte, La Haie and Smohain; Napoleon's army is drawn up in three lines either side of La Belle Alliance. Chassé's Netherlands division guards Braine-l'Alleud, off the map to the west.", ['al-army', 'fr-army'], 'documented', sib);
  b.event('11:00', "The Prussians are not yet in sight: only the advance guard of Bülow's IV Corps has reached Chapelle-Saint-Lambert, off the map to the east; the rest of the corps is strung out on the march from Wavre.", ['pr-iv-corps'], 'documented', src('sibHof'));
  b.event('11:30', "Reille opens the battle at Hougoumont: a column from the right of Jérôme's division (Bauduin's brigade) advances on the south-west of the wood and spreads out into skirmishers.", ['fr-ii-6div-1bde', 'nl-2div-2bde-nassau2-1', 'br-3div-1hanbde-hougoumont'], 'documented', sib);
  b.event('11:35', "Sandham's battery fires the first Allied round, a howitzer shell over a French column; Cleeves' battery follows, Reille's batteries reply, and Kellermann pushes his horse guns forward against Hougoumont.", ['br-1div-art-sandham', 'br-3div-art-cleeves', 'fr-iiicav-11div-art', 'fr-iiicav-12div-art'], 'documented', sib);
  b.event('11:40', 'General Bauduin is killed early in the attack on the wood; Cubières takes over the 1er Léger.', ['fr-ii-6div-1bde'], 'reconstructed', src('adkin'));
  b.event('11:50', "The French skirmishers enter the wood and drive the Nassauers and Hanoverian riflemen before them. Bull's howitzer troop, just placed on the ridge behind the great orchard, shells them out of the inclosures over the defenders' heads.", ['fr-ii-6div-1bde', 'nl-2div-2bde-nassau2-1', 'br-3div-1hanbde-hougoumont', 'al-cav-art-bull'], 'documented', sib);
  b.event('12:00', 'The light companies of the Guards under Saltoun and Macdonell dash into the wood, relieve the Nassauers and Hanoverians and check the French.', ['br-1div-1bde-ltcoys', 'br-1div-2bde-ltcoys'], 'documented', sib);
  b.event('12:00', "French cavalry from the low ground by Papelotte reconnoitres the knoll held by Best and Rettberg. Best forms squares and the horsemen retire.", ['fr-i-1cavdiv-1bde', 'br-6div-4hanbde'], 'documented', sib);
  b.event('12:20', "Jérôme feeds in Soye's brigade and part of Foy's division attacks the front; the Guards light companies are forced out of the wood, Macdonell's to the lane and haystack west of the buildings, Saltoun's to the great orchard.", ['fr-ii-6div-2bde', 'fr-ii-9div-1bde', 'br-1div-1bde-ltcoys', 'br-1div-2bde-ltcoys'], 'documented', sib);
  b.event('12:25', 'French skirmishers rush what they take for the garden hedge and are cut down by fire from the loopholed garden wall thirty yards beyond it.', ['fr-ii-6div-1bde', 'nl-2div-2bde-nassau2-1'], 'documented', sib);
  b.event('12:36', "Outflanked west of the buildings, Macdonell's men fall back into the great yard by the north gate. The French force the gate (by tradition led by Sous-Lieutenant Legros of the 1er Léger) and a desperate struggle follows in the yard.", ['fr-ii-6div-1bde-1leg-1', 'br-1div-2bde-ltcoys'], 'documented', sa);
  b.event('12:45', 'Macdonell, Wyndham, Gooch, Hervey and Sergeant Graham of the Coldstream force the north gate shut. The Frenchmen inside are killed, all but a drummer boy.', ['br-1div-2bde-ltcoys', 'fr-ii-6div-1bde-1leg-1'], 'documented', sa);
  b.event(GB_IN_POSITION, 'The Grand Battery is in position on the ridge east of the Charleroi road, 600 to 800 yards from the Allied line, with the 12-pounders on the left by the road.', ['fr-i-art-12pdr', 'fr-ii-art-12pdr', 'fr-vi-art-12pdr', 'fr-guard-art-12pdr1', 'fr-guard-art-12pdr2', 'fr-guard-art-12pdr3', 'fr-i-1div-art', 'fr-i-2div-art', 'fr-i-3div-art', 'fr-i-4div-art'], 'reconstructed', sa);
  b.event('12:50', 'Lord Saltoun charges the head of a French column debouching from the wood into the great orchard and drives it back.', ['br-1div-1bde-ltcoys', 'fr-ii-6div-1bde-3lig-2'], 'documented', sib);
  b.event('12:56', "French skirmishers who have passed round the rear of Hougoumont shoot up Webber Smith's horse battery from the broken ground and high corn; it pulls back into a hollow way to refit.", ['fr-ii-6div-1bde-1leg-1', 'al-cav-art-webbersmith'], 'documented', sib);
  b.event('13:00', "Napoleon makes out troops near Saint-Lambert: Bülow's advance guard. Domon and Subervie are sent to the right, and Soult adds a postscript to his 1 p.m. letter urging Grouchy to come on.", ['fr-3cavdiv', 'fr-5cavdiv', 'pr-iv-corps'], 'documented', src('sibHof'));
  b.event('13:00', 'The Grand Battery opens on the Allied centre and left.', ['fr-i-art-12pdr', 'fr-ii-art-12pdr', 'fr-vi-art-12pdr', 'fr-guard-art-12pdr1', 'fr-guard-art-12pdr2', 'fr-guard-art-12pdr3', 'fr-i-1div-art', 'fr-i-2div-art', 'fr-i-3div-art', 'fr-i-4div-art'], 'reconstructed', sa);
  b.event('13:05', 'Four companies of the Coldstream under Woodford come down from the ridge, check the skirmishers, charge them away and enter Hougoumont by the side door; the rest hold the inclosures towards the Nivelles road.', ['br-1div-2bde-coldstream-2', 'fr-ii-6div-1bde-1leg-1', 'fr-ii-6div-2bde-2lig-1'], 'documented', sib);
  b.event('13:10', "The French supports try the north gate again; a grenadier who climbs it is shot by Sergeant Graham.", ['fr-ii-6div-2bde-2lig-1', 'br-1div-2bde-ltcoys'], 'documented', sib);
  b.event('13:15', "Foy's light troops creep along the eastern hedge while others attack the orchard in front; Saltoun falls back tree by tree to the hollow way. Two companies of the 3rd Guards come down the hedge to help him.", ['fr-ii-9div-1bde', 'br-1div-1bde-ltcoys'], 'documented', sib);
  b.event('13:25', "Saltoun retakes the great orchard. The orchard's front hedge, the garden wall, the lane and the avenue are now Hougoumont's outer line.", ['br-1div-1bde-ltcoys', 'fr-ii-9div-1bde'], 'documented', sib);
  b.event('13:30', "D'Erlon's four divisions stand in columns on the inner brow behind the guns, ready to attack. Wellington draws the most exposed battalions of his right wing back under shelter of the crest; Bylandt's brigade, by Siborne's account, is still deployed on the exterior slope east of the chaussée.", ['fr-i-corps', ...RIGHT_WING_PULLBACK.map((r) => r[0]), 'nl-2div-1bde'], 'documented', sib);
}

/** Front-line battalions of the right wing drawn back behind the crest (Siborne ch. XI): id, metres back. */
const RIGHT_WING_PULLBACK: [string, number][] = [
  ['br-1div-2bde-3gds-2', 60], ['br-1div-1bde-1gds-3', 60], ['br-3div-5bde', 60],
];

function rightWingPullBack(w: Waterloo): void {
  const { b } = w;
  for (const [id, back] of RIGHT_WING_PULLBACK) {
    const k = b.last(id)!;
    b.hold(id, '13:20', { src: src('siborne') });
    b.kf(id, '13:30', {
      pos: local(k.pos as Vec, k.facing, 0, back), confidence: 'reconstructed', src: src('siborne'),
      note: 'Withdrawn under shelter of the crest from the cannonade (Siborne: about half past one or a quarter to two)',
    });
  }
}

export function phase1(w: Waterloo): void {
  allied(w);
  french(w);
  hougoumont(w);
  grandBatteryAndDerlon(w);
  rightFlankAndOutposts(w);
  rightWingPullBack(w);
  events(w);
  // everyone on the field holds to the end of the phase
  w.b.holdAll('13:30');
}

/** Parents whose children are all tracked: their tracks are derived from the children. */
export const PHASE1_ROLLUPS = [
  'fr-ii-6div-1bde', 'fr-ii-6div-2bde', 'fr-ii-9div-1bde',
  'br-1div-1bde', 'br-1div-2bde', 'br-3div-2kglbde', 'nl-2div-2bde',
];
