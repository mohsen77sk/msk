import { AfterViewInit, Component, OnDestroy, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  FormRoot,
  FormField,
  form,
  required,
  FieldTree,
  pattern,
  validate,
  hidden,
  maxLength,
  disabled,
} from '@angular/forms/signals';
import { TranslocoDirective } from '@jsverse/transloco';
import { NgxTouchKeyboardModule } from 'ngx-touch-keyboard';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { AuthService, RegistrationRequest } from '@msk/mirza/shell/core/auth';
import { parseSubmissionError } from '@msk/shared/utils/error-handler';
import { MskAlertComponent, MskAlertType } from '@msk/shared/ui/alert';
import { MskSpinnerDirective } from '@msk/shared/directives/spinner';
import { MskFormFieldErrorDirective } from '@msk/shared/directives/form-field-error';
import { InstallButtonComponent } from '@msk/mirza/shell/ui/layout';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'mz-sign-up',
  templateUrl: './sign-up.component.html',
  encapsulation: ViewEncapsulation.None,
  imports: [
    InstallButtonComponent,
    FormRoot,
    FormField,
    RouterLink,
    TranslocoDirective,
    MatIconModule,
    MatInputModule,
    MatButtonModule,
    MatFormFieldModule,
    NgxTouchKeyboardModule,
    MskAlertComponent,
    MskSpinnerDirective,
    MskFormFieldErrorDirective,
  ],
})
export class SignUpComponent implements AfterViewInit, OnDestroy {
  private _router = inject(Router);
  private _authService = inject(AuthService);
  private _activatedRoute = inject(ActivatedRoute);

  private otpInterval: any;
  sendedOtp = signal(false);
  otpCountdown = signal(0);
  canResendOtp = computed(() => this.otpCountdown() === 0);
  alert = signal<{ type: MskAlertType; message: string } | null>(null);

  signUpForm = form(
    signal<RegistrationRequest>({
      firstName: '',
      lastName: '',
      phone: '',
      code: '',
      password: '',
      confirmPassword: '',
    }),
    (schemaPath) => {
      required(schemaPath.firstName);
      required(schemaPath.lastName);
      required(schemaPath.phone);
      maxLength(schemaPath.phone, 11);
      pattern(schemaPath.phone, /^09\d{9}$/);
      required(schemaPath.code);
      maxLength(schemaPath.code, 6);
      pattern(schemaPath.code, /^\d{6}$/);
      required(schemaPath.password);
      required(schemaPath.confirmPassword);
      validate(schemaPath.confirmPassword, ({ value, valueOf }) => {
        const password = valueOf(schemaPath.password);
        const confirmPassword = value();
        if (password !== confirmPassword) {
          return { kind: 'passwordMismatch' };
        }
        return null;
      });
      hidden(schemaPath.firstName, { when: () => this.sendedOtp() });
      hidden(schemaPath.lastName, { when: () => this.sendedOtp() });
      hidden(schemaPath.phone, { when: () => this.sendedOtp() });
      hidden(schemaPath.code, { when: () => !this.sendedOtp() });
      hidden(schemaPath.password, { when: () => !this.sendedOtp() });
      hidden(schemaPath.confirmPassword, { when: () => !this.sendedOtp() });
      disabled(schemaPath.firstName, { when: () => this.signUpForm().submitting() });
      disabled(schemaPath.lastName, { when: () => this.signUpForm().submitting() });
      disabled(schemaPath.phone, { when: () => this.signUpForm().submitting() });
      disabled(schemaPath.code, { when: () => this.signUpForm().submitting() });
      disabled(schemaPath.password, { when: () => this.signUpForm().submitting() });
      disabled(schemaPath.confirmPassword, { when: () => this.signUpForm().submitting() });
    },
    {
      submission: {
        action: (form) => this._handleSubmit(form),
      },
    },
  );

  // -----------------------------------------------------------------------------------------------------
  // @ Lifecycle hooks
  // -----------------------------------------------------------------------------------------------------

  /**
   * After view init
   */
  ngAfterViewInit(): void {
    this.signUpForm().focusBoundControl();
  }

  /**
   * On destroy
   */
  ngOnDestroy() {
    clearInterval(this.otpInterval);
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Public methods
  // -----------------------------------------------------------------------------------------------------
  /**
   * Resend otp
   */
  resendOtp() {
    this._registrationOtp();
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Private methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Handle submit api call
   * @param form
   */
  private async _handleSubmit(form: FieldTree<RegistrationRequest>) {
    // Hide the alert
    this.alert.set(null);

    try {
      if (!this.sendedOtp()) {
        await this._registrationOtp();
      } else {
        await this._registerVerify();
      }

      return;
    } catch (error) {
      // Pars errors
      const result = parseSubmissionError(error, form);

      // Show the alert
      this.alert.set({
        type: 'error',
        message: result.alertMessage,
      });

      // Set focus in first field
      form().focusBoundControl();

      // Return
      return result.validationErrors;
    }
  }

  /**
   * Send otp for registration
   */
  private async _registrationOtp() {
    await firstValueFrom(this._authService.registrationOtp(this.signUpForm().value().phone));

    // Set the sended otp
    this.sendedOtp.update(() => true);
    this._startOtpTimer();

    // Set focus in first field
    setTimeout(() => this.signUpForm().focusBoundControl(), 100);
  }

  /**
   * Registration
   */
  private async _registerVerify() {
    await firstValueFrom(this._authService.registrationVerify(this.signUpForm().value()));

    const redirectPath = this._activatedRoute.snapshot.queryParamMap.get('redirectURL');
    const redirectURL = redirectPath ? `/onboarding?redirectURL=${encodeURIComponent(redirectPath)}` : '/onboarding';

    // Navigate to onboarding (preserving original redirectURL as a query param when present)
    this._router.navigateByUrl(redirectURL);
  }

  /**
   * Start otp timer
   * @param seconds
   */
  private _startOtpTimer(seconds = 60) {
    this.otpCountdown.set(seconds);

    clearInterval(this.otpInterval);

    this.otpInterval = setInterval(() => {
      if (this.otpCountdown() <= 1) {
        clearInterval(this.otpInterval);
        this.otpCountdown.update(() => 0);
        return;
      }

      this.otpCountdown.update((val) => val - 1);
    }, 1000);
  }
}
