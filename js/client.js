
const API_URL = 'http://127.0.0.1:3000/api';

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    const loginTab = document.getElementById('loginTab');
    const registerTab = document.getElementById('registerTab');

    const formTitle = document.getElementById('formTitle');
    const formDescription = document.getElementById('formDescription');
    const clientMessage = document.getElementById('clientMessage');

    const forgotPassword = document.querySelector('.forgot-password');
    const year = document.getElementById('clientYear');

    if (year) {
        year.textContent = new Date().getFullYear();
    }

    function showMessage(message, type = 'info') {
        if (!clientMessage) return;

        clientMessage.textContent = message;
        clientMessage.dataset.type = type;
        clientMessage.style.display = 'block';
    }

    function clearMessage() {
        if (!clientMessage) return;

        clientMessage.textContent = '';
        clientMessage.style.display = 'none';
    }

    function showLogin() {
        loginForm.hidden = false;
        registerForm.hidden = true;

        loginTab.classList.add('active');
        registerTab.classList.remove('active');

        formTitle.textContent = 'Content de vous revoir';
        formDescription.textContent = 'Connectez-vous à votre espace client.';

        clearMessage();
    }

    function showRegister() {
        loginForm.hidden = true;
        registerForm.hidden = false;

        loginTab.classList.remove('active');
        registerTab.classList.add('active');

        formTitle.textContent = 'Créer un compte';
        formDescription.textContent = 'Rejoignez ItsLoni Labs dès maintenant.';

        clearMessage();
    }

    loginTab.addEventListener('click', showLogin);
    registerTab.addEventListener('click', showRegister);

    async function apiRequest(endpoint, data = null, method = 'POST') {
        const options = {
            method,
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        if (data !== null) {
            options.body = JSON.stringify(data);
        }

        const response = await fetch(`${API_URL}${endpoint}`, options);

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error('Réponse invalide du serveur.');
        }

        if (!response.ok) {
            throw new Error(result.message || 'Une erreur est survenue.');
        }

        return result;
    }

    // INSCRIPTION
    registerForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearMessage();

        const name = document.getElementById('registerName').value.trim();
        const email = document.getElementById('registerEmail').value.trim();
        const password = document.getElementById('registerPassword').value;
        const confirmPassword = registerForm.querySelector('#confirmPassword').value;

        if (password.length < 10) {
            showMessage('Le mot de passe doit contenir au moins 10 caractères.', 'error');
            return;
        }

        if (password !== confirmPassword) {
            showMessage('Les deux mots de passe ne correspondent pas.', 'error');
            return;
        }

        const submitButton = registerForm.querySelector('button[type="submit"]');

        if (submitButton) submitButton.disabled = true;

        try {
            const result = await apiRequest('/auth/register', {
                name,
                email,
                password
            });

            showMessage('Compte créé avec succès ! Redirection...', 'success');

            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 1000);

        } catch (error) {
            showMessage(error.message, 'error');
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });

    // CONNEXION
    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearMessage();

        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        const remember = document.getElementById('rememberMe').checked;

        const submitButton = loginForm.querySelector('button[type="submit"]');

        if (submitButton) submitButton.disabled = true;

        try {
            await apiRequest('/auth/login', {
                email,
                password,
                remember
            });

            showMessage('Connexion réussie ! Redirection...', 'success');

            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 1000);

        } catch (error) {
            showMessage(error.message, 'error');
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });

    // MOT DE PASSE OUBLIÉ
    if (forgotPassword) {
        forgotPassword.addEventListener('click', (event) => {
            event.preventDefault();

            showMessage(
                'La récupération du mot de passe sera bientôt disponible.',
                'info'
            );
        });
    }

    // VÉRIFIER SI UN UTILISATEUR EST DÉJÀ CONNECTÉ
    apiRequest('/auth/me', null, 'GET')
        .then(() => {
            window.location.href = 'dashboard.html';
        })
        .catch(() => {
            // Aucun utilisateur connecté : on reste sur la page.
        });
});
