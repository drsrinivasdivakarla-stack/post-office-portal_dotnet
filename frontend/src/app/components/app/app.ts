import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../auth';
import { API_URL } from '../../config';
import { LoadingService } from '../../loading';
import { MasterService } from '../../master';
import { ScopeService } from '../../scope';
import { Theme, THEMES, applyTheme, loadTheme } from '../../theme';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  auth = inject(AuthService);
  scope = inject(ScopeService);
  master = inject(MasterService);
  loading = inject(LoadingService);
  storage = signal('');

  constructor() {
    inject(HttpClient).get<{ storage: string }>(`${API_URL}/health`).subscribe({
      next: (h) => this.storage.set(h.storage === 'postgres' ? 'Database' : 'Memory'),
      error: () => {},
    });
    effect(() => { if (this.auth.token()) { this.scope.load(); this.master.load(); } });
  }

  setCountry(e: Event) { this.scope.select((e.target as HTMLSelectElement).value); }
  themes = THEMES;
  current = signal<Theme>(loadTheme());

  open = signal(false);
  initial = () => (this.auth.user() ?? '?').charAt(0).toUpperCase();

  pick(t: Theme) {
    applyTheme(t);
    this.open.set(false);
    this.current.set(t);
  }
}
