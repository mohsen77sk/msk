import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatMenuModule } from '@angular/material/menu';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { persianDigits } from './snappfood-format';
import { concatMap, finalize, from, map, Observable, toArray, take } from 'rxjs';
import { errorMessage } from './snappfood.errors';
import { SnappfoodLookupComponent } from './snappfood-lookup.component';
import { SnappfoodService } from './snappfood.service';
import { LookupItem, MappingItem, MappingUpdate } from './snappfood.types';

@Component({
  selector: 'mz-snappfood-mappings',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatMenuModule,
    SnappfoodLookupComponent,
  ],
  providers: [MskCurrencyPipe],
  templateUrl: './snappfood-mappings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SnappfoodMappingsComponent implements OnInit {
  readonly accountId = input.required<string>();
  readonly focusId = input('');
  readonly autoRefresh = input(false);
  readonly readOnly = input(false);
  readonly changed = output<void>();
  readonly dirtyChange = output<boolean>();
  readonly busyChange = output<boolean>();
  private readonly confirmation = inject(MskConfirmationService);
  private readonly currency = inject(MskCurrencyPipe);
  private readonly element = inject(ElementRef<HTMLElement>);
  readonly digits = persianDigits;
  readonly refreshing = signal(false);
  private retryRefresh = false;
  private readonly api = inject(SnappfoodService);
  private readonly destroyRef = inject(DestroyRef);
  readonly items = signal<MappingItem[]>([]);
  readonly edits = signal(new Map<string, MappingUpdate & { title: string | null }>());
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly search = signal('');
  readonly filter = signal('all');
  readonly page = signal(0);
  readonly picker = signal<string | null>(null);
  readonly filtered = computed(() =>
    this.items().filter(
      (item) =>
        (this.filter() === 'all' || this.status(item) === this.filter()) &&
        (!this.search() ||
          `${item.title} ${item.categoryTitle ?? ''} ${item.externalVariationId}`
            .toLocaleLowerCase()
            .includes(this.search().toLocaleLowerCase())),
    ),
  );
  // A bounded page avoids hundreds of controls/overlays while retaining all drafts.
  readonly visible = computed(() => this.filtered().slice(this.page() * 25, this.page() * 25 + 25));
  readonly remaining = computed(() => this.items().filter((item) => this.status(item) === 'unmapped'));
  readonly exact = computed(() => this.remaining().filter((item) => item.suggestion?.confidence === 'exact'));

  ngOnInit() {
    this.search.set(this.focusId());
    if (this.autoRefresh() && !this.readOnly()) this.refresh();
    else this.reload();
  }
  status(item: MappingItem) {
    return item.status === 'removed' ? 'removed' : this.productId(item) === null ? 'unmapped' : 'mapped';
  }
  productId(item: MappingItem) {
    return (
      this.edits().get(item.externalVariationId)?.mirzaProductId ??
      (this.edits().has(item.externalVariationId) ? null : item.mirzaProductId)
    );
  }
  title(item: MappingItem) {
    return this.edits().get(item.externalVariationId)?.title ?? (this.productId(item) ? item.mirzaProductTitle : null);
  }
  price(value: number | null) {
    return value === null ? 'قیمت نامشخص' : persianDigits(this.currency.transform(value));
  }
  setSearch(value: string) {
    this.search.set(value);
    this.page.set(0);
  }
  setFilter(value: string) {
    this.filter.set(value);
    this.page.set(0);
  }
  select(item: MappingItem, product: LookupItem | null) {
    if (this.readOnly() || this.loading() || item.status === 'removed') return;
    const edits = new Map(this.edits());
    if ((product?.id ?? null) === item.mirzaProductId) edits.delete(item.externalVariationId);
    else
      edits.set(item.externalVariationId, {
        externalVariationId: item.externalVariationId,
        mirzaProductId: product?.id ?? null,
        title: product?.name ?? null,
      });
    this.edits.set(edits);
    this.dirtyChange.emit(edits.size > 0);
    this.picker.set(null);
    this.page.set(0);
  }
  suggest(item: MappingItem) {
    if (item.suggestion) this.select(item, { id: item.suggestion.productId, name: item.suggestion.title });
  }
  acceptExact() {
    for (const item of this.exact()) this.suggest(item);
    this.resetTop();
  }
  private resetTop() {
    this.page.set(0);
    const content = this.element.nativeElement.closest('.content');
    if (content) content.scrollTop = 0;
  }
  retry() {
    if (this.retryRefresh) this.refresh();
    else this.reload();
  }
  private run<T>(request: Observable<T>, next: (value: T) => void) {
    if (this.loading()) return;
    this.loading.set(true);
    this.busyChange.emit(true);
    this.error.set('');
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loading.set(false);
          this.refreshing.set(false);
          this.busyChange.emit(false);
        }),
      )
      .subscribe({
        next,
        error: (error) => this.error.set(errorMessage(error.code)),
      });
  }
  reload() {
    this.retryRefresh = false;
    this.run(this.api.mappings(this.accountId()), ({ items }) => {
      this.items.set(items);
      this.loaded.set(true);
      this.page.set(0);
    });
  }
  save() {
    if (this.readOnly() || !this.edits().size) return;
    const batches: MappingUpdate[][] = [];
    const edits = [...this.edits().values()].map(({ externalVariationId, mirzaProductId }) => ({
      externalVariationId,
      mirzaProductId,
    }));
    for (let i = 0; i < edits.length; i += 500) batches.push(edits.slice(i, i + 500));
    this.run(
      from(batches).pipe(
        concatMap((batch) =>
          this.api.saveMappings(this.accountId(), batch).pipe(
            // Commit each successful atomic batch; keep only failed/unsent drafts for retry.
            concatMap(() => {
              this.items.update((items) =>
                items.map((item) => {
                  const edit = batch.find((value) => value.externalVariationId === item.externalVariationId);
                  return edit
                    ? {
                        ...item,
                        mirzaProductId: edit.mirzaProductId,
                        mirzaProductTitle: this.edits().get(item.externalVariationId)?.title ?? null,
                        status: edit.mirzaProductId === null ? ('unmapped' as const) : ('mapped' as const),
                        suggestion: null,
                      }
                    : item;
                }),
              );
              const remaining = new Map(this.edits());
              batch.forEach((item) => remaining.delete(item.externalVariationId));
              this.edits.set(remaining);
              this.dirtyChange.emit(remaining.size > 0);
              this.changed.emit();
              return from([true]);
            }),
          ),
        ),
        toArray(),
      ),
      () => {
        this.notice.set('اتصال محصولات ذخیره شد.');
        this.resetTop();
      },
    );
  }
  refresh() {
    if (this.readOnly() || this.loading() || this.edits().size) return;
    this.retryRefresh = true;
    this.refreshing.set(true);
    this.run(
      this.api.refresh(this.accountId()).pipe(concatMap(() => this.api.mappings(this.accountId()))),
      ({ items }) => {
        this.items.set(items);
        this.loaded.set(true);
        this.page.set(0);
        this.changed.emit();
        this.notice.set('منو تازه شد.');
        this.resetTop();
      },
    );
  }
  create(items = this.remaining()) {
    if (this.readOnly() || this.loading() || this.edits().size || !items.length) return;
    this.confirmation
      .open({
        title: 'ساخت محصولات میرزا',
        message: `${items.length.toLocaleString('fa-IR')} محصول جدید در میرزا ساخته و متصل شود؟`,
        actions: { confirm: { label: 'ساخت و اتصال' }, cancel: { label: 'انصراف' } },
      })
      .afterClosed()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result === 'confirmed') this.createConfirmed(items);
      });
  }
  private createConfirmed(items: MappingItem[]) {
    if (this.readOnly() || this.loading() || this.edits().size) return;
    const batches: string[][] = [];
    for (let i = 0; i < items.length; i += 200)
      batches.push(items.slice(i, i + 200).map((item) => item.externalVariationId));
    this.run(
      from(batches).pipe(
        concatMap((batch) =>
          this.api.createProducts(this.accountId(), batch).pipe(
            concatMap((result) => {
              this.items.update((rows) =>
                rows.map((item) => {
                  const created = result.created.find(
                    (value) => value.externalVariationId === item.externalVariationId,
                  );
                  return created
                    ? {
                        ...item,
                        mirzaProductId: created.productId,
                        mirzaProductTitle: item.title,
                        status: 'mapped' as const,
                        suggestion: null,
                      }
                    : item;
                }),
              );
              this.changed.emit();
              // Safe repeats skip products that another request already mapped.
              // Read those mappings back instead of leaving stale unmapped rows.
              if (result.created.length + result.failed.length < batch.length) {
                return this.api.mappings(this.accountId()).pipe(
                  map(({ items }) => {
                    this.items.set(items);
                    return result;
                  }),
                );
              }
              return from([result]);
            }),
          ),
        ),
        toArray(),
      ),
      (results) => {
        const failed = results.reduce((sum, result) => sum + result.failed.length, 0);
        this.notice.set(
          failed
            ? `ساخت ${failed.toLocaleString('fa-IR')} محصول ناموفق بود. دوباره تلاش کنید.`
            : 'محصولات ساخته و متصل شدند.',
        );
        this.resetTop();
      },
    );
  }
}
