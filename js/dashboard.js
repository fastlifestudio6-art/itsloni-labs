
const API_URL = 'http://127.0.0.1:3000/api';

document.addEventListener('DOMContentLoaded', async () => {
    const $ = id => document.getElementById(id);

    function setText(id, value) {
        const element = $(id);
        if (element) element.textContent = value ?? '';
    }

    function showMessage(id, message, type = '') {
        const element = $(id);
        if (!element) return;
        element.textContent = message;
        element.dataset.type = type;
    }

    function initials(name) {
        return String(name || 'ItsLoni')
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part[0]?.toUpperCase() || '')
            .join('') || 'IL';
    }

    function formatPrice(value) {
        return new Intl.NumberFormat('fr-FR', {
            style: 'currency',
            currency: 'EUR'
        }).format(Number(value) || 0);
    }

    function formatDate(value) {
        if (!value) return 'Date inconnue';

        const raw = String(value);
        const date = new Date(
            raw.includes('T') || raw.endsWith('Z')
                ? raw
                : raw.replace(' ', 'T') + 'Z'
        );

        return Number.isNaN(date.getTime())
            ? raw
            : date.toLocaleDateString('fr-FR');
    }

    async function apiRequest(endpoint, options = {}) {
        const response = await fetch(`${API_URL}${endpoint}`, {
            credentials: 'include',
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {})
            }
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                result.message || `Erreur API (${response.status})`
            );
        }

        return result;
    }

    setText('dashboardYear', new Date().getFullYear());

    // =====================================
    // SESSION CLIENT
    // =====================================

    let user;

    try {
        const result = await apiRequest('/auth/me');
        user = result.user;

        if (!user) {
            window.location.replace('client.html');
            return;
        }

    } catch (error) {
        console.error('Session :', error);
        window.location.replace('client.html');
        return;
    }

    // =====================================
    // PROFIL CLIENT
    // =====================================

    function updateUserInterface(account) {
        const name = account.name || 'Client';
        const email = account.email || '';

        setText('userName', name);
        setText('userEmail', email);
        setText('welcomeName', name);

        setText('profileName', name);
        setText('profileEmail', email);

        setText('userAvatar', initials(name));
        setText('profileAvatar', initials(name));

        setText('profileId', account.id ?? user.id);

        if (account.createdAt) {
            setText('profileCreated', formatDate(account.createdAt));
        }

        if ($('editName')) {
            $('editName').value = name;
        }

        if ($('editEmail')) {
            $('editEmail').value = email;
        }
    }

    try {
        const result = await apiRequest('/account');
        updateUserInterface(result.account);

    } catch (error) {
        console.error('Chargement du compte :', error);
        alert('Impossible de charger les informations du compte.');
        return;
    }

    // =====================================
    // COMMANDES
    // =====================================

    let cachedOrders = [];

    async function fetchOrders() {
        const result = await apiRequest('/orders');
        cachedOrders = result.orders || [];
        return cachedOrders;
    }

    function renderOrder(order, compact = false) {
        const card = document.createElement('article');
        card.className = compact
            ? 'recent-order-item'
            : 'order-card';

        const info = document.createElement('div');
        info.className = compact
            ? 'recent-order-information'
            : 'order-card-main';

        const heading = document.createElement('strong');
        heading.textContent = `Commande #${order.id}`;

        const description = document.createElement('p');
        description.textContent =
            order.description ||
            `${order.game || 'Service'} ${order.plan || ''}`;

        const date = document.createElement('small');
        date.textContent = formatDate(order.createdAt);

        info.append(heading, description, date);

        const details = document.createElement('div');
        details.className = compact
            ? 'recent-order-details'
            : 'order-card-details';

        const price = document.createElement('strong');
        price.textContent = `${formatPrice(order.amount)} / mois`;

        const statusNames = {
            pending: 'En attente',
            paid: 'Payée',
            cancelled: 'Annulée',
            failed: 'Échouée',
            payment_failed: 'Paiement échoué',
            refunded: 'Remboursée'
        };

        const status = document.createElement('span');
        status.className = `order-status ${order.status || 'pending'}`;
        status.textContent =
            statusNames[order.status] || order.status || 'Inconnu';

        details.append(price, status);
        card.append(info, details);

        if (!compact) {
            const extra = document.createElement('div');
            extra.className = 'order-minecraft-details';

            [
                ['Jeu', order.game || 'Non renseigné'],
                ['Offre', order.plan || 'Non renseignée'],
                ['Nom du serveur', order.serverName || 'Non renseigné'],
                ['Version', order.version || 'Non renseignée'],
                ['Logiciel', order.software || 'Non renseigné']
            ].forEach(([label, value]) => {
                const line = document.createElement('div');
                line.className = 'order-detail-line';

                const left = document.createElement('span');
                left.textContent = label;

                const right = document.createElement('strong');
                right.textContent = value;

                line.append(left, right);
                extra.appendChild(line);
            });

            card.insertBefore(extra, details);
        }

        return card;
    }

    async function loadOrders() {
        const list = $('ordersList');
        if (!list) return;

        list.innerHTML =
            '<div class="panel-empty">Chargement des commandes...</div>';

        try {
            const orders = await fetchOrders();

            setText(
                'ordersCount',
                `${orders.length} commande${orders.length === 1 ? '' : 's'}`
            );

            list.replaceChildren();

            if (!orders.length) {
                list.innerHTML =
                    '<div class="panel-empty">Aucune commande enregistrée pour le moment.</div>';
                return;
            }

            orders.forEach(order => {
                list.appendChild(renderOrder(order));
            });

        } catch (error) {
            console.error('Commandes :', error);
            list.innerHTML =
                '<div class="panel-empty">Impossible de charger les commandes.</div>';
        }
    }

    async function loadRecentOrders() {
        const list = $('recentOrders');
        if (!list) return;

        try {
            const orders = await fetchOrders();

            setText('overviewOrders', orders.length);
            list.replaceChildren();

            if (!orders.length) {
                list.innerHTML =
                    '<div class="panel-empty">Aucune commande enregistrée.</div>';
                return;
            }

            orders.slice(0, 3).forEach(order => {
                list.appendChild(renderOrder(order, true));
            });

        } catch (error) {
            list.innerHTML =
                '<div class="panel-empty">Historique indisponible.</div>';
        }
    }

    // =====================================
    // MES SERVEURS
    // =====================================

    let cachedServers = [];

    function normalizeStatus(server) {
        const status = String(server.status || '').toLowerCase();

        return ['running', 'online', 'started'].includes(status)
            ? 'online'
            : 'offline';
    }

    function renderServer(server) {
        const card = document.createElement('article');
        card.className = 'server-resource-card client-server-card';
        card.dataset.game = String(server.game || '').toLowerCase();

        const top = document.createElement('div');
        top.className = 'client-server-top';

        const gameIcon = document.createElement('div');
        gameIcon.className = 'server-game-icon';

        gameIcon.textContent =
            String(server.game || '').toLowerCase().includes('minecraft')
                ? '⛏'
                : '▣';

        const titleWrap = document.createElement('div');

        const kicker = document.createElement('span');
        kicker.className = 'welcome-kicker';
        kicker.textContent = String(server.game || 'JEU').toUpperCase();

        const title = document.createElement('h3');
        title.textContent =
            server.name || server.server_name || 'Mon serveur';

        const subtitle = document.createElement('p');
        subtitle.textContent = server.software
            ? `${server.software}${server.version ? ` · ${server.version}` : ''}`
            : (server.plan || 'Hébergement de jeu');

        titleWrap.append(kicker, title, subtitle);

        const status = document.createElement('span');
        const online = normalizeStatus(server) === 'online';

        status.className =
            `server-state ${online ? 'is-online' : 'is-offline'}`;

        status.textContent = online
            ? '● En ligne'
            : '● Hors ligne';

        top.append(gameIcon, titleWrap, status);

        const details = document.createElement('div');
        details.className = 'client-server-details';

        [
            ['Mémoire RAM', `${Number(server.ram_gb ?? server.ram ?? 0)} Go`],
            ['Processeur', `${Number(server.cpu_cores ?? server.cpu ?? 0)} vCPU`],
            ['Stockage', `${Number(server.storage_gb ?? server.storage ?? 0)} Go`]
        ].forEach(([label, value]) => {
            const item = document.createElement('div');

            const span = document.createElement('span');
            span.textContent = label;

            const strong = document.createElement('strong');
            strong.textContent = value;

            item.append(span, strong);
            details.appendChild(item);
        });

        const actions = document.createElement('div');
        actions.className = 'server-management-actions';

        const start = document.createElement('button');
        start.type = 'button';
        start.className = 'dashboard-button';
        start.textContent = '▶ Démarrer';
        start.disabled = online;

        const stop = document.createElement('button');
        stop.type = 'button';
        stop.className = 'dashboard-button button-secondary';
        stop.textContent = '■ Arrêter';
        stop.disabled = !online;

        start.addEventListener('click', () => {
            controlServer(server.id, 'start', start, stop);
        });

        stop.addEventListener('click', () => {
            controlServer(server.id, 'stop', stop, start);
        });

        actions.append(start, stop);
        card.append(top, details, actions);

        return card;
    }

    async function loadServers() {
        const list = $('serversList');
        if (!list) return;

        list.innerHTML =
            '<div class="panel-empty">Chargement de vos serveurs...</div>';

        showMessage('serversMessage', '');

        try {
            const result = await apiRequest('/servers');
            cachedServers = result.servers || [];

            const total = cachedServers.length;

            const online = cachedServers.filter(server =>
                normalizeStatus(server) === 'online'
            ).length;

            const ram = cachedServers.reduce((sum, server) =>
                sum + Number(server.ram_gb ?? server.ram ?? 0), 0
            );

            const storage = cachedServers.reduce((sum, server) =>
                sum + Number(server.storage_gb ?? server.storage ?? 0), 0
            );

            setText('serversTotal', total);
            setText('serversOnline', online);
            setText('serversRam', `${ram} Go`);
            setText('serversStorage', `${storage} Go`);

            setText(
                'serversCount',
                `${total} serveur${total === 1 ? '' : 's'}`
            );

            setText('overviewServers', online);

            list.replaceChildren();

            if (!total) {
                list.innerHTML =
                    '<div class="panel-empty">Aucun serveur n’est encore associé à ton compte. Les serveurs apparaîtront ici après leur création depuis une commande éligible.</div>';
                return;
            }

            const filter = $('serverFilter')?.value || 'all';

            cachedServers.forEach(server => {
                const card = renderServer(server);

                const game = String(server.game || '')
                    .toLowerCase()
                    .replace(/\s+/g, '');

                card.hidden =
                    filter !== 'all' && !game.includes(filter);

                list.appendChild(card);
            });

        } catch (error) {
            console.error('Chargement serveurs :', error);

            list.innerHTML =
                '<div class="panel-empty">Impossible de charger tes serveurs. Vérifie que le backend et les routes /api/servers sont disponibles.</div>';

            showMessage('serversMessage', error.message, 'error');
            setText('serversCount', 'Indisponible');
        }
    }

    async function controlServer(id, action, clickedButton, otherButton) {
        if (!id) return;

        const oldText = clickedButton.textContent;

        clickedButton.disabled = true;
        clickedButton.textContent =
            action === 'start' ? 'Démarrage...' : 'Arrêt...';

        showMessage('serversMessage', '');

        try {
            await apiRequest(
                `/servers/${encodeURIComponent(id)}/${action}`,
                { method: 'POST' }
            );

            await loadServers();

            showMessage(
                'serversMessage',
                action === 'start'
                    ? 'Commande de démarrage envoyée.'
                    : 'Commande d’arrêt envoyée.',
                'success'
            );

        } catch (error) {
            console.error(`Serveur ${action} :`, error);

            showMessage('serversMessage', error.message, 'error');

            clickedButton.disabled = false;
            clickedButton.textContent = oldText;

            if (otherButton) {
                otherButton.disabled = false;
            }
        }
    }

    // =====================================
    // ABONNEMENTS STRIPE
    // =====================================

    async function loadSubscriptions() {
        const list = $('subscriptionsList');
        if (!list) return;

        list.innerHTML =
            '<div class="panel-empty">Chargement des données Stripe...</div>';

        showMessage('billingMessage', '');

        try {
            const result = await apiRequest('/billing/subscriptions');

            const subscriptions = result.subscriptions || [];
            const stats = result.statistics || {};

            setText('invoiceTotal', stats.invoiceTotal ?? 0);
            setText('unpaidCount', stats.unpaidCount ?? 0);

            setText(
                'unpaidAmount',
                `${formatPrice(stats.unpaidAmount || 0)} à régler`
            );

            setText(
                'subscriptionsCount',
                `${subscriptions.length} abonnement${subscriptions.length === 1 ? '' : 's'}`
            );

            setText('overviewSubscriptions', subscriptions.length);

            list.replaceChildren();

            if (!subscriptions.length) {
                list.innerHTML =
                    '<div class="panel-empty">Aucun abonnement Stripe trouvé. Vos prochains abonnements apparaîtront ici.</div>';
                return;
            }

            const labels = {
                active: 'Actif',
                trialing: 'Période d’essai',
                past_due: 'Paiement en retard',
                unpaid: 'Impayé',
                canceled: 'Résilié',
                incomplete: 'Paiement incomplet',
                incomplete_expired: 'Paiement expiré',
                paused: 'En pause'
            };

            subscriptions.forEach(subscription => {
                const card = document.createElement('article');
                card.className = 'subscription-card';

                const info = document.createElement('div');
                info.className = 'subscription-information';

                const title = document.createElement('h3');
                title.textContent =
                    subscription.plan ||
                    subscription.name ||
                    'Abonnement ItsLoni Labs';

                const description = document.createElement('p');
                description.textContent = subscription.serverName
                    ? `Serveur : ${subscription.serverName}`
                    : 'Service ItsLoni Labs';

                const price = document.createElement('strong');
                price.className = 'subscription-price';
                price.textContent =
                    `${formatPrice(subscription.amount)} / mois`;

                const status = document.createElement('span');
                status.className =
                    `subscription-status ${subscription.status || ''}`;

                status.textContent = subscription.cancelAtPeriodEnd
                    ? 'Résiliation programmée'
                    : (labels[subscription.status] || subscription.status || 'Inconnu');

                const renewal = document.createElement('small');

                renewal.textContent = subscription.currentPeriodEnd
                    ? `${subscription.cancelAtPeriodEnd ? 'Fin de l’abonnement' : 'Prochain renouvellement'} : ${formatDate(new Date(subscription.currentPeriodEnd * 1000).toISOString())}`
                    : `Commande du ${formatDate(subscription.createdAt)}`;

                info.append(title, description, price, status, renewal);

                const actions = document.createElement('div');
                actions.className = 'subscription-actions';

                const button = document.createElement('button');
                button.type = 'button';
                button.className =
                    'dashboard-button manage-subscription';

                button.textContent = 'Gérer mon abonnement →';

                button.addEventListener('click', async () => {
                    button.disabled = true;
                    button.textContent = 'Ouverture de Stripe...';

                    try {
                        const portal = await apiRequest('/billing/portal', {
                            method: 'POST',
                            body: JSON.stringify({
                                orderId: subscription.orderId
                            })
                        });

                        if (!portal.url) {
                            throw new Error(
                                'Lien du portail Stripe introuvable.'
                            );
                        }

                        window.location.href = portal.url;

                    } catch (error) {
                        showMessage(
                            'billingMessage',
                            error.message,
                            'error'
                        );

                        button.disabled = false;
                        button.textContent = 'Gérer mon abonnement →';
                    }
                });

                actions.appendChild(button);
                card.append(info, actions);
                list.appendChild(card);
            });

        } catch (error) {
            console.error('Facturation Stripe :', error);

            list.innerHTML =
                '<div class="panel-empty">Impossible de récupérer les informations Stripe. Vérifie que la route /api/billing/subscriptions existe dans le backend.</div>';

            showMessage('billingMessage', error.message, 'error');
        }
    }

    // =====================================
    // MENU MOBILE
    // =====================================

    const sidebar = $('sidebar');
    const toggle = $('sidebarToggle');

    if (toggle && sidebar) {
        toggle.addEventListener('click', () => {
            const open = sidebar.classList.toggle('open');

            toggle.textContent = open ? '✕' : '☰';
            toggle.setAttribute('aria-expanded', String(open));
        });
    }

    // =====================================
    // NAVIGATION
    // =====================================

    const links = document.querySelectorAll(
        '.dashboard-link[data-page]'
    );

    const views = document.querySelectorAll('.dashboard-view');
    const overviewSections = document.querySelectorAll('.overview-section');
    const pageTitle = document.querySelector('.dashboard-topbar h2');

    const titles = {
        overview: 'Tableau de bord',
        services: 'Mes services',
        orders: 'Mes commandes',
        billing: 'Facturation et abonnements',
        support: 'Support technique',
        profile: 'Mon profil'
    };

    function showPage(page) {
        views.forEach(view => {
            view.hidden = true;
        });

        overviewSections.forEach(section => {
            section.hidden = page !== 'overview';
        });

        if (page !== 'overview') {
            const selected = $(`page-${page}`);

            if (selected) {
                selected.hidden = false;
            }
        }

        if (pageTitle) {
            pageTitle.textContent =
                titles[page] || 'Tableau de bord';
        }

        links.forEach(link => {
            link.classList.toggle(
                'active',
                link.dataset.page === page
            );
        });

        if (page === 'services') loadServers();
        if (page === 'orders') loadOrders();
        if (page === 'billing') loadSubscriptions();

        if (sidebar) {
            sidebar.classList.remove('open');
        }

        if (toggle) {
            toggle.textContent = '☰';
            toggle.setAttribute('aria-expanded', 'false');
        }
    }

    links.forEach(link => {
        if (link.classList.contains('logout-link')) return;

        link.addEventListener('click', event => {
            event.preventDefault();
            showPage(link.dataset.page);
        });
    });

    document.querySelectorAll('[data-open-page]').forEach(button => {
        button.addEventListener('click', () => {
            showPage(button.dataset.openPage);
        });
    });

    // =====================================
    // MODIFICATION DU PROFIL
    // =====================================

    const profileForm = $('profileForm');

    if (profileForm) {
        profileForm.addEventListener('submit', async event => {
            event.preventDefault();

            const button = profileForm.querySelector(
                'button[type="submit"]'
            );

            if (button) button.disabled = true;

            showMessage('profileMessage', '');

            try {
                const result = await apiRequest('/account', {
                    method: 'PATCH',
                    body: JSON.stringify({
                        name: $('editName').value.trim(),
                        email: $('editEmail').value.trim(),
                        currentPassword: $('profileCurrentPassword').value
                    })
                });

                updateUserInterface(result.user);

                $('profileCurrentPassword').value = '';

                showMessage(
                    'profileMessage',
                    'Tes informations ont été mises à jour.',
                    'success'
                );

            } catch (error) {
                showMessage('profileMessage', error.message, 'error');

            } finally {
                if (button) button.disabled = false;
            }
        });
    }

    // =====================================
    // MODIFICATION DU MOT DE PASSE
    // =====================================

    const passwordForm = $('passwordForm');

    if (passwordForm) {
        passwordForm.addEventListener('submit', async event => {
            event.preventDefault();

            const currentPassword = $('currentPassword').value;
            const newPassword = $('newPassword').value;
            const confirmPassword = $('confirmNewPassword').value;

            if (newPassword.length < 10) {
                showMessage(
                    'passwordMessage',
                    'Le nouveau mot de passe doit contenir au moins 10 caractères.',
                    'error'
                );
                return;
            }

            if (newPassword !== confirmPassword) {
                showMessage(
                    'passwordMessage',
                    'Les deux nouveaux mots de passe ne correspondent pas.',
                    'error'
                );
                return;
            }

            const button = passwordForm.querySelector(
                'button[type="submit"]'
            );

            if (button) button.disabled = true;

            try {
                const result = await apiRequest('/account/password', {
                    method: 'POST',
                    body: JSON.stringify({
                        currentPassword,
                        newPassword
                    })
                });

                passwordForm.reset();

                showMessage(
                    'passwordMessage',
                    result.message || 'Mot de passe modifié avec succès.',
                    'success'
                );

            } catch (error) {
                showMessage('passwordMessage', error.message, 'error');

            } finally {
                if (button) button.disabled = false;
            }
        });
    }

    // =====================================
    // FILTRE DES SERVEURS
    // =====================================

    if ($('serverFilter')) {
        $('serverFilter').addEventListener('change', () => {
            const selected = $('serverFilter').value;

            document.querySelectorAll('.client-server-card').forEach(card => {
                card.hidden =
                    selected !== 'all' &&
                    !String(card.dataset.game || '').includes(selected);
            });
        });
    }

    // =====================================
    // DÉCONNEXION
    // =====================================

    const logout = document.querySelector('.logout-link');

    if (logout) {
        logout.addEventListener('click', async event => {
            event.preventDefault();

            try {
                await apiRequest('/auth/logout', {
                    method: 'POST'
                });

                window.location.replace('client.html');

            } catch (error) {
                alert(
                    error.message || 'Impossible de se déconnecter.'
                );
            }
        });
    }

    // =====================================
    // INITIALISATION
    // =====================================

    showPage('overview');
    await loadRecentOrders();

    console.log('ItsLoni Labs : espace client chargé.');
});
