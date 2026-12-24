import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from './config';
import { Country } from './models';

/** The country the whole portal is currently focused on ('' = all countries). Netherlands by default. */
@Injectable({ providedIn: 'root' })
export class ScopeService {
  private http = inject(HttpClient);
  countries = signal<Country[]>([]);
  selected = signal<string>(localStorage.getItem('country') ?? 'NL');

  load(force = false) {
    if (this.countries().length && !force) return;
    this.http.get<Country[]>(`${API_URL}/countries`).subscribe((c) => {
      this.countries.set(c);
      const sel = this.selected();
      if (sel && !c.some((x) => x.code === sel)) this.select(c.find((x) => x.isDefault)?.code ?? '');
    });
  }

  select(code: string) {
    localStorage.setItem('country', code);
    this.selected.set(code);
  }

  /** Name of the selected country, or 'All countries'. */
  get label() {
    return this.countries().find((c) => c.code === this.selected())?.name ?? 'All countries';
  }
}
