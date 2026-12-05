import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import type { GraphicsQuality } from '../../../core/settings';
import { getTextureSet } from '../textures/textures';
import type { Pattern } from '../textures/patterns';

/** Surface finish of a furniture part. Parts sharing a finish are merged into one mesh (one draw call). */
interface FinishSpec {
  color: string;
  roughness: number;
  metalness?: number;
  opacity?: number;
  emissive?: string;
  flat?: boolean;
  doubleSide?: boolean;
  /** Procedural texture mapped once over 0..1 UVs (rugs). */
  texture?: Pattern;
}

export const FINISHES = {
  fabricGrey: { color: '#8D9096', roughness: 0.95 },
  fabricLight: { color: '#D9D3C8', roughness: 0.95 },
  fabricNavy: { color: '#2F4163', roughness: 0.95 },
  fabricTerracotta: { color: '#B8674A', roughness: 0.95 },
  fabricGreen: { color: '#5E7560', roughness: 0.95 },
  fabricMustard: { color: '#C9A042', roughness: 0.95 },
  leather: { color: '#7A4A2C', roughness: 0.55 },
  cushionWhite: { color: '#F1EEE8', roughness: 0.95 },
  linen: { color: '#ECE8E0', roughness: 0.95 },
  blanketBlue: { color: '#4F6E8F', roughness: 0.95 },
  blanketSand: { color: '#C8B89A', roughness: 0.95 },
  woodLight: { color: '#D2AE80', roughness: 0.6 },
  woodOak: { color: '#A87A4D', roughness: 0.6 },
  woodWalnut: { color: '#5E3C25', roughness: 0.55 },
  woodDark: { color: '#3B2A1E', roughness: 0.6 },
  woodOutdoor: { color: '#8A6143', roughness: 0.8 },
  lacquerWhite: { color: '#F2F1EE', roughness: 0.35 },
  lacquerGrey: { color: '#9EA3A8', roughness: 0.4 },
  lacquerNavy: { color: '#26364F', roughness: 0.4 },
  laminateOak: { color: '#C29A6B', roughness: 0.5 },
  counterStone: { color: '#3A3C3F', roughness: 0.3 },
  counterLight: { color: '#E7E3DC', roughness: 0.3 },
  metalBlack: { color: '#26282B', roughness: 0.45, metalness: 0.6 },
  metalChrome: { color: '#D3D6DA', roughness: 0.18, metalness: 1 },
  metalSteel: { color: '#B7BBC0', roughness: 0.35, metalness: 0.9 },
  metalBrass: { color: '#B8913E', roughness: 0.3, metalness: 1 },
  metalRusty: { color: '#4A3F37', roughness: 0.8, metalness: 0.5 },
  plasticWhite: { color: '#F4F4F2', roughness: 0.4 },
  plasticGrey: { color: '#8A8E93', roughness: 0.5 },
  plasticBlack: { color: '#1E1F22', roughness: 0.45 },
  ceramic: { color: '#FAFAF8', roughness: 0.12 },
  screen: { color: '#0B0D10', roughness: 0.08, metalness: 0.2 },
  glass: { color: '#CFE5EC', roughness: 0.05, opacity: 0.28, doubleSide: true },
  mirror: { color: '#DCE4E8', roughness: 0.04, metalness: 0.9 },
  water: { color: '#5FB4CF', roughness: 0.05, opacity: 0.8 },
  lightWarm: { color: '#FFF1D6', roughness: 0.6, emissive: '#B89462' },
  shadeLinen: { color: '#EFE6D6', roughness: 0.9, emissive: '#3A2E1C', doubleSide: true },
  curtainSand: { color: '#CDBB9E', roughness: 0.95, doubleSide: true },
  curtainNavy: { color: '#2E3E5C', roughness: 0.95, doubleSide: true },
  sheer: { color: '#F5F3EF', roughness: 0.95, opacity: 0.55, doubleSide: true },
  blindGrey: { color: '#B9B6B0', roughness: 0.9 },
  leaf: { color: '#3F7A3A', roughness: 0.8, flat: true, doubleSide: true },
  leafLight: { color: '#6E9E45', roughness: 0.8, flat: true },
  leafDark: { color: '#2C5A33', roughness: 0.8, flat: true },
  conifer: { color: '#2D5B3E', roughness: 0.85, flat: true },
  bark: { color: '#5A4331', roughness: 0.95, flat: true },
  soil: { color: '#3E2F24', roughness: 1 },
  flowerRed: { color: '#C8323C', roughness: 0.7, flat: true },
  flowerPink: { color: '#E37BA0', roughness: 0.7, flat: true },
  flowerYellow: { color: '#F0C23C', roughness: 0.7, flat: true },
  fruitRed: { color: '#B3261E', roughness: 0.45 },
  potTerracotta: { color: '#B9663F', roughness: 0.85 },
  potWhite: { color: '#EDEBE6', roughness: 0.5 },
  potConcrete: { color: '#8F8C87', roughness: 0.9 },
  stone: { color: '#9A958C', roughness: 0.9 },
  brick: { color: '#A4513A', roughness: 0.9 },
  roofTile: { color: '#A04B30', roughness: 0.8, flat: true },
  rope: { color: '#B79A6B', roughness: 0.95 },
  charcoal: { color: '#2A2523', roughness: 1, emissive: '#5A1A08' },
  rugMedallion: { color: '#FFFFFF', roughness: 0.98, texture: { type: 'rug', style: 'medallion', colors: ['#8A2C2C', '#1F2E4A', '#E9DCC0', '#C79A3E'] } },
  rugRound: { color: '#FFFFFF', roughness: 0.98, texture: { type: 'rug', style: 'round', colors: ['#D9D2C3', '#3D4A5C', '#B9A68A', '#8E6A4A'] } },
  rugKilim: { color: '#FFFFFF', roughness: 0.98, texture: { type: 'rug', style: 'kilim', colors: ['#B5462F', '#2C3E50', '#E8D9B5', '#D9A441'] } },
} satisfies Record<string, FinishSpec>;

export type Finish = keyof typeof FINISHES;

/**
 * NEW material for a finish (per object, so callers can tint/dispose freely); procedural textures
 * (rugs) are shared through the texture cache.
 */
export function createFinishMaterial(finish: Finish, quality: GraphicsQuality): THREE.MeshStandardMaterial {
  const s: FinishSpec = FINISHES[finish];
  const transparent = s.opacity != null;
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(s.color),
    roughness: s.roughness,
    metalness: s.metalness ?? 0,
    transparent,
    opacity: s.opacity ?? 1,
    depthWrite: !transparent,
    flatShading: Boolean(s.flat),
    side: s.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (s.emissive) {
    mat.emissive = new THREE.Color(s.emissive);
    mat.emissiveIntensity = 1;
  }
  if (s.texture) {
    const preset = GRAPHICS_PRESETS[quality];
    const set = getTextureSet(`finish-${finish}`, s.texture, s.color, Math.max(128, preset.textureSize / 2), preset.anisotropy);
    mat.map = set.map;
    if (quality !== 'low') mat.normalMap = set.normalMap;
  }
  mat.name = `finish:${finish}`;
  return mat;
}
