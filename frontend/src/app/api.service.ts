import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ScopeService } from './scope';
import { Country, Page, PostOffice, Shipment, ShipmentInput, ShipmentQuery } from './models';

export { API_URL } from './config';
import { API_URL } from './config';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private scope = inject(ScopeService);
  private country() { return this.scope.selected() || undefined; }

  listShipments(q: ShipmentQuery): Observable<Page<Shipment>> {
    let params = new HttpParams();
    if (this.country()) params = params.set('country', this.country()!);
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') params = params.set(k, String(v));
    return this.http.get<Page<Shipment>>(`${API_URL}/shipments`, { params });
  }
  createShipment(s: ShipmentInput) { return this.http.post<Shipment>(`${API_URL}/shipments`, s); }
  updateShipment(id: string, s: ShipmentInput) { return this.http.put<Shipment>(`${API_URL}/shipments/${id}`, s); }
  deleteShipment(id: string) { return this.http.delete<void>(`${API_URL}/shipments/${id}`); }

  suggestCountry(code: string) { return this.http.get<Country>(`${API_URL}/countries/suggest/${encodeURIComponent(code)}`); }
  addCountry(c: Partial<Country>) { return this.http.post<{ code: string }>(`${API_URL}/countries`, c); }
  deleteCountry(code: string) { return this.http.delete<void>(`${API_URL}/countries/${code}`); }
  listCountries() { return this.http.get<Country[]>(`${API_URL}/countries`); }
  lookupPostal(country: string, zip: string) { return this.http.get<PostOffice & { displayName: string }>(`${API_URL}/lookup/${country}/${encodeURIComponent(zip)}`); }
  listOffices() {
    const country = this.country();
    return this.http.get<PostOffice[]>(`${API_URL}/post-offices`, { params: country ? { country } : {} });
  }
  stats<T>() {
    const country = this.country();
    return this.http.get<T>(`${API_URL}/stats`, { params: country ? { country } : {} });
  }
  createOffice(o: Partial<PostOffice>) { return this.http.post<PostOffice>(`${API_URL}/post-offices`, o); }
  updateOffice(id: string, o: Partial<PostOffice>) { return this.http.put<PostOffice>(`${API_URL}/post-offices/${id}`, o); }
  deleteOffice(id: string) { return this.http.delete<void>(`${API_URL}/post-offices/${id}`); }
}

export function errorText(e: any): string {
  return e?.error?.error ?? e?.message ?? 'Something went wrong';
}
