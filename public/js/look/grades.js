// Color moods for the final picture. lift tints the shadows, gain tints the
// bright parts, sat is color strength, con is contrast, vig darkens the
// corners, grain adds film grain, fade turns blacks milky.
export const GRADES = {
  film: { name: 'Golden film', lift: [0.0, 0.012, 0.03], gain: [1.07, 1.0, 0.9], sat: 1.12, con: 1.18, vig: 0.28, grain: 0.022, fade: 0.0 },
  cold: { name: 'Cold expedition', lift: [0.0, 0.02, 0.05], gain: [0.93, 1.0, 1.09], sat: 0.72, con: 1.2, vig: 0.42, grain: 0.03, fade: 0.0 },
  teal: { name: 'Blockbuster', lift: [-0.02, 0.018, 0.045], gain: [1.1, 1.0, 0.87], sat: 1.2, con: 1.26, vig: 0.45, grain: 0.015, fade: 0.0 },
  dream: { name: 'Soft dream', lift: [0.035, 0.015, 0.045], gain: [1.04, 1.0, 1.02], sat: 0.95, con: 0.88, vig: 0.18, grain: 0.0, fade: 0.05 },
  photo: { name: 'Old photograph', lift: [0.05, 0.03, 0.0], gain: [1.03, 0.97, 0.82], sat: 0.38, con: 1.02, vig: 0.6, grain: 0.07, fade: 0.07 },
};
