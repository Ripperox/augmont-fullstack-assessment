import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CategoryService } from '../../services/category.service';
import { Category } from '../../models';

@Component({
  selector: 'app-categories',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './categories.html',
  styleUrl: './categories.css',
})
export class Categories {
  private categorySvc = inject(CategoryService);

  readonly categories = signal<Category[]>([]);
  readonly error = signal<string | null>(null);
  readonly editingId = signal<number | null>(null);

  readonly newName = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  readonly editName = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.categorySvc.list().subscribe({
      next: (c) => this.categories.set(c),
      error: () => this.error.set('Could not load categories.'),
    });
  }

  add(): void {
    if (this.newName.invalid) return;
    this.error.set(null);
    this.categorySvc.create(this.newName.value.trim()).subscribe({
      next: () => {
        this.newName.reset();
        this.load();
      },
      error: (err) => this.error.set(err.error?.error ?? 'Could not add category.'),
    });
  }

  startEdit(c: Category): void {
    this.editingId.set(c.id);
    this.editName.setValue(c.name);
  }

  cancelEdit(): void {
    this.editingId.set(null);
  }

  saveEdit(c: Category): void {
    if (this.editName.invalid) return;
    this.categorySvc.update(c.id, this.editName.value.trim()).subscribe({
      next: () => {
        this.editingId.set(null);
        this.load();
      },
      error: (err) => this.error.set(err.error?.error ?? 'Could not update category.'),
    });
  }

  remove(c: Category): void {
    this.error.set(null);
    this.categorySvc.delete(c.id).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(err.error?.error ?? 'Could not delete category.'),
    });
  }
}
