import { Routes } from '@angular/router';

// Host routes are protected by the host key the server issued at session creation (kept in this browser).
// Without it, the pages render an "unauthorized" state and every host command is rejected server-side.
export const HOST_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./host.page').then((m) => m.HostPage), title: 'Host · PlayDeck' },
  { path: ':sessionId/lobby', loadComponent: () => import('./host-lobby.page').then((m) => m.HostLobbyPage), title: 'Lobby · PlayDeck' },
  { path: ':sessionId/adventure', loadComponent: () => import('../practice/practice.page').then((m) => m.PracticePage), title: 'Live · PlayDeck' },
  { path: ':sessionId/feedback', loadComponent: () => import('./host-feedback.page').then((m) => m.HostFeedbackPage), title: 'Feedback · PlayDeck' },
  { path: ':sessionId/checkpoint/:checkpointId', redirectTo: ':sessionId/adventure' },
  { path: ':sessionId/millionaire', redirectTo: ':sessionId/adventure' },
];
