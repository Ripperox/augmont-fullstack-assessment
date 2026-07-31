import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from './auth.service';
import { Category } from '../models';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private http = inject(HttpClient);

  list(): Observable<Category[]> {
    return this.http.get<Category[]>(`${API}/categories`);
  }

  create(name: string): Observable<Category> {
    return this.http.post<Category>(`${API}/categories`, { name });
  }

  update(id: number, name: string): Observable<Category> {
    return this.http.put<Category>(`${API}/categories/${id}`, { name });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${API}/categories/${id}`);
  }
}
