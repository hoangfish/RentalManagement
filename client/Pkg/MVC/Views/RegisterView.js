import { BaseView } from './BaseView.js';
import { ROUTES, ROLES, APP_NAME } from '../../Common/constant.js';
import { PASSWORD_MIN_LENGTH } from '../../Common/validators.js';
import { roleSelector, socialButtons, authFooter, field, bindGoogleButton } from './components/authParts.js';
import { icons } from './components/icons.js';
import { toast } from './components/toast.js';

export class RegisterView extends BaseView {
  title = `Register – ${APP_NAME}`;

  render() {
    const role = this.params.role === ROLES.LANDLORD ? ROLES.LANDLORD : ROLES.TENANT;
    return `
      <main class="auth-page">
        <section class="auth-card wide" aria-labelledby="register-title">
          <div class="auth-head">
            <h2 id="register-title" class="auth-title">Register</h2>
    
    const form = this.$('#register-form');
    const submit = this.$('button[type="submit"]');

    this.$('#close-btn').addEventListener('click', () => router.back());
    this.bindSocialButtons(toast, 'Registering');
    bindGoogleButton(this, toast);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.clearFormErrors();
      this.setBusy(submit, true, 'Register', 'Creating account…');
      const f = form.elements;
      userController.registerUser({
        firstName: f.firstName.value,
        lastName: f.lastName.value,
        phone: f.phone.value,
        email: f.email.value,
        password: f.password.value,
        role: this.selectedRole(),
      });
    });

    this.listen(userController, 'registerSuccess', () => {
      toast('Account created. Welcome!');
      router.navigate(ROUTES.HOME);
    });
    this.listen(userController, 'registerFailed', (message, errors) => {
      this.setBusy(submit, false, 'Register', 'Creating account…');
      this.showFormErrors(message, errors);
    });
  }
}
