import { $, api } from '/js/util.js';

const form = $('#login-form');
const errorBox = $('#error');
const button = $('#submit');

$('#toggle-pw').addEventListener('click', (e) => {
  const pw = $('#password');
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  e.currentTarget.textContent = show ? 'Hide' : 'Show';
  e.currentTarget.setAttribute('aria-pressed', String(show));
  e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.hidden = true;
  const email = $('#email').value.trim();
  const password = $('#password').value;
  if (!email || !password) {
    errorBox.textContent = 'Enter your email and password.';
    errorBox.hidden = false;
    return;
  }
  button.disabled = true;
  button.textContent = 'Signing in…';
  try {
    await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    location.replace('/admin');
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.hidden = false;
    $('#password').value = '';
    $('#password').focus();
    button.disabled = false;
    button.textContent = 'Sign in';
  }
});
