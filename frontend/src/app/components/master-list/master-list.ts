import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorText } from '../../api.service';
import { MasterService } from '../../master';
import { MasterKind } from '../../models';

const INFO: Record<MasterKind, { title: string; hint: string; addLabel: string }> = {
  types: { title: 'Shipment types', hint: 'The kinds of shipment users can pick, for example Letter or Package.', addLabel: 'type' },
  statuses: { title: 'Shipment statuses', hint: 'Steps of a shipment, in order. New shipments start at the first one. Mark the last step as "final" (counts as done).', addLabel: 'status' },
  weightBands: { title: 'Weight bands', hint: 'Groups used for filtering. Order from lightest to heaviest. A shipment goes into the first band whose limit it does not exceed; the last band has no limit.', addLabel: 'band' },
};

@Component({ selector: 'app-master-list', imports: [FormsModule], templateUrl: './master-list.html' })
export class MasterList {
  kind = input.required<MasterKind>();
  private master = inject(MasterService);
  items = signal<any[]>([]);
  error = signal('');
  ok = signal('');
  info = () => INFO[this.kind()];

  constructor() {
    effect(() => {
      const data = this.master.data()[this.kind()];
      untracked(() => this.items.set(structuredClone(data)));
    });
  }

  add() {
    const k = this.kind();
    const row = k === 'statuses' ? { label: '', final: false } : k === 'weightBands' ? { label: '', maxKg: null, inclusive: true } : { label: '' };
    // new rows go before the "no limit" last band so the order stays valid
    this.items.update((l) => (k === 'weightBands' ? [...l.slice(0, -1), row, l[l.length - 1]] : [...l, row]));
  }
  remove(i: number) { this.items.update((l) => l.filter((_, x) => x !== i)); }
  move(i: number, d: number) {
    this.items.update((l) => {
      const c = [...l];
      [c[i], c[i + d]] = [c[i + d], c[i]];
      return c;
    });
  }

  save() {
    this.error.set('');
    this.ok.set('');
    this.master.save(this.kind(), this.items()).subscribe({
      next: (d) => { this.master.data.set(d); this.ok.set('Saved.'); },
      error: (e) => this.error.set(errorText(e)),
    });
  }
}
