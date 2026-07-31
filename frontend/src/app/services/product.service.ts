import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from './auth.service';
import { Paged, Product, ProductInput } from '../models';

export interface ListParams {
  page: number;
  limit: number;
  sort: string;
  order: string;
  search: string;
}

export interface BulkResult {
  inserted: number;
  skipped: number;
  errors?: string[];
}

@Injectable({ providedIn: 'root' })
export class ProductService {
  private http = inject(HttpClient);

  list(params: ListParams): Observable<Paged<Product>> {
    const httpParams = new HttpParams()
      .set('page', params.page)
      .set('limit', params.limit)
      .set('sort', params.sort)
      .set('order', params.order)
      .set('search', params.search);
    return this.http.get<Paged<Product>>(`${API}/products`, { params: httpParams });
  }

  get(id: number): Observable<Product> {
    return this.http.get<Product>(`${API}/products/${id}`);
  }

  create(body: ProductInput): Observable<Product> {
    return this.http.post<Product>(`${API}/products`, body);
  }

  update(id: number, body: ProductInput): Observable<Product> {
    return this.http.put<Product>(`${API}/products/${id}`, body);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${API}/products/${id}`);
  }

  bulkUpload(file: File): Observable<BulkResult> {
    const form = new FormData();
    form.append('file', file);
    // Note: do NOT set Content-Type — the browser adds the multipart boundary itself.
    return this.http.post<BulkResult>(`${API}/products/bulk-upload`, form);
  }

  report(format: 'csv' | 'xlsx'): Observable<Blob> {
    // responseType 'blob' because the response is a downloadable file, not JSON.
    return this.http.get(`${API}/products/report`, {
      params: new HttpParams().set('format', format),
      responseType: 'blob',
    });
  }
}
