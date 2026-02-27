import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ProductService,
  Product,
  ProductCatalogue,
  SizeVariant,
  Uom,
} from '../product.service';
import {
  LucideAngularModule,
  ArrowLeft,
  Save,
  Edit2,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  X,
} from 'lucide-angular';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { CustomSelectComponent } from '../custom-select/custom-select.component';
import { S3UploadService } from '../s3-upload.service';

function normalizeActive(val: any): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'boolean') return val;
  return Number(val) > 0; // handles 0, 1, 2
}

// Build a SizeVariant from the JSON structure stored in prodctlgprods.sizevariants
// JSON uses: Id, baseUOM, saleQty, taxRate, salePrice, productPrice, sellingUOM, etc.
function buildVariantFromJSON(v: any, catalogueId: number): SizeVariant {
  return {
    id: v.Id ?? v.id,
    is_active: normalizeActive(v.is_active ?? 1),
    baseUOM: v.baseUOM || '',
    saleQty: v.saleQty != null ? Number(v.saleQty) : null,
    sellingUOM: v.sellingUOM || '',
    productPrice: v.productPrice != null ? Number(v.productPrice) : null,
    salePrice: v.salePrice != null ? Number(v.salePrice) : null,
    taxRate: v.taxRate != null ? Number(v.taxRate) : null,
    sizeUomId: v.sizeUomId || null,
    saleUomId: v.saleUomId || null,
    min_order_qty: v.min_order_qty != null ? Number(v.min_order_qty) : 1,
    variantproductId: catalogueId,
    isNew: false,
  };
}

function newVariant(catalogueId: number): SizeVariant {
  return {
    is_active: true,
    isNew: true,
    baseUOM: '',
    saleQty: null,
    sellingUOM: '',
    productPrice: null,
    salePrice: null,
    taxRate: 0,
    sizeUomId: null,
    saleUomId: null,
    min_order_qty: 1,
    variantproductId: catalogueId,
  };
}

@Component({
  selector: 'app-product-edit',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    CustomSelectComponent,
  ],
  templateUrl: './product-edit.component.html',
  styleUrl: './product-edit.component.scss',
})
export class ProductEditComponent implements OnInit {
  // Section A — Product Level
  product: Product | null = null;
  editVariantType = '';
  productSize: number | null = null;
  productSizeUomId: number | null = null;
  productSaleUomId: number | null = null;

  // Section B — Catalogue Level
  catalogue: ProductCatalogue | null = null;

  // Section C — Size Variants
  variants: SizeVariant[] = [];
  hasVariants = false; // true when at least one variant exists

  // Supporting data
  uoms: Uom[] = [];

  get uomOptions() {
    return this.uoms.map((u) => ({
      label: `${u.unit_name} (${u.unit})`,
      value: u.id,
    }));
  }

  get taxOptions() {
    return [
      { label: '5%', value: 0.05 },
      { label: '12%', value: 0.12 },
      { label: '18%', value: 0.18 },
      { label: '28%', value: 0.28 },
    ];
  }

  get variantUomOptions() {
    return this.uoms.map((u) => ({ label: u.unit, value: u.id }));
  }

  // UI state
  loading = true;
  saving = false;
  saveSuccess = false;
  error = '';
  validationErrors: string[] = [];

  // Image Modal state
  isImageModalOpen = false;
  isImageUploading = false;
  dragOver = false;
  imageUploadError = '';
  isDeleteDialogOpen = false;
  tempImageUrl: string | null = null;
  tempImageName = '';
  
  // Track the original image to only delete it from S3 on Save
  originalImageUrl: string | undefined = undefined;
  // Track the temporary ones uploaded during this session to delete them if Cancel is clicked
  uploadedUrlsDuringSession: string[] = [];

  readonly ArrowLeftIcon = ArrowLeft;
  readonly SaveIcon = Save;
  readonly Edit2Icon = Edit2;
  readonly PlusIcon = Plus;
  readonly Trash2Icon = Trash2;
  readonly AlertCircleIcon = AlertCircle;
  readonly CheckCircleIcon = CheckCircle;
  readonly RefreshCwIcon = RefreshCw;
  readonly XIcon = X;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private productService: ProductService,
    private s3UploadService: S3UploadService
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.router.navigate(['/dashboard/products']);
      return;
    }
    this.loadData(id);
  }

  loadData(productId: string): void {
    this.loading = true;
    this.error = '';

    forkJoin({
      uoms: this.productService.getUoms().pipe(catchError(() => of([]))),
      products: this.productService
        .getProducts()
        .pipe(catchError(() => of([]))),
    }).subscribe(({ uoms, products }) => {
      this.uoms = uoms as Uom[];
      const found = (products as Product[]).find(
        (p) => String(p.productid) === productId,
      );
      if (!found) {
        this.handleDataError('Product not found.');
        return;
      }

      this.product = found;
      this.originalImageUrl = found.document_url; // Map starting state
      this.editVariantType = found.varianttype || '';

      this.productService.getCatalogue(productId).subscribe({
        next: (cat) => {
          if (cat) {
            this.catalogue = {
              ...cat,
              is_active: normalizeActive(cat.is_active) as any,
              product_base_rate:
                cat.product_base_rate != null
                  ? Number(cat.product_base_rate)
                  : (null as any),
              product_mrp:
                cat.product_mrp != null
                  ? Number(cat.product_mrp)
                  : (null as any),
              product_tax_rate:
                cat.product_tax_rate != null
                  ? Number(cat.product_tax_rate)
                  : (null as any),
              min_order_qty:
                cat.min_order_qty != null ? Number(cat.min_order_qty) : 1,
            };
            this.productSize = cat.size != null ? Number(cat.size) : null;
            this.productSizeUomId = cat.sizeUomId;
            this.productSaleUomId = cat.saleUomId;

            // Read variants from the JSON column embedded in the catalogue response
            const rawVariants: any[] = Array.isArray(cat.sizevariants)
              ? cat.sizevariants
              : [];
            this.variants = rawVariants.map((v) =>
              buildVariantFromJSON(v, cat.id),
            );
            this.hasVariants = this.variants.length > 0;
            this.loading = false;
          } else {
            this.catalogue = null;
            this.variants = [];
            this.loading = false;
          }
        },
        error: () => this.handleDataError('Failed to load catalogue.'),
      });
    });
  }

  handleDataError(msg: string): void {
    this.error = msg;
    this.loading = false;
  }

  // ─── UMID sync ───
  onProductSizeUomChange(): void {
    if (this.catalogue) this.catalogue.sizeUomId = this.productSizeUomId;
  }
  onProductSaleUomChange(): void {
    if (this.catalogue) this.catalogue.saleUomId = this.productSaleUomId;
  }
  onCatSizeUomChange(): void {
    this.productSizeUomId = this.catalogue?.sizeUomId ?? null;
  }
  onCatSaleUomChange(): void {
    this.productSaleUomId = this.catalogue?.saleUomId ?? null;
  }

  // ─── Price auto-calculation (catalogue level) ───
  onCatBaseRateChange(): void {
    if (!this.catalogue) return;
    const base = Number(this.catalogue.product_base_rate);
    const tax = Number(this.catalogue.product_tax_rate ?? 0);
    if (!isNaN(base) && base >= 0)
      this.catalogue.product_mrp = parseFloat((base * (1 + tax)).toFixed(2));
  }
  onCatMrpChange(): void {
    if (!this.catalogue) return;
    const mrp = Number(this.catalogue.product_mrp);
    const tax = Number(this.catalogue.product_tax_rate ?? 0);
    if (!isNaN(mrp) && mrp >= 0 && 1 + tax > 0)
      this.catalogue.product_base_rate = parseFloat(
        (mrp / (1 + tax)).toFixed(2),
      );
  }
  onCatTaxRateChange(): void {
    this.onCatBaseRateChange();
  }

  // ─── Price auto-calculation (variant level) ───
  onVariantBaseRateChange(v: SizeVariant): void {
    const base = Number(v.productPrice);
    const tax = Number(v.taxRate ?? 0);
    if (!isNaN(base) && base >= 0)
      v.salePrice = parseFloat((base * (1 + tax)).toFixed(2));
  }
  onVariantSalePriceChange(v: SizeVariant): void {
    const mrp = Number(v.salePrice);
    const tax = Number(v.taxRate ?? 0);
    if (!isNaN(mrp) && mrp >= 0 && 1 + tax > 0)
      v.productPrice = parseFloat((mrp / (1 + tax)).toFixed(2));
  }
  onVariantTaxRateChange(v: SizeVariant): void {
    this.onVariantBaseRateChange(v);
  }

  // ─── Variant management ───
  addVariant(): void {
    const catId = this.catalogue?.id ?? 0;
    this.variants.push(newVariant(catId));
    this.hasVariants = true;
  }

  removeVariant(index: number): void {
    this.variants.splice(index, 1);
    this.hasVariants = this.variants.length > 0;
  }

  // ─── Validation ───
  validate(): boolean {
    this.validationErrors = [];

    if (!this.hasVariants && this.catalogue) {
      // Single-size mode: validate catalogue pricing
      if ((this.catalogue.min_order_qty ?? 1) < 1)
        this.validationErrors.push('MOQ must be at least 1.');
      if (
        (this.catalogue.product_tax_rate ?? 0) < 0 ||
        (this.catalogue.product_tax_rate ?? 0) > 100
      )
        this.validationErrors.push('Catalogue tax rate must be 0–100.');
      if ((this.catalogue.product_base_rate ?? 0) < 0)
        this.validationErrors.push('Base rate cannot be negative.');
    }

    for (let i = 0; i < this.variants.length; i++) {
      const v = this.variants[i];
      const label = v.baseUOM || `Variant #${i + 1}`;

      if ((v.saleQty ?? 0) <= 0)
        this.validationErrors.push(`${label}: Sale Qty must be > 0.`);
      if ((v.taxRate ?? 0) < 0 || (v.taxRate ?? 0) > 100)
        this.validationErrors.push(`${label}: Tax rate must be 0–100.`);
      if ((v.productPrice ?? 0) < 0)
        this.validationErrors.push(`${label}: Base price cannot be negative.`);
      if ((v.salePrice ?? 0) < (v.productPrice ?? 0))
        this.validationErrors.push(
          `${label}: Sale price must be ≥ base price.`,
        );
      if ((v.min_order_qty ?? 1) < 1)
        this.validationErrors.push(`${label}: MOQ must be at least 1.`);
    }

    return this.validationErrors.length === 0;
  }

  // ─── Save ───
  save(): void {
    if (!this.product) return;
    if (!this.validate()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    this.saving = true;
    this.error = '';
    this.saveSuccess = false;

    // Build unified payload
    const payload = {
      product: {
        productname: this.product.productname,
        variant_type: this.editVariantType,
        sizeUomId: this.productSizeUomId,
        saleUomId: this.productSaleUomId,
        document_url: this.product?.document_url || null,
      },
      catalogue: this.catalogue
        ? {
            ...this.catalogue,
            is_active: (this.catalogue.is_active as any) ? 1 : 0,
            size: this.productSize,
            sizeUomId: this.productSizeUomId,
            saleUomId: this.productSaleUomId,
          }
        : null,
      // Serialize in the EXACT same JSON structure stored in prodctlgprods.sizevariants
      sizeVariants: this.variants.map((v, idx) => ({
        Id: v.id ?? idx + 1,
        baseUOM: v.baseUOM,
        saleQty: String(v.saleQty ?? ''),
        sellingUOM: v.sellingUOM,
        productPrice: String(v.productPrice ?? ''),
        salePrice: String(v.salePrice ?? ''),
        taxRate: String(v.taxRate ?? ''),
        sizeUomId: v.sizeUomId,
        saleUomId: v.saleUomId,
        min_order_qty: String(v.min_order_qty ?? 1),
        cost_price: '',
        productDisplayName: this.product?.productname || '',
      })),
    };

    this.productService
      .saveHierarchy(this.product.productid, payload)
      .pipe(
        catchError((err) =>
          of({ error: true, msg: err?.error?.message || 'Failed to save.' }),
        ),
      )
      .subscribe(async (result: any) => {
        this.saving = false;
        if (result?.error) {
          this.error = result.msg;
        } else {
          this.saveSuccess = true;
          
          // Cleanup Old S3 file if it was replaced or deleted entirely
          if (this.originalImageUrl && this.originalImageUrl !== this.product?.document_url) {
            await this.s3UploadService.deleteFileByUrl(this.originalImageUrl);
          }

          // Cleanup any stray files uploaded during mapping but abandoned before hitting Save
          const abandonedFiles = this.uploadedUrlsDuringSession.filter(
            url => url !== this.product?.document_url
          );
          for (const abandonedUrl of abandonedFiles) {
            await this.s3UploadService.deleteFileByUrl(abandonedUrl);
          }
          
          setTimeout(() => this.router.navigate(['/dashboard/products']), 1200);
        }
      });
  }

  cancel(): void {
    // If we cancel, delete any temporary images we uploaded to S3 during this session
    this.uploadedUrlsDuringSession.forEach(url => {
        this.s3UploadService.deleteFileByUrl(url);
    });

    this.router.navigate(['/dashboard/products']);
  }

  getUomLabel(id: number | null): string {
    if (!id) return '—';
    const u = this.uoms.find((x) => x.id === id);
    return u ? `${u.unit_name} (${u.unit})` : `#${id}`;
  }

  trackByIndex(index: number): number {
    return index;
  }

  // ─── Image Modal Handlers ───
  openImageModal(): void {
    this.isImageModalOpen = true;
    this.imageUploadError = '';
    this.tempImageUrl = null;
    this.tempImageName = '';
  }

  closeImageModal(): void {
    if (!this.isImageUploading) {
      this.isImageModalOpen = false;
      this.dragOver = false;
      this.imageUploadError = '';
    }
  }

  openDeleteDialog(event: Event): void {
    event.stopPropagation(); // prevent image modal from opening
    this.isDeleteDialogOpen = true;
  }

  closeDeleteDialog(): void {
    this.isDeleteDialogOpen = false;
  }

  confirmDeleteImage(): void {
    if (this.product && this.product.document_url) {
      // Clear locally, relying on Save button to hit S3 DB wipe
      this.product.document_url = '';
      this.product.imageError = false; 
    }
    this.isDeleteDialogOpen = false;
  }

  confirmImageUpload(): void {
    if (this.product && this.tempImageUrl) {
      this.product.document_url = this.tempImageUrl;
      this.product.imageError = false;
      this.closeImageModal();
    }
  }

  async discardTempImage(): Promise<void> {
    if (this.tempImageUrl) {
      this.isImageUploading = true;
      try {
        await this.s3UploadService.deleteFileByUrl(this.tempImageUrl);
        this.uploadedUrlsDuringSession = this.uploadedUrlsDuringSession.filter(
          (url) => url !== this.tempImageUrl
        );
      } catch (err) {
        console.error('Failed to delete discarded image', err);
      } finally {
        this.tempImageUrl = null;
        this.tempImageName = '';
        this.isImageUploading = false;
      }
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFileSelected(files[0]);
    }
  }

  onFileSelected(event: any): void {
    const file: File = event.target.files[0];
    if (file) {
      this.handleFileSelected(file);
    }
    event.target.value = ''; // Reset input to allow submitting same file again if aborted
  }

  async handleFileSelected(file: File): Promise<void> {
    this.imageUploadError = '';
    
    if (!file.type.startsWith('image/')) {
      this.imageUploadError = 'Please upload a valid image file.';
      return;
    }

    if (!this.product) return;

    this.isImageUploading = true;

    try {
      // Upload using S3Service — wait for URL
      const publicUrl = await this.s3UploadService.uploadFile(
        file,
        this.product.productname
      );
      
      this.tempImageUrl = publicUrl;
      this.tempImageName = file.name;
      this.uploadedUrlsDuringSession.push(publicUrl);
    } catch (err: any) {
      this.imageUploadError = err.message || 'An error occurred during upload.';
    } finally {
      this.isImageUploading = false;
    }
  }
}
