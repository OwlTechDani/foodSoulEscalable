import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, catchError, map, of, shareReplay, tap } from 'rxjs';
export interface User { id: string; name: string; email: string; role: 'user' | 'admin'; active?: boolean; }
interface Session { user: User; token: string; }
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly state = new BehaviorSubject<User | undefined>(undefined);
  readonly changes = this.state.asObservable();
  get user() { return this.state.value; }
  private readonly url = 'http://localhost:3000/api/auth';
  private readonly initialLoad?: Observable<User | undefined>;
  constructor(private readonly http: HttpClient, private readonly router: Router) {
    if (this.getToken()) {
      this.initialLoad = this.http.get<{ user: User }>(this.url + '/me').pipe(
        tap(result => this.state.next(result.user)),
        map(result => result.user),
        catchError((error: { status?: number }) => {
          if (error?.status === 401) this.clearSession();
          return of(undefined);
        }),
        shareReplay(1),
      );
      this.initialLoad.subscribe();
    }
  }
  getToken(): string | null { return sessionStorage.getItem('token'); }
  waitForSession(): Observable<User | undefined> { return this.user ? of(this.user) : (this.initialLoad ?? of(undefined)); }
  login(email: string, password: string) {
    return this.http.post<Session>(this.url + '/login', { email, password }).pipe(tap(result => this.setSession(result)));
  }
  register(name: string, email: string, password: string) {
    return this.http.post<Session>(this.url + '/register', { name, email, password }).pipe(tap(result => this.setSession(result)));
  }
  logout() {
    const request = this.getToken() ? this.http.post<void>(this.url + '/logout', {}) : of(undefined);
    return request.pipe(catchError(() => of(undefined)), tap(() => { this.clearSession(); this.router.navigateByUrl('/perfil'); }));
  }
  clearSession() { sessionStorage.removeItem('token'); this.state.next(undefined); }
  canManage(owner: string) { return !!this.user && (this.user.id === owner || this.user.role === 'admin'); }
  private setSession(result: Session) { sessionStorage.setItem('token', result.token); this.state.next(result.user); }
}
