import { t } from '../language.ts';

export const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] as const;
export type PresetColor = (typeof COLORS)[number];
export type HexColor = `#${string}`;
export type Color = PresetColor | HexColor;
export type ColorMap = Record<string, Color>;
// Keep persisted preset IDs stable: the former orange slot now displays cyan.
const COLOR_LABELS: Record<PresetColor, string> = {
  red: 'Red', orange: 'Cyan', yellow: 'Yellow',
  green: 'Green', blue: 'Blue', purple: 'Purple',
};
const CHINESE_NAMES: Record<PresetColor, string> = {
  red: '红色', orange: '青色', yellow: '黄色', green: '绿色', blue: '蓝色', purple: '紫色',
};
export function colorLabel(color: PresetColor): string {
  return t(CHINESE_NAMES[color], COLOR_LABELS[color]);
}
export const COLOR_RGB: Record<PresetColor, string> = {
  red: '239 51 64', orange: '6 182 212', yellow: '250 204 21',
  green: '22 163 74', blue: '37 99 235', purple: '147 51 234',
};

function isPresetColor(value: unknown): value is PresetColor {
  return typeof value === 'string' && COLORS.includes(value as PresetColor);
}

export function parseHexColor(value: unknown): HexColor | null {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() as HexColor : null;
}

export function parseColor(value: unknown): Color | null {
  return isPresetColor(value) ? value : parseHexColor(value);
}

export function isColor(value: unknown): value is Color {
  return parseColor(value) !== null;
}

export function colorToHex(color: Color): HexColor {
  return isPresetColor(color)
    ? `#${COLOR_RGB[color].split(' ').map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`
    : color;
}

export function hexToRgb(color: HexColor): string {
  return [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16)).join(' ');
}
