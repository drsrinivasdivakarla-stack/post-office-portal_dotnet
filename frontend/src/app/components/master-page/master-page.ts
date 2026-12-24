import { Component, signal } from '@angular/core';
import { Countries } from '../countries/countries';
import { MasterList } from '../master-list/master-list';

@Component({
  selector: 'app-master-page',
  imports: [Countries, MasterList],
  templateUrl: './master-page.html',
})
export class MasterDataPage {
  tabs = [
    { key: 'countries', icon: '🌍', label: 'Countries' },
    { key: 'types', icon: '✉️', label: 'Shipment types' },
    { key: 'statuses', icon: '📍', label: 'Statuses' },
    { key: 'weightBands', icon: '⚖️', label: 'Weight bands' },
  ];
  tab = signal('countries');
}
