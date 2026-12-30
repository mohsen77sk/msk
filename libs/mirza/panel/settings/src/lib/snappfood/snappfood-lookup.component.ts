import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { BehaviorSubject, catchError, of, switchMap, timer } from 'rxjs';
import { SnappfoodService } from './snappfood.service';
import { LookupItem } from './snappfood.types';

@Component({
  selector: 'mz-snappfood-lookup',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-picker">
      <mat-form-field appearance="outline"
        ><mat-label>{{ kind() === 'product' ? 'جستجوی محصول میرزا' : 'جستجوی نوع پرداخت' }} </mat-label
        ><input matInput type="search" [ngModel]="search" (ngModelChange)="query($event)" />
      </mat-form-field>
      @if (loading()) {
        <p role="status">در حال جستجو…</p>
      }
      @if (failed()) {
        <p role="alert">جستجو ناموفق بود.</p>
        <button type="button" matButton (click)="query(search)">تلاش دوباره</button>
      }
      @for (item of items(); track item.id) {
        <button type="button" matButton class="sf-choice" (click)="selected.emit(item)">{{ item.name }}</button>
      } @empty {
        @if (!loading() && !failed()) {
          <p>موردی پیدا نشد.</p>
        }
      }
      <div class="sf-actions">
        <button type="button" matButton [disabled]="page === 1 || loading()" (click)="move(-1)">قبلی</button>
        <button type="button" matButton [disabled]="page * 30 >= total() || loading()" (click)="move(1)">بعدی</button>
        <button type="button" matButton (click)="closed.emit()">بستن</button>
      </div>
    </div>
  `,
})
export class SnappfoodLookupComponent implements OnInit {
  readonly kind = input<'product' | 'payment-types'>('product');
  readonly selected = output<LookupItem>();
  readonly closed = output<void>();
  readonly items = signal<LookupItem[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly failed = signal(false);
  private readonly api = inject(SnappfoodService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queries = new BehaviorSubject({ search: '', page: 1 });
  search = '';
  page = 1;

  ngOnInit() {
    this.queries
      .pipe(
        switchMap(({ search, page }) => {
          this.loading.set(true);
          this.failed.set(false);
          this.items.set([]);
          return timer(250).pipe(
            switchMap(() => this.api.lookup(this.kind(), search, page)),
            catchError(() => {
              this.failed.set(true);
              return of({ items: [], total: 0 });
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.loading.set(false);
        this.items.set(result.items);
        this.total.set(result.total);
      });
  }
  query(search: string) {
    this.search = search;
    this.page = 1;
    this.queries.next({ search, page: 1 });
  }
  move(delta: number) {
    this.page += delta;
    this.queries.next({ search: this.search, page: this.page });
  }
}
