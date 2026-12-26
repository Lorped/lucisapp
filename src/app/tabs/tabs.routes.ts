import type { Routes } from '@angular/router';

import { TabsPage } from './tabs.page';

export const TABS_ROUTES: Routes = [
  {
    path: '',
    component: TabsPage,
    children: [
      {
        path: 'tab1',
        loadComponent: () => import('../tab/tab.page').then((m) => m.TabPage),
        data: { title: 'Personaggio' },
      },
      {
        path: 'tab2',
        loadComponent: () => import('../tab/tab.page').then((m) => m.TabPage),
        data: { title: 'Analizza' },
      },
      {
        path: 'tab3',
        loadComponent: () => import('../tab/tab.page').then((m) => m.TabPage),
        data: { title: 'Messaggi' },
      },
      { path: '', redirectTo: 'tab1', pathMatch: 'full' },
    ],
  },
];
