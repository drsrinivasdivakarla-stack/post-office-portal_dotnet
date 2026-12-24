import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from './config';
import { MasterData, MasterKind } from './models';

/** Configurable lists (types, statuses, weight bands) set up by the admin. */
@Injectable({ providedIn: 'root' })
export class MasterService {
  private http = inject(HttpClient);
  data = signal<MasterData>({ types: [], statuses: [], weightBands: [] });

  load() { this.http.get<MasterData>(`${API_URL}/master`).subscribe((d) => this.data.set(d)); }

  save(kind: MasterKind, items: unknown[]) {
    return this.http.put<MasterData>(`${API_URL}/master/${kind}`, items);
  }

  typeLabel(code: string) { return this.data().types.find((t) => t.code === code)?.label ?? code; }
  statusLabel(code: string) { return this.data().statuses.find((s) => s.code === code)?.label ?? code; }
  bandLabel(code: string) { return this.data().weightBands.find((b) => b.code === code)?.label ?? code; }

  /** Colour class for a status badge: first = amber, last/final = green, in between = blue. */
  badge(code: string) {
    const list = this.data().statuses;
    if (list.find((s) => s.code === code)?.final) return 'DELIVERED';
    return list[0]?.code === code ? 'ORIGIN_PROCESSED' : 'DESTINATION_PROCESSED';
  }
}
