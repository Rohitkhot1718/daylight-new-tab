/** Small previews of the live worlds, for pickers. */
export const SCENE_PREVIEW: Record<string, string> = {
  earth: 'radial-gradient(110% 100% at 50% 140%, #0b2a5c 40%, #1f6fd1 58%, #9fd2ff 66%, transparent 74%), radial-gradient(80% 60% at 80% 0%, #24307a 0%, transparent 70%), #03040a',
  mars: 'radial-gradient(110% 100% at 50% 140%, #5a1d0c 40%, #d4602a 58%, #ffc79a 66%, transparent 74%), radial-gradient(80% 60% at 20% 0%, #3a1238 0%, transparent 70%), #050307',
  deep: 'radial-gradient(70% 60% at 70% 30%, #5a24a6 0%, transparent 70%), radial-gradient(60% 60% at 20% 80%, #0f5a8a 0%, transparent 70%), radial-gradient(40% 40% at 45% 45%, #a1286a 0%, transparent 70%), #04030b',
};

export const SCENES = [
  ['earth', 'Earthrise'],
  ['mars', 'Red Planet'],
  ['deep', 'Deep Space'],
] as const;
