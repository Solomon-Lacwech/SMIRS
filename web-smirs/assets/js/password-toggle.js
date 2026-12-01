(() => {
    'use strict';

    document.addEventListener('click', event => {
        const button = event.target.closest('[data-password-toggle]');
        if (!button) return;

        const input = button.parentElement.querySelector('input[type="password"], input[type="text"]');
        if (!input) return;

        const showPassword = input.type === 'password';
        input.type = showPassword ? 'text' : 'password';
        button.textContent = showPassword ? 'Hide' : 'Show';
        button.setAttribute('aria-label', `${showPassword ? 'Hide' : 'Show'} password`);
        button.setAttribute('aria-pressed', String(showPassword));
    });
})();
