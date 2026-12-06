
// =====================================
// ITSLONI LABS - SERVER PANEL DEMO
// =====================================

document.addEventListener('DOMContentLoaded', () => {

    let serverRunning = false;

    const statusText = document.getElementById('serverStatusText');
    const statusBox = document.getElementById('serverStatus');

    const output = document.getElementById('consoleOutput');
    const commandInput = document.getElementById('consoleCommand');
    const commandForm = document.getElementById('consoleForm');

    const startButton = document.getElementById('startServer');
    const stopButton = document.getElementById('stopServer');
    const restartButton = document.getElementById('restartServer');

    const year = document.getElementById('serverYear');

    if (year) {
        year.textContent = new Date().getFullYear();
    }

    // ÉCRIRE DANS LA CONSOLE

    function writeConsole(message, type = '') {
        const line = document.createElement('p');

        line.textContent = message;

        if (type) {
            line.className = type;
        }

        output.appendChild(line);
        output.scrollTop = output.scrollHeight;
    }

    // CHANGER LE STATUT

    function updateStatus(running) {
        serverRunning = running;

        statusText.textContent = running
            ? 'En ligne (simulation)'
            : 'Hors ligne (simulation)';

        statusBox.style.borderColor = running
            ? 'rgba(80, 220, 150, .3)'
            : 'rgba(255, 190, 70, .2)';

        statusBox.style.color = running
            ? '#69dca5'
            : '#ffc66b';

        const dot = statusBox.querySelector('.server-status-dot');

        if (dot) {
            dot.style.background = running ? '#45d991' : '#ffc66b';
            dot.style.boxShadow = running
                ? '0 0 9px #45d991'
                : '0 0 9px #ffc66b';
        }
    }

    // RESSOURCES FICTIVES

    function updateDemoResources() {
        document.getElementById('cpuValue').textContent = '24 %';
        document.getElementById('ramValue').textContent = '3,2 / 8 Go';
        document.getElementById('storageValue').textContent = '12 / 50 Go';
        document.getElementById('playersValue').textContent = '12 / 100';

        document.getElementById('cpuBar').style.width = '24%';
        document.getElementById('ramBar').style.width = '40%';
        document.getElementById('storageBar').style.width = '24%';
        document.getElementById('playersBar').style.width = '12%';
    }

    // DÉMARRER

    startButton.addEventListener('click', () => {
        if (serverRunning) {
            writeConsole('[INFO] Le serveur est déjà indiqué comme en ligne.', 'console-warning');
            return;
        }

        updateStatus(true);

        writeConsole('[DEMO] Simulation du démarrage du serveur...', 'console-warning');
        writeConsole('[DEMO] Le serveur est maintenant affiché comme en ligne.', 'console-success');
        updateDemoResources();
    });

    // ARRÊTER

    stopButton.addEventListener('click', () => {
        if (!serverRunning) {
            writeConsole('[INFO] Le serveur est déjà hors ligne.', 'console-warning');
            return;
        }

        updateStatus(false);

        writeConsole('[DEMO] Simulation de l’arrêt du serveur...', 'console-warning');
        writeConsole('[DEMO] Le serveur est maintenant affiché hors ligne.', 'console-success');
    });

    // REDÉMARRER

    restartButton.addEventListener('click', () => {
        writeConsole('[DEMO] Simulation du redémarrage...', 'console-warning');

        updateStatus(false);

        setTimeout(() => {
            updateStatus(true);
            updateDemoResources();

            writeConsole('[DEMO] Redémarrage simulé terminé.', 'console-success');
        }, 800);
    });

    // COMMANDES DE CONSOLE SIMULÉES

    commandForm.addEventListener('submit', event => {
        event.preventDefault();

        const command = commandInput.value.trim();

        if (!command) return;

        writeConsole('root@itsloni:~# ' + command);

        const parts = command.toLowerCase().split(/\s+/);
        const firstCommand = parts[0];

        if (firstCommand === 'help') {
            writeConsole('Commandes de démonstration disponibles :', 'console-system');
            writeConsole('help, list, tps, version, status', 'console-muted');
        }

        else if (firstCommand === 'list') {
            if (serverRunning) {
                writeConsole('There are 12 of a max of 100 players online.', 'console-success');
            } else {
                writeConsole('Le serveur est hors ligne.', 'console-warning');
            }
        }

        else if (firstCommand === 'tps') {
            writeConsole('TPS : 20.0 (valeur fictive)', 'console-success');
        }

        else if (firstCommand === 'version') {
            writeConsole('Paper Minecraft 1.21.x (information fictive)', 'console-system');
        }

        else if (firstCommand === 'status') {
            writeConsole(
                serverRunning ? 'Statut : EN LIGNE (simulation)' : 'Statut : HORS LIGNE (simulation)',
                serverRunning ? 'console-success' : 'console-warning'
            );
        }

        else {
            writeConsole('Commande non exécutée : console de démonstration uniquement.', 'console-warning');
        }

        commandInput.value = '';
    });

    // EFFACER LA CONSOLE

    document.getElementById('clearConsole').addEventListener('click', () => {
        output.replaceChildren();
        writeConsole('Console de démonstration effacée.', 'console-system');
    });

    // COPIER L'ADRESSE

    document.getElementById('copyAddress').addEventListener('click', async () => {
        const address = document.getElementById('serverAddress').textContent;
        const button = document.getElementById('copyAddress');

        try {
            await navigator.clipboard.writeText(address);
            button.textContent = 'Copié !';
        } catch {
            button.textContent = 'Copie impossible';
        }

        setTimeout(() => {
            button.textContent = 'Copier';
        }, 1800);
    });

    // NAVIGATION DANS LA FICHE

    document.querySelectorAll('.server-nav[href^="#"]').forEach(link => {
        link.addEventListener('click', () => {
            document.querySelectorAll('.server-nav').forEach(item => {
                item.classList.remove('active');
            });

            link.classList.add('active');
        });
    });

});
