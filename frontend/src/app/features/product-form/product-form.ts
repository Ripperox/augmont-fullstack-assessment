import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductService } from '../../services/product.service';
import { CategoryService } from '../../services/category.service';
import { Category } from '../../models';

@Component({
  selector: 'app-product-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './product-form.html',
  styleUrl: './product-form.css',
})
export class ProductForm {
  private fb = inject(FormBuilder);
  private productSvc = inject(ProductService);
  private categorySvc = inject(CategoryService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly categories = signal<Category[]>([]);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);
  readonly editingId = signal<number | null>(null);

  readonly form = this.fb.group({
    name: ['', Validators.required],
    price: [null as number | null, [Validators.required, Validators.min(0)]],
    category_id: [null as number | null, Validators.required],
    image: [''],
  });

  constructor() {
    this.categorySvc.list().subscribe((cats) => this.categories.set(cats));

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = Number(idParam);
      this.editingId.set(id);
      this.productSvc.get(id).subscribe({
        next: (p) =>
          this.form.patchValue({
            name: p.name,
            price: Number(p.price),
            category_id: p.category_id,
            image: p.image ?? '',
          }),
        error: () => this.error.set('Could not load product.'),
      });
    }
  }

  isEdit(): boolean {
    return this.editingId() !== null;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);

    const v = this.form.getRawValue();
    const body = {
      name: v.name!,
      price: Number(v.price),
      category_id: Number(v.category_id),
      image: v.image?.trim() ? v.image.trim() : null,
    };

    const req$ = this.isEdit()
      ? this.productSvc.update(this.editingId()!, body)
      : this.productSvc.create(body);

    req$.subscribe({
      next: () => this.router.navigate(['/products']),
      error: (err) => {
        this.error.set(err.error?.error ?? 'Save failed.');
        this.loading.set(false);
      },
    });
  }
}
