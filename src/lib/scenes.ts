/** Small previews of the live worlds, for pickers. */
export const SCENE_PREVIEW: Record<string, string> = {
  earth: 'radial-gradient(120% 60% at 50% 130%, #4aa3ff 0%, #1f6fd1 22%, #0b2a5c 40%, transparent 62%), radial-gradient(80% 60% at 80% 0%, #24307a 0%, transparent 70%), #03040a',
  mars: 'radial-gradient(120% 60% at 50% 130%, #ffb27a 0%, #d4602a 22%, #5a1d0c 40%, transparent 62%), radial-gradient(80% 60% at 20% 0%, #3a1238 0%, transparent 70%), #050307',
  deep: 'radial-gradient(70% 60% at 70% 30%, #5a24a6 0%, transparent 70%), radial-gradient(60% 60% at 20% 80%, #0f5a8a 0%, transparent 70%), radial-gradient(40% 40% at 45% 45%, #a1286a 0%, transparent 70%), #04030b',
};

export const SCENES = [
  ['earth', 'Earthrise'],
  ['mars', 'Red Planet'],
  ['deep', 'Deep Space'],
] as const;
