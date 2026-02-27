import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Product {
  productid: number;
  productname: string;
  varianttype: string;
  document_url?: string;
  imageError?: boolean;
}

export interface ProductCatalogue {
  id: number;
  is_active: number | boolean;
  product_base_rate: number;
  product_tax_rate: number;
  product_mrp: number;
  min_order_qty: number;
  size?: number | string | null;
  sizeUomId: number | null;
  saleUomId: number | null;
  sizevariants?: any[]; // JSON array from prodctlgprods.sizevariants column
}

export interface SizeVariant {
  id?: number; // undefined for newly added (not yet saved)
  isNew?: boolean; // UI-only flag for newly added rows
  // DB fields
  size?: string | null; // numeric size qty stored as string in DB
  size_uom?: string | null;
  product_base_rate?: number | null;
  product_tax_rate?: number | null;
  product_mrp?: number | null;
  is_active: number | boolean;
  variantproductId?: number;
  // User-facing fields (mapped to DB on save)
  baseUOM?: string | null; // same as size_uom
  saleQty?: number | null; // same as size (numeric)
  sellingUOM?: string | null; // descriptive label
  productPrice?: number | null; // same as product_base_rate
  salePrice?: number | null; // same as product_mrp
  taxRate?: number | null; // same as product_tax_rate
  sizeUomId?: number | null;
  saleUomId?: number | null;
  min_order_qty?: number | null;
}

export interface Uom {
  id: number;
  unit_name: string;
  unit: string;
}

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private apiUrl = 'http://localhost:3000/api/products';
  private baseUrl = 'http://localhost:3000/api';

  constructor(private http: HttpClient) {}

  getProducts(searchTerm?: string): Observable<Product[]> {
    let params = new HttpParams();
    if (searchTerm) {
      params = params.set('search', searchTerm);
    }
    return this.http.get<Product[]>(this.apiUrl, { params });
  }

  updateProductVariant(id: number, variantType: string): Observable<any> {
    return this.http.put(`${this.apiUrl}/${id}/variant`, { variantType });
  }

  // Phase 2: Catalogue APIs
  getCatalogue(productId: number | string): Observable<ProductCatalogue> {
    return this.http.get<ProductCatalogue>(
      `${this.apiUrl}/${productId}/catalogue`,
    );
  }

  updateCatalogue(
    catalogId: number,
    payload: Partial<ProductCatalogue>,
  ): Observable<any> {
    return this.http.put(`${this.apiUrl}/catalogue/${catalogId}`, payload);
  }

  getVariants(catalogId: number): Observable<SizeVariant[]> {
    return this.http.get<SizeVariant[]>(
      `${this.apiUrl}/catalogue/${catalogId}/variants`,
    );
  }

  updateVariant(
    variantId: number,
    payload: Partial<SizeVariant>,
  ): Observable<any> {
    return this.http.put(
      `${this.apiUrl}/catalogue/variant/${variantId}`,
      payload,
    );
  }

  getUoms(): Observable<Uom[]> {
    return this.http.get<Uom[]>(`${this.baseUrl}/uoms`);
  }

  /** Phase 3: Unified hierarchy save */
  saveHierarchy(
    productId: number,
    payload: {
      product: any;
      catalogue: any;
      sizeVariants: any[];
    },
  ): Observable<any> {
    return this.http.put(`${this.apiUrl}/${productId}/hierarchy`, payload);
  }
}
