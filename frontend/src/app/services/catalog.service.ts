import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { User } from './auth.service';
export interface CatalogItem { id: string; kind: 'category' | 'tag' | 'type'; name: string; }
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly url = 'http://localhost:3000/api/admin';
  constructor(private readonly http: HttpClient) {}
  getAll() { return this.http.get<{data: CatalogItem[]}>(this.url + '/catalog').pipe(map(r => r.data)); }
  save(item: {kind: string; name: string}, id = '') {
    return id ? this.http.put(this.url + '/catalog/' + id, item) : this.http.post(this.url + '/catalog', item);
  }
  delete(id: string) { return this.http.delete(this.url + '/catalog/' + id); }
  users() { return this.http.get<{data: User[]}>(this.url + '/users').pipe(map(r => r.data)); }
  updateUser(user: User) { return this.http.put(this.url + '/users/' + user.id, { active: user.active, role: user.role }); }
}
