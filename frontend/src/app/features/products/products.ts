import { Component, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { ProductService } from '../../services/product.service';
import { AuthService } from '../../services/auth.service';
import { Product } from '../../models';

type SortOption = 'newest' | 'price_asc' | 'price_desc';

@Component({
  selector: 'app-products',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, DecimalPipe],
  templateUrl: './products.html',
  styleUrl: './products.css',
})
export class Products {
  private productSvc = inject(ProductService);
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly products = signal<Product[]>([]);
  readonly page = signal(1);
  readonly limit = signal(10);
  readonly total = signal(0);
  readonly totalPages = signal(0);
  readonly sort = signal<SortOption>('newest');
  readonly loading = signal(false);
  readonly message = signal<string | null>(null);

  readonly search = new FormControl('', { nonNullable: true });

  constructor() {
    // Debounce keystrokes so we hit the API at most every 300ms, not per letter.
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => {
        this.page.set(1);
        this.load();
      });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    const [sort, order] = this.sortParams();
    this.productSvc
      .list({
        page: this.page(),
        limit: this.limit(),
        sort,
        order,
        search: this.search.value,
      })
      .subscribe({
        next: (res) => {
          this.products.set(res.data);
          this.total.set(res.total);
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: () => {
          this.message.set('Could not load products. Is the backend running?');
          this.loading.set(false);
        },
      });
  }

  private sortParams(): [string, string] {
    switch (this.sort()) {
      case 'price_asc':
        return ['price', 'asc'];
      case 'price_desc':
        return ['price', 'desc'];
      default:
        return ['created_at', 'desc'];
    }
  }

  onSortChange(value: string): void {
    this.sort.set(value as SortOption);
    this.page.set(1);
    this.load();
  }

  prev(): void {
    if (this.page() > 1) {
      this.page.update((p) => p - 1);
      this.load();
    }
  }

  next(): void {
    if (this.page() < this.totalPages()) {
      this.page.update((p) => p + 1);
      this.load();
    }
  }

  remove(p: Product): void {
    this.productSvc.delete(p.id).subscribe({
      next: () => {
        this.message.set(`Deleted "${p.name}".`);
        // If we just deleted the only row on this page, step back one page.
        if (this.products().length === 1 && this.page() > 1) {
          this.page.update((n) => n - 1);
        }
        this.load();
      },
      error: () => this.message.set('Delete failed.'),
    });
  }

  onBulkFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.loading.set(true);
    this.productSvc.bulkUpload(file).subscribe({
      next: (res) => {
        const why = res.errors?.length ? ` (e.g. ${res.errors[0]})` : '';
        this.message.set(
          `Bulk upload complete: ${res.inserted} inserted, ${res.skipped} skipped.${why}`,
        );
        input.value = '';
        this.page.set(1);
        this.load();
      },
      error: (err) => {
        this.message.set(err.error?.error ?? 'Bulk upload failed.');
        this.loading.set(false);
        input.value = '';
      },
    });
  }

  exportReport(format: 'csv' | 'xlsx'): void {
    this.productSvc.report(format).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `products.${format}`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.message.set('Export failed.'),
    });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
