import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorText } from '../../api.service';
import { Country } from '../../models';
import { ScopeService } from '../../scope';

@Component({ selector: 'app-countries', imports: [FormsModule], templateUrl: './countries.html' })
export class Countries {
  private api = inject(ApiService);
  scope = inject(ScopeService);
  error = signal('');
  ok = signal('');
  form = signal<Partial<Country> | null>(null);
  state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  showAdvanced = false;

  constructor() { this.scope.load(true); }

  open() { this.form.set({ code: '' }); this.state.set('idle'); this.error.set(''); this.ok.set(''); }

  /** As soon as 2 letters are typed, work out the name, postal format and address API automatically. */
  onCode() {
    const code = (this.form()?.code ?? '').trim();
    if (code.length !== 2) { this.state.set('idle'); return; }
    this.state.set('loading');
    this.api.suggestCountry(code).subscribe({
      next: (s) => { this.form.set({ ...s }); this.state.set('ready'); this.error.set(''); },
      error: (e) => { this.state.set('error'); this.error.set(errorText(e)); },
    });
  }

  save() {
    this.api.addCountry(this.form()!).subscribe({
      next: (c) => {
        this.form.set(null);
        this.ok.set(`Country ${c.code} added. Pick it in the country selector to start adding its post offices.`);
        this.scope.load(true);
      },
      error: (e) => this.error.set(errorText(e)),
    });
  }

  remove(c: Country) {
    if (!confirm(`Remove ${c.name}?`)) return;
    this.api.deleteCountry(c.code).subscribe({
      next: () => {
        this.ok.set(`${c.name} removed.`);
        this.error.set('');
        if (this.scope.selected() === c.code) this.scope.select('NL');
        this.scope.load(true);
      },
      error: (e) => this.error.set(errorText(e)),
    });
  }
}
