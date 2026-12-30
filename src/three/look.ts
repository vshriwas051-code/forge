export type HairStyle = 'bald' | 'buzz' | 'fade' | 'crop' | 'quiff' | 'curls' | 'afro' | 'mohawk' | 'long' | 'ponytail' | 'bun'
export type Outfit = 'shorts' | 'tank' | 'tee' | 'sport'
export type Beard = 'none' | 'stubble' | 'full'

export interface Look { skin: string; hair: HairStyle; hairColor: string; outfit: Outfit; beard: Beard }

export const SKINS = ['#f0c9ae', '#e0ad8a', '#cc9470', '#b07a57', '#935f42', '#744732', '#553224', '#3b231b']
/** Tones saved by version 1.0, in the same order. */
const OLD = ['#f3cfb3', '#e6b48f', '#d49b70', '#bb7f55', '#9c6440', '#7d4c30', '#5d3723', '#432718']
export const currentSkin = (hex: string) => SKINS[OLD.indexOf(hex)] ?? hex
export const HAIR_COLORS = ['#0d0b0b', '#2a1a12', '#54341f', '#8a5a31', '#c79a5b', '#8f2f1b', '#8c8c90', '#e9e6e2']
export const HAIR: HairStyle[] = ['bald', 'buzz', 'fade', 'crop', 'quiff', 'curls', 'afro', 'mohawk', 'long', 'ponytail', 'bun']
