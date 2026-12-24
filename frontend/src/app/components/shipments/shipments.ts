import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorText } from '../../api.service';
import { ScopeService } from '../../scope';
import { LoadingService } from '../../loading';
import { MasterService } from '../../master';
import { Page, PostOffice, Shipment, ShipmentInput } from '../../models';

@Component({
  selector: 'app-shipments',
  imports: [FormsModule],
  templateUrl: './shipments.html',
})
export class Shipments {
  private api = inject(ApiService);
  scope = inject(ScopeService);
  master = inject(MasterService);
  loading = inject(LoadingService);

  offices = signal<PostOffice[]>([]);
  data = signal<Page<Shipment>>({ items: [], total: 0, page: 1, pageSize: 10 });
  error = signal('');

  filter = { status: '', locationId: '', weightBand: '', type: '', shipmentNumber: '' };
  page = 1;
  pageSize = 10;

  form = signal<(ShipmentInput & { id?: string }) | null>(null);

  constructor() {
    effect(() => {
      this.scope.selected(); // reload when the country changes
      untracked(() => { this.form.set(null); this.page = 1; this.filter.locationId = ''; this.init(); });
    });
  }

  init() {
    this.api.listOffices().subscribe({ next: (o) => this.offices.set(o), error: (e) => this.error.set(errorText(e)) });
    this.load();
  }

  load() {
    this.api.listShipments({ ...this.filter, page: this.page, pageSize: this.pageSize }).subscribe({
      next: (d) => { this.data.set(d); this.error.set(''); },
      error: (e) => this.error.set(errorText(e)),
    });
  }

  search() { this.page = 1; this.load(); }
  reset() {
    this.filter = { status: '', locationId: '', weightBand: '', type: '', shipmentNumber: '' };
    this.search();
  }
  go(p: number) { this.page = p; this.load(); }
  get pages() { return Math.max(1, Math.ceil(this.data().total / this.data().pageSize)); }

  office(id: string) {
    const o = this.offices().find((x) => x.id === id);
    return o ? `${o.zipCode} – ${o.name}` : id;
  }

  add() {
    const [first] = this.offices();
    this.form.set({
      type: this.master.data().types[0]?.code, status: this.master.data().statuses[0]?.code, weightKg: 1,
      originId: first?.id, destinationId: first?.id, locationId: first?.id,
    });
  }
  edit(s: Shipment) { this.form.set({ ...s }); }
  cancel() { this.form.set(null); }

  //Surya Comments 
  // First user filles form and save() in the shipments.
  save() {
    const { id, shipmentNumber, ...body } = this.form()!; // the number is created by the server
    const req = id ? this.api.updateShipment(id, body) : this.api.createShipment(body);
    req.subscribe({
      next: () => { this.form.set(null); this.load(); },
      error: (e) => this.error.set(errorText(e)),
    });
  }

  remove(s: Shipment) {
    if (!confirm(`Delete shipment ${s.shipmentNumber}?`)) return;
    this.api.deleteShipment(s.id).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(errorText(e)),
    });
  }
}
