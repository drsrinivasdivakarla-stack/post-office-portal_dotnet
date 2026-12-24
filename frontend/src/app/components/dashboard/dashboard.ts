import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorText } from '../../api.service';
import { ScopeService } from '../../scope';
import { MasterService } from '../../master';
import { Shipment } from '../../models';

interface Bucket { key: string; count: number; }
interface Stats {
  total: number; offices: number; delivered: number; inTransit: number;
  byStatus: Bucket[]; byType: Bucket[]; byWeightBand: Bucket[]; byLocation: Bucket[]; byRoute: Bucket[]; avgWeightKg: number; recent: Shipment[];
}

@Component({ selector: 'app-dashboard', imports: [RouterLink], templateUrl: './dashboard.html' })
export class Dashboard {
  private api = inject(ApiService);
  scope = inject(ScopeService);
  stats = signal<Stats | null>(null);
  error = signal('');
  master = inject(MasterService);

  constructor() {
    effect(() => {
      this.scope.selected(); // reload when the country changes
      untracked(() => this.load());
    });
  }

  load() {
    this.api.stats<Stats>().subscribe({
      next: (s) => { this.stats.set(s); this.error.set(''); },
      error: (e) => this.error.set(errorText(e)),
    });
  }

  label(group: 'status' | 'type' | 'band' | 'loc', key: string) {
    if (group === 'status') return this.master.statusLabel(key);
    if (group === 'band') return this.master.bandLabel(key);
    if (group === 'type') return this.master.typeLabel(key);
    return key;
  }

  colors = ['var(--accent)', '#f59e0b', '#16a34a', '#2563eb', '#7c3aed'];
  readonly R = 15.9155; // circumference = 100

  segments(list: Bucket[]) {
    const total = list.reduce((a, b) => a + b.count, 0) || 1;
    let offset = 0;
    return list.map((b, i) => {
      const len = (b.count / total) * 100;
      const seg = { ...b, len, offset: -offset, color: this.colors[i % this.colors.length], pct: Math.round(len) };
      offset += len;
      return seg;
    });
  }

  rate(s: Stats) { return s.total ? Math.round((s.delivered / s.total) * 100) : 0; }

  max(list: Bucket[]) { return Math.max(1, ...list.map((x) => x.count)); }

  pct(list: Bucket[], b: Bucket) {
    const max = Math.max(1, ...list.map((x) => x.count));
    return (b.count / max) * 100;
  }
}
