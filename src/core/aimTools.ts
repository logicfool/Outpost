import { AppError } from './validation';

const VALORANT_YAW = 0.07,
  CS2_YAW = 0.022;

function positive(value: number, label: string, max = 100000): number {
  if (!Number.isFinite(value) || value <= 0 || value > max)
    throw new AppError('AIM_CONVERTER', `${label} must be a positive number.`);
  return value;
}
function round(value: number, digits = 6): number {
  return Number(value.toFixed(digits));
}

/** centimetres of mousepad travel for a 360° turn in VALORANT. */
export function centimetersPer360(sensitivity: number, dpi: number): number {
  positive(sensitivity, 'Sensitivity');
  positive(dpi, 'Mouse DPI', 100000);
  return round((360 * 2.54) / (dpi * sensitivity * VALORANT_YAW), 2);
}
/** VALORANT sensitivity needed for a target centimetres-per-360 distance. */
export function sensitivityForCentimeters360(centimeters: number, dpi: number): number {
  positive(centimeters, 'Target distance', 1000);
  positive(dpi, 'Mouse DPI', 100000);
  return round((360 * 2.54) / (dpi * centimeters * VALORANT_YAW));
}
/** CS2 and CS:GO use the same 0.022 degree-per-count yaw; VALORANT uses 0.07. */
export function valorantSensitivityFromCs2(sensitivity: number): number {
  positive(sensitivity, 'CS2 sensitivity', 1000);
  return round((sensitivity * CS2_YAW) / VALORANT_YAW);
}
