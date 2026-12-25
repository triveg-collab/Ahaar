import type { DeliveryArea, DeliverySettings } from '../types/ahar.ts';

export function parseWeightGrams(quantityLabel: string, customGrams?: number): number {
  const normalized = quantityLabel.trim().toLowerCase();
  if (normalized === 'custom' && typeof customGrams === 'number' && Number.isFinite(customGrams)) {
    return Math.max(100, Math.min(20000, Math.round(customGrams)));
  }

  const kgMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*kg$/);
  if (kgMatch) {
    return Math.round(parseFloat(kgMatch[1]) * 1000);
  }

  const gMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*g$/);
  if (gMatch) {
    return Math.round(parseFloat(gMatch[1]));
  }

  const bunchMatch = normalized.match(/^(\d+)\s*bunch(?:es)?$/);
  if (bunchMatch) {
    return parseInt(bunchMatch[1], 10) * 200;
  }

  const pcMatch = normalized.match(/^(\d+)\s*pcs?$/);
  if (pcMatch) {
    return parseInt(pcMatch[1], 10) * 350;
  }

  return 500;
}

export function formatWeightLabel(totalGrams: number): string {
  if (totalGrams >= 1000) {
    const kg = totalGrams / 1000;
    return `${Number.isInteger(kg) ? kg : kg.toFixed(2).replace(/\.?0+$/, '')} kg`;
  }
  return `${Math.round(totalGrams)} g`;
}

export function computeUnitPrice(pricePerKg: number, weightGrams: number): number {
  return Math.max(1, Math.round((pricePerKg * weightGrams) / 1000));
}

export function computeDeliveryCharge(
  totalWeightKg: number,
  settings: DeliverySettings,
): number {
  if (totalWeightKg <= 0) return 0;
  const baseLimit = Math.max(0.5, settings.baseWeightLimitKg || 5);
  const baseCharge = Math.max(0, settings.baseCharge ?? 50);
  const extraPerKg = Math.max(0, settings.extraChargePerKg ?? 2.5);

  if (totalWeightKg <= baseLimit) {
    return Math.round(baseCharge * 100) / 100;
  }
  const extraKg = Math.ceil(totalWeightKg - baseLimit);
  return Math.round((baseCharge + extraKg * extraPerKg) * 100) / 100;
}

export function formatINR(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasPaise = Math.abs(rounded % 1) > 0.001;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  })}`;
}

export function normalizeAreaName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findApprovedDeliveryArea(
  inputArea: string,
  areas: DeliveryArea[],
): DeliveryArea | undefined {
  const target = normalizeAreaName(inputArea);
  const compactTarget = target.replace(/\s+/g, '');
  if (!compactTarget) return undefined;
  return areas.find((area) => {
    if (!area.isActive) return false;
    const names = [area.name, ...(area.aliases || [])];
    return names.some((name) => {
      const norm = normalizeAreaName(name);
      return norm === target || norm.replace(/\s+/g, '') === compactTarget;
    });
  });
}
