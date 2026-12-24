import { HttpError } from './errors.js';

/** Admin-configurable lists ("master data"). Codes are generated once and never change. */
export interface TypeItem {
  code: string;
  label: string;
}
export interface StatusItem {
  code: string;
  label: string;
  final: boolean;
} // final = shipment is done (e.g. Delivered)
export interface BandItem {
  code: string;
  label: string;
  maxKg: number | null;
  inclusive: boolean;
}

export type MasterKind = 'types' | 'statuses' | 'weightBands';
export const MASTER_KINDS: MasterKind[] = ['types', 'statuses', 'weightBands'];

const slug = (s: string) =>
  s
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'ITEM';

export class MasterData {
  types: TypeItem[] = [
    { code: 'LETTER', label: 'Letter' },
    { code: 'PACKAGE', label: 'Package' },
  ];
  statuses: StatusItem[] = [
    {
      code: 'ORIGIN_PROCESSED',
      label: 'Processed at origin centre',
      final: false,
    },
    {
      code: 'DESTINATION_PROCESSED',
      label: 'Processed at destination centre',
      final: false,
    },
    { code: 'DELIVERED', label: 'Delivered', final: true },
  ];
  weightBands: BandItem[] = [
    { code: 'LT_1KG', label: 'Less than 1 kg', maxKg: 1, inclusive: false },
    { code: 'BETWEEN_1_5KG', label: '1 - 5 kg', maxKg: 5, inclusive: true },
    { code: 'GT_5KG', label: 'More than 5 kg', maxKg: null, inclusive: true },
  ];

  static fromLists(l: {
    types: TypeItem[];
    statuses: StatusItem[];
    weightBands: BandItem[];
  }): MasterData {
    const m = new MasterData();
    m.types = structuredClone(l.types);
    m.statuses = structuredClone(l.statuses);
    m.weightBands = structuredClone(l.weightBands);
    return m;
  }

  all() {
    return {
      types: this.types,
      statuses: this.statuses,
      weightBands: this.weightBands,
    };
  }

  bandOf(kg: number): string {
    const b = this.weightBands.find(
      (x) => x.maxKg === null || (x.inclusive ? kg <= x.maxKg : kg < x.maxKg),
    );
    return (b ?? this.weightBands[this.weightBands.length - 1]).code;
  }

  hasType(code: unknown) {
    return this.types.some((t) => t.code === code);
  }
  hasStatus(code: unknown) {
    return this.statuses.some((s) => s.code === code);
  }
  hasBand(code: unknown) {
    return this.weightBands.some((b) => b.code === code);
  }
  isFinal(code: string) {
    return !!this.statuses.find((s) => s.code === code)?.final;
  }
  defaultStatus() {
    return this.statuses[0].code;
  }

  /** Replaces one list. `inUse(code)` says whether a removed item is still referenced. */
  replace(
    kind: MasterKind,
    raw: unknown,
    inUse: (code: string) => boolean,
  ): void {
    if (!Array.isArray(raw) || raw.length === 0)
      throw new HttpError(400, 'At least one item is required');
    const current = this[kind] as { code: string; label: string }[];
    const known = new Set(current.map((i) => i.code));
    const used = new Set<string>();
    const labels = new Set<string>();
    const out: any[] = [];
    for (const r of raw) {
      const label = String(r?.label ?? '').trim();
      if (!label) throw new HttpError(400, 'Every item needs a name');
      if (label.length > 40)
        throw new HttpError(400, 'Names can be at most 40 characters');
      if (labels.has(label.toLowerCase()))
        throw new HttpError(400, `"${label}" is listed twice`);
      labels.add(label.toLowerCase());
      let code =
        typeof r.code === 'string' && known.has(r.code) ? r.code : slug(label);
      if (!known.has(code) || !r.code) {
        let n = 1;
        const base = code;
        while (used.has(code) || (known.has(code) && r.code !== code))
          code = `${base}_${++n}`;
      }
      used.add(code);
      out.push({ ...this.clean(kind, r), code, label });
    }
    const removed = current.filter((c) => !used.has(c.code));
    for (const c of removed) {
      if (inUse(c.code))
        throw new HttpError(
          409,
          `"${c.label}" is used by shipments and cannot be removed`,
        );
    }
    if (kind === 'statuses' && !out.some((s) => s.final))
      throw new HttpError(
        400,
        'At least one status must be marked as final (e.g. Delivered)',
      );
    if (kind === 'weightBands') this.checkBands(out);
    (this as any)[kind] = out;
  }

  private clean(kind: MasterKind, r: any) {
    if (kind === 'statuses') return { final: !!r.final };
    if (kind === 'weightBands') {
      const maxKg =
        r.maxKg === null || r.maxKg === '' || r.maxKg === undefined
          ? null
          : Number(r.maxKg);
      return { maxKg, inclusive: !!r.inclusive };
    }
    return {};
  }

  private checkBands(bands: BandItem[]) {
    bands.forEach((b, i) => {
      const last = i === bands.length - 1;
      if (last && b.maxKg !== null)
        throw new HttpError(
          400,
          'The last weight band must have no upper limit',
        );
      if (
        !last &&
        (b.maxKg === null || !Number.isFinite(b.maxKg) || b.maxKg <= 0)
      ) {
        throw new HttpError(
          400,
          'Every band except the last needs an upper limit above 0 kg',
        );
      }
      if (i > 0 && !last && b.maxKg! <= bands[i - 1].maxKg!)
        throw new HttpError(
          400,
          'Weight band limits must increase from top to bottom',
        );
    });
  }
}
