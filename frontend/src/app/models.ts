export interface Category {
  id: number;
  unique_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: number;
  unique_id: string;
  name: string;
  image: string | null;
  price: string | number; // Postgres returns decimals as strings
  category_id: number;
  category_name?: string;
  created_at: string;
}

export interface ProductInput {
  name: string;
  price: number;
  category_id: number;
  image?: string | null;
}

// Shape returned by the paginated list endpoint
export interface Paged<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
