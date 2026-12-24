import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorText } from '../../api.service';
import { LoadingService } from '../../loading';
import { ScopeService } from '../../scope';
import { Country, PostOffice } from '../../models';

@Component({
  selector: 'app-offices',
  imports: [FormsModule],
  templateUrl: './offices.html',
})
export class Offices {
  private api = inject(ApiService);
  scope = inject(ScopeService);
  loading = inject(LoadingService);
  offices = signal<PostOffice[]>([]);
  error = signal('');
  form = signal<Partial<PostOffice> | null>(null);

  countries = signal<Country[]>([]);
  nameEdited = false; // true once the user types their own name
  lookupState = signal<'idle' | 'loading' | 'found' | 'error'>('idle');
  lookupMsg = signal('');

  constructor() {
    this.api.listCountries().subscribe({ next: (c) => this.countries.set(c), error: (e) => this.error.set(errorText(e)) });
    effect(() => {
      this.scope.selected(); // reload when the country changes
      untracked(() => { this.form.set(null); this.load(); });
    });
  }

  country(code?: string): Country | undefined {
    return this.countries().find((c) => c.code === (code ?? this.defaultCode()));
  }
  defaultCode() { return this.scope.selected() || (this.countries().find((c) => c.isDefault)?.code ?? 'NL'); }
  valid(c: Country | undefined, zip: string) { return !!c && new RegExp(c.pattern).test(zip.trim()); }

  onCountry() {
    this.form.update((f) => ({ ...f, zipCode: '', street: '', city: '', municipality: '', province: '', lat: undefined, lon: undefined }));
    this.lookupState.set('idle');
    this.nameEdited = false;
  }

  /** Fetch the address from the Dutch PDOK service once the postcode looks valid. */
  onZip() {
    const f = this.form();
    if (f?.id) return;
    const c = this.country(f?.country);
    if (!f?.zipCode || !c?.hasLookup || !this.valid(c, f.zipCode)) { this.lookupState.set('idle'); return; }
    this.lookupState.set('loading');
    this.api.lookupPostal(c.code, f.zipCode.trim()).subscribe({
      next: (a) => {
        this.form.update((cur) => ({
          ...cur, zipCode: a.zipCode, street: a.street, city: a.city, municipality: a.municipality,
          province: a.province, lat: a.lat, lon: a.lon,
          name: this.nameEdited && cur?.name ? cur.name : `${a.city} Post Office`,
        }));
        this.lookupState.set('found');
        this.lookupMsg.set(a.displayName);
      },
      error: (e) => { this.lookupState.set('error'); this.lookupMsg.set(errorText(e)); },
    });
  }

  openForm(o: Partial<PostOffice>) { this.nameEdited = !!o.name; this.lookupState.set('idle'); this.form.set({ country: this.defaultCode(), ...o }); }

  mapUrl(o: Partial<PostOffice>) { return `https://www.openstreetmap.org/?mlat=${o.lat}&mlon=${o.lon}#map=16/${o.lat}/${o.lon}`; }

  load() {
    this.api.listOffices().subscribe({
      next: (o) => { this.offices.set(o); this.error.set(''); },
      error: (e) => this.error.set(errorText(e)),
    });
  }

  save() {
    const { id, ...body } = this.form()!;
    const c = this.country(body.country);
    const zip = (body.zipCode ?? '').replace(/\s/g, '').toUpperCase();
    const name = (body.name ?? '').trim().toLowerCase();
    if (!this.valid(c, zip)) { this.error.set(`${c?.postalLabel ?? 'Postal code'} must look like ${c?.example ?? ''}`); return; }
    const others = this.offices().filter((o) => o.id !== id);
    if (!id && others.some((o) => o.country === c!.code && o.zipCode === zip)) { this.error.set(`A post office with ${c!.postalLabel} ${zip} already exists`); return; }
    if (others.some((o) => o.name.toLowerCase() === name)) { this.error.set('A post office with this name already exists'); return; }
    this.error.set('');
    const req = id ? this.api.updateOffice(id, body) : this.api.createOffice(body);
    req.subscribe({
      next: () => { this.form.set(null); this.load(); },
      error: (e) => this.error.set(errorText(e)),
    });
  }

  remove(o: PostOffice) {
    if (!confirm(`Delete post office ${o.zipCode}?`)) return;
    this.api.deleteOffice(o.id).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(errorText(e)),
    });
  }
}
