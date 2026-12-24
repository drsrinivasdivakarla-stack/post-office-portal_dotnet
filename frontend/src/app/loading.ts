import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';

/** Counts running server calls, so the app can show a loader while data is on its way. */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private active = signal(0);
  busy = computed(() => this.active() > 0);
  start() { this.active.update((n) => n + 1); }
  stop() { this.active.update((n) => Math.max(0, n - 1)); }
}

export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  const loading = inject(LoadingService);
  loading.start();
  return next(req).pipe(finalize(() => loading.stop()));
};
