
const MODE = process.env.SERVER_PROVIDER_MODE || "mock";

/**
 * Gestionnaire central des serveurs ItsLoni Labs.
 * Pour le moment : simulation locale.
 * Plus tard : connexion à l'API Pterodactyl.
 */

const servers = new Map();

async function createServer(options) {
    if (MODE === "mock") {
        const id = `itsloni-${Date.now()}`;

        const server = {
            id,
            name: options.name,
            game: options.game || "minecraft",
            status: "offline",
            ram: options.ram || 4,
            cpu: options.cpu || 2,
            storage: options.storage || 20,
            createdAt: new Date().toISOString()
        };

        servers.set(id, server);
        return server;
    }

    throw new Error("Le fournisseur Pterodactyl n'est pas encore configuré.");
}

async function getServers() {
    return Array.from(servers.values());
}

async function getServer(id) {
    return servers.get(id) || null;
}

async function startServer(id) {
    const server = servers.get(id);
    if (!server) throw new Error("Serveur introuvable.");

    server.status = "running";
    return server;
}

async function stopServer(id) {
    const server = servers.get(id);
    if (!server) throw new Error("Serveur introuvable.");

    server.status = "offline";
    return server;
}

async function restartServer(id) {
    const server = servers.get(id);
    if (!server) throw new Error("Serveur introuvable.");

    server.status = "running";
    return server;
}

module.exports = {
    createServer,
    getServers,
    getServer,
    startServer,
    stopServer,
    restartServer
};
