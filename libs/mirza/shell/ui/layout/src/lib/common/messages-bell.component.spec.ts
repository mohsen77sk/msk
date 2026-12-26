import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { OwnerMessagesService } from '@msk/mirza/shell/core/notifications';
import { MessagesBellComponent } from './messages-bell.component';

describe('message bell', () => {
  it('links to the inbox and updates/hides its unread badge', () => {
    const unread = signal(0);
    TestBed.configureTestingModule({
      imports: [
        MessagesBellComponent,
        TranslocoTestingModule.forRoot({
          langs: { fa: { messages: { inbox: 'پیام‌ها' } } },
          translocoConfig: { availableLangs: ['fa'], defaultLang: 'fa' },
          preloadLangs: true,
        }),
      ],
      providers: [provideRouter([]), { provide: OwnerMessagesService, useValue: { unread } }],
    }).overrideComponent(MessagesBellComponent, { set: { providers: [] } });
    const fixture = TestBed.createComponent(MessagesBellComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/panel/messages');
    expect(fixture.nativeElement.querySelector('.mat-badge-hidden')).not.toBeNull();
    unread.set(3);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.mat-badge-hidden')).toBeNull();
    expect(fixture.nativeElement.querySelector('.mat-badge-content').textContent).toBe('3');
    unread.set(105);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.mat-badge-content').textContent).toBe('99+');
  });
});
