(() => {
    'use strict';

    const form = document.querySelector('#registration-form');
    const submit = document.querySelector('#register-submit');
    const message = document.querySelector('#registration-message');
    const signInLink = document.querySelector('#registration-signin');
    let csrfToken = '';
    let approvalPollTimer = null;
    let approvalPollErrorShown = false;

    async function readError(response) {
        try {
            const result = await response.json();
            return result.error || 'Registration could not be completed.';
        } catch {
            return 'The server returned an invalid response. Please try again later.';
        }
    }

    async function initialize() {
        const response = await fetch('api.php?action=session', {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' }
        });
        if (!response.ok) {
            throw new Error(await readError(response));
        }
        const session = await response.json();
        csrfToken = session.csrf;
        if (session.registration_pending) {
            submit.disabled = true;
            message.classList.remove('flash-error');
            message.classList.add('flash-info');
            message.textContent = 'Your registration is pending administrator approval. This page will update when your account is approved.';
            message.hidden = false;
            startApprovalPolling();
        }
    }

    async function checkRegistrationApproval() {
        const response = await fetch('api.php?action=registration_status', {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' }
        });
        if (!response.ok) {
            throw new Error(await readError(response));
        }
        const result = await response.json();
        approvalPollErrorShown = false;
        if (result.approved) {
            window.clearInterval(approvalPollTimer);
            approvalPollTimer = null;
            message.classList.remove('flash-error', 'flash-info');
            message.classList.add('flash-success');
            message.textContent = 'Your account has been approved. You can now sign in using the username and password you registered with.';
            signInLink.hidden = false;
        } else {
            message.classList.remove('flash-error');
            message.classList.add('flash-info');
            message.textContent = 'Your registration is pending administrator approval. This page will update when your account is approved.';
        }
    }

    function startApprovalPolling() {
        if (approvalPollTimer !== null) {
            window.clearInterval(approvalPollTimer);
        }
        const poll = () => {
            checkRegistrationApproval().catch(error => {
                if (!approvalPollErrorShown) {
                    message.textContent = `${error.message} We will keep checking.`;
                    message.classList.add('flash-error');
                    message.hidden = false;
                    approvalPollErrorShown = true;
                }
            });
        };
        poll();
        approvalPollTimer = window.setInterval(poll, 10000);
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        message.hidden = true;
        const data = Object.fromEntries(new FormData(form).entries());
        if (data.password !== data.confirm_password) {
            message.textContent = 'The passwords do not match.';
            message.hidden = false;
            message.classList.add('flash-error');
            return;
        }

        submit.disabled = true;
        let registrationSubmitted = false;
        try {
            const response = await fetch('api.php?action=register', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken
                },
                body: JSON.stringify(data)
            });
            if (!response.ok) {
                throw new Error(await readError(response));
            }
            const result = await response.json();
            message.classList.remove('flash-error', 'flash-success');
            message.classList.add('flash-info');
            message.textContent = result.message;
            message.setAttribute('role', 'status');
            message.hidden = false;
            form.reset();
            registrationSubmitted = true;
            startApprovalPolling();
        } catch (error) {
            message.textContent = error.message;
            message.classList.add('flash-error');
            message.hidden = false;
        } finally {
            submit.disabled = registrationSubmitted;
        }
    });

    initialize().catch(error => {
        message.textContent = error.message;
        message.classList.add('flash-error');
        message.hidden = false;
        submit.disabled = true;
    });
})();
