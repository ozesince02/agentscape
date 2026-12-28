// The twelve effects in plain words, and the moods people actually describe.

// title: what you would call it. term: what the trade calls it.
// what: what it does. look: what to look at in the "show me" view.
// say: a sentence to give an AI tool or a designer.
// shot: where the camera goes, and the sun height (degrees) that shows it best.
export const EFFECTS = [
  {
    id: 'noise', group: 'Surfaces', title: 'Natural patchiness', term: 'Procedural noise', strength: 0.85, swatch: 'noise',
    what: 'Breaks one flat color into dry grass, bare earth, lichen and streaky snow. The pattern comes from controlled randomness.',
    look: 'The ground, and the snow line on the peaks.',
    say: 'Use procedural noise so the ground, rock and snow look patchy and natural, with no flat color.',
    shot: { target: [-1, 0.5, 3], az: 35, pitch: 27, dist: 21, alt: 30 },
  },
  {
    id: 'bump', group: 'Surfaces', title: 'Bumps and grain', term: 'Normal map', strength: 0.8, swatch: 'normal',
    what: 'Makes a flat surface catch light as if it had cracks and dents. The shape itself stays flat.',
    look: 'The faces of the big rock, lit from the side.',
    say: 'Add normal maps so the stone and wood show small bumps and grain when light hits from the side.',
    shot: { target: [9.6, 0.5, -5.4], pitch: 20, dist: 5.2, alt: 20, side: true },
  },
  {
    id: 'rough', group: 'Surfaces', title: 'Wet, shiny or dull spots', term: 'Roughness map', strength: 0.85, swatch: 'rough',
    what: 'Decides how shiny each spot is, so wet earth and ice glint while dry stone stays dull.',
    look: 'The wet ground and stones around the lake, facing the sun.',
    say: 'Use a roughness map so some spots look wet or icy and others stay dry and matte.',
    shot: { target: [7.4, 0.1, 1.0], pitch: 19, dist: 9.5, alt: 16, intoSun: true },
  },
  {
    id: 'sss', group: 'Surfaces', title: 'Light glowing through', term: 'Subsurface scattering', strength: 0.85,
    what: 'Lets light pass into thin or soft things and come out warmer, like a hand over a torch.',
    look: 'The tent, lit by the lamp inside it.',
    say: 'Use subsurface scattering so light glows through the tent cloth, leaves and snow.',
    shot: { target: [-7.2, 0.8, 6.2], az: 62, pitch: 15, dist: 8.5, alt: -7, evening: true },
  },
  {
    id: 'sky', group: 'Light', title: 'Light from the whole sky', term: 'HDRI sky', strength: 0.85,
    what: 'Lights the camp with the sky itself, so shade picks up blue from above and warmth from the sunset side.',
    look: 'The thin clouds, and the color of the shaded sides.',
    say: 'Light the scene with an HDRI sky so shadows pick up real sky color and shiny things reflect it.',
    note: 'An HDRI is normally a photo of a sky. A photo is stuck at one hour, so this one is painted from your real sun position.',
    shot: { target: [0, 5, -3], az: 40, pitch: 13, dist: 34, alt: 9, evening: true },
  },
  {
    id: 'shadows', group: 'Light', title: 'Shadows that soften', term: 'Soft shadows', strength: 0.8,
    what: 'Keeps a shadow crisp where it touches an object and blurs it further away, as real ones do.',
    look: 'The long shadow of the pole, from its base to its tip.',
    say: 'Use soft shadows that are sharp at the base and blur with distance.',
    shot: { target: [-8, 0, -2], pitch: 40, dist: 10, alt: 27, evening: true, side: true },
  },
  {
    id: 'mirror', group: 'Light', title: 'Mirror-like water', term: 'Planar reflections', strength: 0.9,
    what: 'Draws the camp a second time, upside down, inside the water.',
    look: 'The tree and sky in the lake.',
    say: 'Add planar reflections so the lake mirrors the mountains and sky, with gentle ripples.',
    shot: { target: [7.4, 0.5, 0.2], az: 14, pitch: 14, dist: 7, alt: 12, evening: true },
  },
  {
    id: 'ao', group: 'Light', title: 'Soft shade in corners', term: 'Ambient occlusion', strength: 0.85,
    what: 'Darkens the gaps where things meet, because less light gets in. It makes objects sit on the ground.',
    look: 'Between the piled stones and where they touch the ground.',
    say: 'Add ambient occlusion so corners and gaps get soft contact shade.',
    shot: { target: [-6.2, 0.4, 2.4], az: 35, pitch: 30, dist: 9, alt: 32 },
  },
  {
    id: 'beams', group: 'Air and camera', title: 'Light you can see in the air', term: 'Volumetric light', strength: 0.75,
    what: 'Fills the air with a little haze, so sunlight shows as beams and lamps get a halo. Near full strength, mist settles in the valley.',
    look: 'The bright air around the sun, and the beams between the trees.',
    say: 'Add volumetric light so sunbeams are visible through haze, and lamps glow at night.',
    shot: { target: [0, 3.4, -1], pitch: 11.5, dist: 27, alt: 7, intoSun: true, evening: true },
  },
  {
    id: 'drift', group: 'Air and camera', title: 'Snow and sparks in the air', term: 'Particles', strength: 0.8,
    what: 'Thousands of tiny dots that each follow a simple rule: snow falls and drifts, sparks rise and fade.',
    look: 'Snow around the camp, sparks over the fire, and snow blowing off the summits.',
    say: 'Add particles: light drifting snow, and embers rising from the fire.',
    shot: { target: [4.5, 1.6, 3.5], az: 38, pitch: 14, dist: 14, alt: -5, evening: true },
  },
  {
    id: 'blur', group: 'Air and camera', title: 'Streaks when you move', term: 'Motion blur', strength: 0.7,
    what: 'Smears the picture along the direction the camera moves, like a real camera. It does nothing while you hold still.',
    look: 'The whole view while the camera swings.',
    say: 'Add subtle motion blur when the camera moves.',
    note: 'This follows the camera only. Walking workers stay sharp.',
    shot: { target: [0, 2.5, -1], az: 40, pitch: 15, dist: 27, alt: 14, swing: true },
  },
  {
    id: 'grade', group: 'Air and camera', title: 'Overall color mood', term: 'Color grade', strength: 0.85,
    what: 'Shifts all the colors together at the very end, like a filter on a photo.',
    look: 'The whole picture. Try the different moods.',
    say: 'Apply a warm film color grade with soft highlights and slightly darker corners.',
    shot: { target: [0, 1.4, -1], az: 43, pitch: 17, dist: 40, alt: 8, evening: true },
  },
];
export const BY_ID = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));

// Everyday words and what they usually mean to a film or game artist.
// set: effect strengths to use. grade: color mood. sun: time of day.
// why: what each word is really asking for. feel: how to say it in a request.
export const MOODS = [
  { label: 'cozy evening', words: 'cozy cosy warm homely comfortable snug fireplace campfire hug inviting evening', set: { sss: 1, beams: 0.9, grade: 0.9, drift: 0.7 }, grade: 'film', sun: { alt: -5, evening: true }, feel: 'like a cozy evening', why: [['grade', 'warm colors'], ['sss', 'lamplight glowing through the tent'], ['drift', 'sparks in the air']] },
  { label: 'misty morning', words: 'misty mist foggy fog hazy haze smoky ethereal atmospheric morning dawn sunrise', set: { beams: 1, grade: 0.7, shadows: 1 }, grade: 'dream', sun: { alt: 6, evening: false }, feel: 'like a misty morning', why: [['beams', 'visible light in hazy air'], ['shadows', 'soft shadows'], ['grade', 'gentle colors']] },
  { label: 'freezing and harsh', words: 'cold freezing frozen icy ice harsh bleak winter snowy snowing snow storm blizzard frosty chilly', set: { drift: 1, rough: 1, grade: 1, noise: 1 }, grade: 'cold', sun: { alt: 14, evening: false }, feel: 'freezing and harsh', why: [['drift', 'snow in the air'], ['rough', 'icy shine'], ['grade', 'cool faded colors']] },
  { label: 'like a movie', words: 'cinematic movie film epic dramatic blockbuster hollywood trailer netflix expensive', set: { beams: 0.9, grade: 1, ao: 1, blur: 0.8, shadows: 1 }, grade: 'teal', sun: { alt: 6, evening: true }, feel: 'like a movie', why: [['beams', 'beams from a low sun'], ['ao', 'deep corners'], ['grade', 'a strong color mood']] },
  { label: 'old memory', words: 'old vintage retro nostalgic nostalgia memory faded antique photograph 70s', set: { grade: 1, beams: 0.5, drift: 0.2 }, grade: 'photo', sun: { alt: 20, evening: true }, feel: 'like an old memory', why: [['grade', 'faded colors, dark edges and film grain']] },
  { label: 'dreamy', words: 'dreamy dream soft gentle magical fairy fairytale peaceful calm serene relaxing quiet', set: { sss: 1, beams: 0.85, grade: 0.9, shadows: 1, mirror: 1 }, grade: 'dream', sun: { alt: 4, evening: true }, feel: 'dreamy', why: [['shadows', 'soft shadows'], ['mirror', 'still water'], ['sss', 'light glowing through things'], ['grade', 'pale colors']] },
  { label: 'like real life', words: 'realistic real lifelike photo photorealistic natural believable detailed texture textured', set: { noise: 1, bump: 1, rough: 1, ao: 1, sky: 1, shadows: 1, mirror: 1, grade: 0.35 }, grade: 'film', feel: 'like real life', why: [['noise', 'patchy color'], ['bump', 'small bumps'], ['rough', 'uneven shine'], ['sky', 'light from the real sky']] },
  { label: 'after rain', words: 'wet rain rainy rained shiny glossy damp glossier puddle reflective mirror reflection', set: { rough: 1, mirror: 1, sky: 1, bump: 0.9 }, feel: 'like it just rained', why: [['rough', 'wet, uneven shine'], ['mirror', 'reflections']] },
  { label: 'rugged and gritty', words: 'rough rugged gritty dirty raw weathered worn rocky grungy', set: { noise: 1, bump: 1, ao: 1, rough: 0.7 }, feel: 'rugged and gritty', why: [['noise', 'patchy color'], ['bump', 'strong bumps'], ['ao', 'dark gaps']] },
  { label: 'fast and energetic', words: 'fast speed action energetic exciting intense moving dynamic', set: { blur: 1, grade: 0.9 }, grade: 'teal', feel: 'fast and energetic', why: [['blur', 'streaks when the camera moves'], ['grade', 'strong contrast']] },
  { label: 'simple and clean', words: 'simple clean flat minimal plain cartoon cartoony toy basic crisp cute original', only: { shadows: 0.5 }, feel: 'simple and clean', why: [['', 'almost everything off, which leaves flat, tidy shapes']] },
];
// Words that point straight at one effect.
export const DIRECT = {
  noise: 'patchy patches grass moss lichen variation dirt', bump: 'bumpy bumps grain grainy cracks dents carved', rough: 'shine gloss polished matte dull glint sparkle sparkly',
  sss: 'glow glowing glows translucent lantern through backlit', sky: 'sky clouds cloud skies', shadows: 'shadow shadows blurry',
  mirror: 'lake water pond', ao: 'depth corners grounded solid', beams: 'rays ray beams beam godrays sunbeams sunlight halo', drift: 'dust particles sparks embers floating flakes',
  blur: 'motion blur streaks', grade: 'color colour colors colours tone filter tint contrast',
};

// Turn an everyday sentence into settings, all on this computer.
export function readMood(text) {
  const words = text.toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').split(/[\s-]+/).filter(Boolean);
  const NOT = new Set(['no', 'not', 'without', 'less', 'never', "don't", 'dont', 'remove', "isn't"]);
  const wanted = new Set(), unwanted = new Set();
  words.forEach((w, i) => ((NOT.has(words[i - 1]) || (NOT.has(words[i - 2]) && ['so', 'too', 'very', 'any', 'much', 'the'].includes(words[i - 1]))) ? unwanted : wanted).add(w));
  const hits = (list, set) => list.split(' ').filter((w) => set.has(w));
  const moods = MOODS.map((m) => ({ m, n: hits(m.words, wanted).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.m);
  const on = {}, off = [];
  for (const m of moods) if (m.set) for (const [k, v] of Object.entries(m.set)) on[k] = Math.max(on[k] || 0, v);
  for (const [id, list] of Object.entries(DIRECT)) {
    if (hits(list, wanted).length) on[id] = Math.max(on[id] || 0, 0.95);
    if (hits(list, unwanted).length) { off.push(id); delete on[id]; }
  }
  // "not snowy", "no mist": switch off the effect that word is mostly about.
  const lead = { beams: 'misty mist foggy fog hazy haze smoky', drift: 'snow snowy snowing storm blizzard', rough: 'wet rain rainy shiny glossy damp icy' };
  for (const [id, list] of Object.entries(lead)) if (hits(list, unwanted).length) { off.push(id); delete on[id]; }
  const only = moods.length === 1 && moods[0].only && !Object.keys(on).length ? moods[0].only : null;
  return {
    found: moods.length > 0 || Object.keys(on).length > 0 || off.length > 0,
    moods, on: only || on, off, only: !!only,
    grade: moods.find((m) => m.grade)?.grade, sun: moods.find((m) => m.sun)?.sun,
  };
}
