import { MessagesBellComponent } from '../../common/messages-bell.component';
import { SubscriptionReportAccessService } from '../../common/subscription-report-access.service';
import { SubscriptionReportNoticeComponent } from '../../common/subscription-report-notice.component';
import { Component, DestroyRef, OnInit, ViewEncapsulation, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MskFullscreenComponent } from '@msk/shared/ui/fullscreen';
import { MskNavigationService, MskVerticalNavigationComponent } from '@msk/shared/ui/navigation';
import { MskMediaWatcherService } from '@msk/shared/services/media-watcher';
import { NavigationService, Navigation } from '@msk/mirza/shell/core/navigation';
import { cloneDeep } from 'lodash-es';
import { UserComponent } from '../../common/user/user.component';

@Component({
  selector: 'mz-layout-material',
  templateUrl: './material.component.html',
  encapsulation: ViewEncapsulation.None,
  imports: [
    SubscriptionReportNoticeComponent,
    RouterOutlet,
    MatIconModule,
    MatButtonModule,
    MskFullscreenComponent,
    MskVerticalNavigationComponent,
    UserComponent,
    MessagesBellComponent,
    TranslocoDirective,
  ],
})
export class LayoutMaterialComponent implements OnInit {
  readonly reportAccess = inject(SubscriptionReportAccessService);

  private _destroyRef = inject(DestroyRef);
  private _navigationService = inject(NavigationService);
  private _mskNavigationService = inject(MskNavigationService);
  private _mskMediaWatcherService = inject(MskMediaWatcherService);

  navigation = signal<Navigation>([]);
  isScreenSmall = signal(false);

  // -----------------------------------------------------------------------------------------------------
  // @ Lifecycle hooks
  // -----------------------------------------------------------------------------------------------------

  /**
   * On init
   */
  ngOnInit(): void {
    // Subscribe to navigation data
    this._navigationService.navigation$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((navigation: Navigation) => {
        this.navigation.set(cloneDeep(navigation));
      });

    // Subscribe to media changes
    this._mskMediaWatcherService.onMediaChange$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(({ matchingAliases }) => {
        // Check if the screen is small
        this.isScreenSmall.set(!matchingAliases.includes('md'));
      });
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Public methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Toggle navigation
   */
  toggleMainNavigation(): void {
    // Get the navigation
    const navigation = this._mskNavigationService.getComponent<MskVerticalNavigationComponent>('mainNavigation');

    if (navigation) {
      // Toggle the opened status
      navigation.toggle();
    }
  }
}
