import { MskTranslocoTestingModule } from '@msk/shared/utils/transloco';
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { RouterModule } from '@angular/router';

describe('AppComponent', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(async () => {
    window.matchMedia = jest.fn().mockImplementation((media: string) => ({
      media,
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
    }));
    await TestBed.configureTestingModule({
      imports: [AppComponent, RouterModule.forRoot([]), MskTranslocoTestingModule()],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    window.matchMedia = originalMatchMedia;
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });
});
