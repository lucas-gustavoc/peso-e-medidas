import type { CanonicalUnit, MetricCategory } from './models';

export interface DefaultMetricSeed {
  slug: string;
  name: string;
  category: MetricCategory;
  canonicalUnit: CanonicalUnit;
  isActive: boolean;
  sortOrder: number;
}

/**
 * Catálogo padrão de métricas. O `slug` é imutável: ele garante que a mesma
 * métrica seja reconhecida entre dispositivos e backups sem duplicação.
 */
export const DEFAULT_METRICS: readonly DefaultMetricSeed[] = [
  { slug: 'weight', name: 'Peso', category: 'weight', canonicalUnit: 'kg', isActive: true, sortOrder: 0 },

  { slug: 'neck', name: 'Pescoço', category: 'circumference', canonicalUnit: 'cm', isActive: false, sortOrder: 10 },
  { slug: 'shoulders', name: 'Ombros', category: 'circumference', canonicalUnit: 'cm', isActive: false, sortOrder: 20 },
  { slug: 'chest', name: 'Peito/Tórax', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 30 },
  { slug: 'waist', name: 'Cintura', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 40 },
  { slug: 'abdomen', name: 'Abdômen', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 50 },
  { slug: 'hips', name: 'Quadril', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 60 },
  { slug: 'arm_right', name: 'Braço direito', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 70 },
  { slug: 'arm_left', name: 'Braço esquerdo', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 80 },
  { slug: 'forearm_right', name: 'Antebraço direito', category: 'circumference', canonicalUnit: 'cm', isActive: false, sortOrder: 90 },
  { slug: 'forearm_left', name: 'Antebraço esquerdo', category: 'circumference', canonicalUnit: 'cm', isActive: false, sortOrder: 100 },
  { slug: 'thigh_right', name: 'Coxa direita', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 110 },
  { slug: 'thigh_left', name: 'Coxa esquerda', category: 'circumference', canonicalUnit: 'cm', isActive: true, sortOrder: 120 },
  { slug: 'calf_right', name: 'Panturrilha direita', category: 'circumference', canonicalUnit: 'cm', isActive: false, sortOrder: 130 },
  { slug: 'calf_left', name: 'Panturrilha esquerda', category: 'circumference', canonicalUnit: 'cm', isActive: false, sortOrder: 140 },

  { slug: 'body_fat', name: 'Gordura corporal', category: 'body_composition', canonicalUnit: '%', isActive: false, sortOrder: 200 },
  { slug: 'lean_mass', name: 'Massa magra', category: 'body_composition', canonicalUnit: 'kg', isActive: false, sortOrder: 210 },
];

/** Ordem de exibição das categorias. */
export const CATEGORY_ORDER: readonly MetricCategory[] = [
  'weight',
  'circumference',
  'body_composition',
  'custom',
];

/** Categorias que o usuário pode escolher ao criar uma métrica própria. */
export const CUSTOM_METRIC_CATEGORIES: readonly MetricCategory[] = [
  'circumference',
  'body_composition',
  'custom',
];

export const UNITS: readonly CanonicalUnit[] = ['kg', 'cm', '%'];
