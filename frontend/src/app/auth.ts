import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { tap, catchError, throwError } from 'rxjs';
import { API_URL } from './api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  token = signal<string | null>(sessionStorage.getItem('token'));
  user = signal<string | null>(sessionStorage.getItem('user'));
  role = signal<string | null>(sessionStorage.getItem('role'));
  isAdmin = () => this.role() === 'ADMIN';

  login(username: string, password: string) {
    return this.http.post<{ token: string; username: string; role: string }>(`${API_URL}/auth/login`, { username, password }).pipe(
      tap((r) => {
        sessionStorage.setItem('token', r.token);
        sessionStorage.setItem('user', r.username);
        sessionStorage.setItem('role', r.role);
        this.role.set(r.role);
        this.token.set(r.token);
        this.user.set(r.username);
      }),
    );
  }

  logout() {
    this.http.post(`${API_URL}/auth/logout`, {}).subscribe({ error: () => {} });
    this.clear();
  }

  clear() {
    sessionStorage.clear();
    this.token.set(null);
    this.user.set(null);
    this.role.set(null);
    this.router.navigate(['/login']);
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const t = auth.token();
  const r = t ? req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }) : req;
  return next(r).pipe(
    catchError((e) => {
      if (e.status === 401 && !req.url.endsWith('/auth/login')) auth.clear();
      return throwError(() => e);
    }),
  );
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAdmin() ? true : inject(Router).createUrlTree(['/dashboard']);
};

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.token() ? true : inject(Router).createUrlTree(['/login']);
};
