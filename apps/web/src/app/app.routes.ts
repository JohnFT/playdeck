import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage), title: 'PlayDeck · My Bucket List Adventure' },
  { path: 'practice', loadComponent: () => import('./features/practice/practice.page').then((m) => m.PracticePage), title: 'Practice · PlayDeck' },
  { path: 'host', loadChildren: () => import('./features/host/host.routes').then((m) => m.HOST_ROUTES) },
  { path: 'join', loadComponent: () => import('./features/join/join.page').then((m) => m.JoinPage), title: 'Join · PlayDeck' },
  { path: 'join/:pin', loadComponent: () => import('./features/join/join.page').then((m) => m.JoinPage), title: 'Join · PlayDeck' },
  { path: 'play/:sessionId', loadComponent: () => import('./features/play/play.page').then((m) => m.PlayPage), title: 'Play · PlayDeck' },
  { path: 'results/:sessionId', redirectTo: 'play/:sessionId' },
  { path: '**', redirectTo: '' },
];
