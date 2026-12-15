import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatRadioModule } from '@angular/material/radio';
import { finalize } from 'rxjs';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { MskSnackbarService } from '@msk/shared/services/snack-bar';
import { ProductsService } from '../products.service';
import { ProductImportDuplicate, ProductImportResult } from '../product-import.types';

@Component({
  selector: 'mz-product-import-dialog',
  imports: [MatDialogModule, MatButtonModule, MatChipsModule, MatRadioModule, MskCurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-import-dialog.component.html',
  styles: [`table { width: 100%; border-collapse: collapse; } th, td { padding: 8px; text-align: right; border-bottom: 1px solid #ddd; } .import-errors { color: #b91c1c; }`],
})
export class ProductImportDialogComponent {
  private readonly products = inject(ProductsService);
  private readonly dialog = inject(MatDialogRef<ProductImportDialogComponent>);
  private readonly snackbar = inject(MskSnackbarService);
  readonly busy = signal(false);
  readonly result = signal<ProductImportResult | null>(null);
  readonly error = signal('');
  readonly duplicate = signal<ProductImportDuplicate>('skip');
  readonly file = signal<File | null>(null);
  readonly actions = { create: 'ایجاد', updatePrice: 'به‌روزرسانی قیمت', skip: 'رد', error: 'خطا' };

  selectFile(event: Event): void {
    this.result.set(null);
    this.error.set('');
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (file && (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024)) {
      this.error.set('فایل xlsx با حجم حداکثر ۲ مگابایت انتخاب کنید.');
      this.file.set(null);
      return;
    }
    this.file.set(file);
  }

  setDuplicate(value: ProductImportDuplicate): void {
    this.duplicate.set(value);
    this.result.set(null);
  }

  download(): void {
    this.products.downloadImportTemplate().subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'products-template.xlsx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.error.set('دریافت الگو ناموفق بود.'),
    });
  }

  run(dryRun: boolean): void {
    const file = this.file();
    if (!file || this.busy() || (!dryRun && !this.result())) return;
    this.busy.set(true);
    this.dialog.disableClose = true;
    this.error.set('');
    this.products.importProducts(file, dryRun, this.duplicate()).pipe(finalize(() => {
      this.busy.set(false);
      this.dialog.disableClose = false;
    })).subscribe({
      next: (result) => {
        this.result.set(result);
        if (!dryRun) {
          this.snackbar.success(`${result.summary.create} محصول ایجاد و ${result.summary.updatePrice} قیمت به‌روز شد؛ ${result.summary.error} ردیف خطادار ثبت نشد.`);
          this.dialog.close(true);
        }
      },
      error: (response) => this.error.set(typeof response.error?.message === 'string' ? response.error.message : 'پردازش فایل ناموفق بود. دوباره تلاش کنید.'),
    });
  }
}
