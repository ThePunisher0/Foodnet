import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ProductService, Product } from '../product.service';
import {
  LucideAngularModule,
  Search,
  Edit2,
  PackageX,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
  Check,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-angular';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './products.component.html',
  styleUrl: './products.component.scss',
})
export class ProductsComponent implements OnInit {
  products: Product[] = [];
  loading = true;
  searchTerm = '';

  currentPage = 1;
  pageSize = 10;
  Math = Math;

  readonly SearchIcon = Search;
  readonly Edit2Icon = Edit2;
  readonly PackageXIcon = PackageX;
  readonly ChevronLeftIcon = ChevronLeft;
  readonly ChevronRightIcon = ChevronRight;
  readonly ChevronsLeftIcon = ChevronsLeft;
  readonly ChevronsRightIcon = ChevronsRight;
  readonly XIcon = X;
  readonly CheckIcon = Check;
  readonly ArrowUpDownIcon = ArrowUpDown;
  readonly ArrowUpIcon = ArrowUp;
  readonly ArrowDownIcon = ArrowDown;

  variantSortDir: 'none' | 'asc' | 'desc' = 'none';

  private searchSubject = new Subject<string>();

  constructor(
    private productService: ProductService,
    private router: Router,
  ) {
    this.searchSubject
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe((term) => {
        this.fetchProducts(term);
      });
  }

  ngOnInit(): void {
    this.fetchProducts();
  }

  fetchProducts(term: string = ''): void {
    this.loading = true;
    this.productService.getProducts(term).subscribe({
      next: (data) => {
        this.products = data;
        this.currentPage = 1;
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to fetch products', err);
        this.loading = false;
      },
    });
  }

  onSearchChange(): void {
    this.searchSubject.next(this.searchTerm);
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.searchSubject.next('');
  }

  editProduct(product: Product): void {
    this.router.navigate(['/dashboard/products', product.productid, 'edit']);
  }

  toggleVariantSort(): void {
    if (this.variantSortDir === 'none') {
      this.variantSortDir = 'asc';
    } else if (this.variantSortDir === 'asc') {
      this.variantSortDir = 'desc';
    } else {
      this.variantSortDir = 'none';
    }
    this.sortProducts();
  }

  private sortProducts(): void {
    if (this.variantSortDir === 'none') {
      // Restore original order by product ID descending
      this.products.sort((a, b) => b.productid - a.productid);
    } else {
      this.products.sort((a, b) => {
        const aHas = a.varianttype?.toLowerCase() === 'sizevariant' ? 1 : 0;
        const bHas = b.varianttype?.toLowerCase() === 'sizevariant' ? 1 : 0;
        return this.variantSortDir === 'asc' ? bHas - aHas : aHas - bHas;
      });
    }
    this.currentPage = 1;
  }

  get paginatedProducts(): Product[] {
    const startIndex = (this.currentPage - 1) * this.pageSize;
    return this.products.slice(startIndex, startIndex + this.pageSize);
  }

  get totalPages(): number {
    return Math.ceil(this.products.length / this.pageSize);
  }

  getVisiblePages(): number[] {
    const total = this.totalPages;
    if (total <= 3) {
      return Array(total)
        .fill(0)
        .map((x, i) => i + 1);
    }
    let start = this.currentPage - 1;
    let end = this.currentPage + 1;
    if (start < 1) {
      start = 1;
      end = 3;
    }
    if (end > total) {
      end = total;
      start = total - 2;
    }
    const pages = [];
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
    }
  }

  prevPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
    }
  }
}
