import { Component, ViewEncapsulation } from '@angular/core';
import { RouterModule } from '@angular/router';
import { InstallInvitationComponent } from '@msk/mirza/shell/ui/layout';

@Component({
  imports: [RouterModule, InstallInvitationComponent],
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class AppComponent {}
