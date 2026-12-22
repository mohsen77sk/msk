import { SubscriptionReportAccessService } from '../../common/subscription-report-access.service';
import { SubscriptionReportNoticeComponent } from '../../common/subscription-report-notice.component';
import { inject, Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'mz-layout-empty',
  templateUrl: './empty.component.html',
  encapsulation: ViewEncapsulation.None,
  imports: [SubscriptionReportNoticeComponent, RouterOutlet],
})
export class LayoutEmptyComponent {
  readonly reportAccess = inject(SubscriptionReportAccessService);
}
