
document.addEventListener('DOMContentLoaded', () => {

    const API_URL = 'http://127.0.0.1:3000/api';

    // =====================================
    // FORFAITS FIXES
    // =====================================

    const plans = {
        starter: {
            name: 'Minecraft Starter',
            price: 4.99,
            ram: '4 Go',
            cpu: '2 vCPU',
            storage: '15 Go NVMe'
        },
        advanced: {
            name: 'Minecraft Advanced',
            price: 8.99,
            ram: '8 Go',
            cpu: '3 vCPU',
            storage: '30 Go NVMe'
        },
        ultimate: {
            name: 'Minecraft Ultimate',
            price: 14.99,
            ram: '12 Go',
            cpu: '4 vCPU',
            storage: '50 Go NVMe'
        }
    };

    let selectedPlan = null;
    let selectedPlanId = null;
    let customConfiguration = null;

    const summary = document.getElementById('orderSummary');
    const selectedPlanText = document.getElementById('selectedPlan');
    const selectedPrice = document.getElementById('selectedPrice');
    const orderMessage = document.getElementById('orderMessage');
    const continueButton = document.getElementById('continueOrder');
    const plansContainer = document.querySelector('.minecraft-plans');

    const formatPrice = price => {
        return Number(price).toLocaleString('fr-FR', {
            style: 'currency',
            currency: 'EUR'
        });
    };

    // =====================================
    // CONFIGURATION PERSONNALISÉE
    // =====================================

    const savedConfig = sessionStorage.getItem(
        'itsloni_minecraft_config'
    );

    if (savedConfig) {
        try {
            const config = JSON.parse(savedConfig);

            const ram = Number(config.ram);
            const cpu = Number(config.cpu);
            const storage = Number(config.storage);

            if (
                !Number.isInteger(ram) ||
                !Number.isInteger(cpu) ||
                !Number.isInteger(storage) ||
                ram < 2 || ram > 64 ||
                cpu < 1 || cpu > 16 ||
                storage < 10 || storage > 1000
            ) {
                throw new Error('Configuration Minecraft invalide.');
            }

            customConfiguration = {
                ram,
                cpu,
                storage,
                software: String(config.software),
                version: String(config.version)
            };

            // Affichage de la configuration
            document.getElementById('configRam').textContent =
                `${ram} Go`;

            document.getElementById('configCpu').textContent =
                `${cpu} vCPU`;

            document.getElementById('configStorage').textContent =
                `${storage} Go`;

            document.getElementById('configSoftware').textContent =
                config.software;

            document.getElementById('configVersion').textContent =
                config.version;

            // Calcul indicatif identique au backend
            const customPrice = (
                2.99 +
                ram * 0.875 +
                cpu * 0.75 +
                storage * 0.05
            );

            document.getElementById('configPrice').textContent =
                `${formatPrice(customPrice)} / mois`;

            document.getElementById('customConfigSummary').hidden = false;

            // Préremplissage
            document.getElementById('minecraftVersion').value =
                config.version;

            document.getElementById('serverSoftware').value =
                config.software;

            // Masquer les forfaits fixes
            if (plansContainer) {
                plansContainer.hidden = true;
            }

            // Sélection automatique de la configuration personnalisée
            selectedPlanText.textContent = 'Minecraft Personnalisé';

            selectedPrice.textContent =
                `${formatPrice(customPrice)} / mois`;

            summary.hidden = false;

            orderMessage.textContent =
                'Votre configuration personnalisée est prête.';

        } catch (error) {
            console.error('Erreur configuration Minecraft :', error);

            sessionStorage.removeItem('itsloni_minecraft_config');

            customConfiguration = null;

            if (plansContainer) {
                plansContainer.hidden = false;
            }
        }
    }

    // =====================================
    // SÉLECTION DES FORFAITS FIXES
    // =====================================

    document.querySelectorAll('.plan-button').forEach(button => {

        button.addEventListener('click', () => {

            const planId = button.dataset.plan;
            const plan = plans[planId];

            if (!plan) return;

            selectedPlan = plan;
            selectedPlanId = planId;
            customConfiguration = null;

            // Retirer une ancienne configuration personnalisée
            sessionStorage.removeItem('itsloni_minecraft_config');

            document.getElementById('customConfigSummary').hidden = true;

            selectedPlanText.textContent = plan.name;
            selectedPrice.textContent =
                `${formatPrice(plan.price)} / mois`;

            summary.hidden = false;
            orderMessage.textContent = '';

            document.querySelectorAll('.plan-button').forEach(btn => {
                btn.textContent = 'Choisir cette offre';
                btn.classList.remove('selected');
            });

            button.textContent = 'Offre sélectionnée ✓';
            button.classList.add('selected');

            summary.scrollIntoView({
                behavior: 'smooth',
                block: 'center'
            });
        });

    });

    // =====================================
    // CRÉATION DE LA COMMANDE
    // =====================================

    continueButton.addEventListener('click', async () => {

        if (!customConfiguration && !selectedPlan) {
            orderMessage.textContent =
                'Veuillez sélectionner une configuration ou une offre.';

            return;
        }

        const serverName =
            document.getElementById('serverName').value.trim();

        const version =
            document.getElementById('minecraftVersion').value;

        const software =
            document.getElementById('serverSoftware').value;

        if (serverName.length < 3 || serverName.length > 40) {
            orderMessage.textContent =
                'Le nom du serveur doit contenir entre 3 et 40 caractères.';

            return;
        }

        continueButton.disabled = true;
        continueButton.textContent = 'Préparation de votre commande...';

        orderMessage.textContent = '';

        // Données envoyées au backend
        const orderData = {
            serverName,
            version,
            software
        };

        if (customConfiguration) {

            orderData.customConfig = true;
            orderData.ram = customConfiguration.ram;
            orderData.cpu = customConfiguration.cpu;
            orderData.storage = customConfiguration.storage;

        } else {

            orderData.planId = selectedPlanId;

        }

        try {

            const response = await fetch(`${API_URL}/orders`, {
                method: 'POST',

                credentials: 'include',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify(orderData)
            });

            const result = await response.json();

            // CLIENT NON CONNECTÉ
            if (response.status === 401) {

                orderMessage.textContent =
                    'Vous devez être connecté pour commander.';

                sessionStorage.setItem(
                    'itsloni_pending_order',
                    JSON.stringify(orderData)
                );

                window.location.href = 'client.html';

                return;
            }

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message ||
                    'Impossible de créer votre commande.'
                );
            }

            if (!result.url) {
                throw new Error(
                    'Impossible de récupérer le lien de paiement Stripe.'
                );
            }

            // VÉRIFICATION VISUELLE DU MONTANT RETOURNÉ
            orderMessage.textContent =
                `Commande n°${result.orderId} créée pour ${formatPrice(result.amount)} / mois.`;

            continueButton.textContent =
                'Redirection vers Stripe...';

            // REDIRECTION STRIPE
            window.location.href = result.url;

        } catch (error) {

            console.error('Erreur commande :', error);

            orderMessage.textContent = error.message;

            continueButton.disabled = false;

            continueButton.textContent =
                'Continuer vers le paiement →';

        }

    });

    console.log(
        'ItsLoni Labs : système de commande personnalisé chargé !'
    );

});
