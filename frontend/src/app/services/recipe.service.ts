import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Recipe, RecipeInput, RecipeComment } from '../models/recipe.interface';

@Injectable({ providedIn: 'root' })
export class RecipeService {
  private readonly apiUrl = 'http://localhost:3000/api/recipes';
  constructor(private readonly http: HttpClient) {}

  getAll(type = ''): Observable<Recipe[]> {
    return this.http.get<{ data: Recipe[] }>(this.apiUrl, { params: { type } }).pipe(map(response => response.data));
  }
  getPage(page: number, q = '', category = '', type = '', tag = '', sort = 'recent') {
    return this.http.get<{ data: Recipe[]; page: number; total: number; totalPages: number }>(this.apiUrl, { params: { page, limit: 6, q, category, type, tag, sort } });
  }
  getById(id: string): Observable<Recipe> {
    return this.http.get<{ data: Recipe }>(`${this.apiUrl}/${encodeURIComponent(id)}`).pipe(map(response => response.data));
  }
  create(recipe: RecipeInput): Observable<Recipe> {
    return this.http.post<{ data: Recipe }>(this.apiUrl, recipe).pipe(map(response => response.data));
  }
  update(id: string, recipe: RecipeInput): Observable<Recipe> {
    return this.http.put<{ data: Recipe }>(`${this.apiUrl}/${encodeURIComponent(id)}`, recipe).pipe(map(response => response.data));
  }
  setLike(id: string, liked: boolean) {
    const url = `${this.apiUrl}/${encodeURIComponent(id)}/like`;
    return (liked ? this.http.put<{ data: string[] }>(url, {}) : this.http.delete<{ data: string[] }>(url)).pipe(map(response => response.data));
  }
  addComment(id: string, text: string) { return this.http.post<{data: RecipeComment[]}>(`${this.apiUrl}/${id}/comments`, { text }).pipe(map(r => r.data)); }
  updateComment(id: string, commentId: string, text: string) { return this.http.put(`${this.apiUrl}/${id}/comments/${commentId}`, { text }); }
  deleteComment(id: string, commentId: string) { return this.http.delete(`${this.apiUrl}/${id}/comments/${commentId}`); }
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${encodeURIComponent(id)}`);
  }
}
