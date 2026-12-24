import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Shipments } from '../shipments/shipments';
import { API_URL } from '../../api.service';

describe('Shipments', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  it('loads offices and shipments, sends filters and page', () => {
    localStorage.setItem('country', 'NL');
    const c = TestBed.createComponent(Shipments).componentInstance;
    TestBed.tick();
    http.expectOne((r) => r.url === `${API_URL}/post-offices`).flush([]);
    http.expectOne((r) => r.url === `${API_URL}/shipments`).flush({ items: [], total: 0, page: 1, pageSize: 10 });

    c.filter.status = 'DELIVERED';
    c.filter.shipmentNumber = 'SH1';
    c.go(2);
    const r = http.expectOne((r) => r.url === `${API_URL}/shipments`);
    expect(r.request.params.get('status')).toBe('DELIVERED');
    expect(r.request.params.get('shipmentNumber')).toBe('SH1');
    expect(r.request.params.get('page')).toBe('2');
    expect(r.request.params.has('weightBand')).toBe(false);
    expect(r.request.params.get('country')).toBe('NL');
  });
});
