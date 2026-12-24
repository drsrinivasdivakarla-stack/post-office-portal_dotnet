import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './auth';
import { Docs } from './components/docs/docs';
import { MasterDataPage } from './components/master-page/master-page';
import { Dashboard } from './components/dashboard/dashboard';
import { Login } from './components/login/login';
import { Offices } from './components/offices/offices';
import { Shipments } from './components/shipments/shipments';

export const routes: Routes = [
  { path: 'login', component: Login },
  {
    path: '', canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', component: Dashboard },
      { path: 'shipments', component: Shipments },
      { path: 'post-offices', component: Offices },
      { path: 'docs', component: Docs },
      { path: 'master-data', component: MasterDataPage, canActivate: [adminGuard] },
    ],
  },
  { path: '**', redirectTo: '' },
];
