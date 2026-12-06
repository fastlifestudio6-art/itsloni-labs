
// =====================================
// ITSLONI LABS - CONFIGURATEUR MINECRAFT
// =====================================

const ramInput = document.getElementById("mc-ram");
const cpuInput = document.getElementById("mc-cpu");
const storageInput = document.getElementById("mc-storage");
const softwareInput = document.getElementById("mc-software");
const versionInput = document.getElementById("mc-version");

const summaryRam = document.getElementById("summary-ram");
const summaryCpu = document.getElementById("summary-cpu");
const summaryStorage = document.getElementById("summary-storage");
const summarySoftware = document.getElementById("summary-software");
const priceDisplay = document.getElementById("mc-price");

function calculateMinecraftPrice() {
    const ram = Number(ramInput.value);
    const cpu = Number(cpuInput.value);
    const storage = Number(storageInput.value);

    return 2.99 + ram * 0.875 + cpu * 0.75 + storage * 0.05;
}

function updateMinecraftConfigurator() {
    if (!ramInput || !cpuInput || !storageInput ||
        !softwareInput || !versionInput || !priceDisplay) return;

    const ram = ramInput.value;
    const cpu = cpuInput.value;
    const storage = storageInput.value;
    const software = softwareInput.value;

    summaryRam.textContent = `${ram} Go`;
    summaryCpu.textContent = `${cpu} vCPU`;
    summaryStorage.textContent = `${storage} Go`;
    summarySoftware.textContent = software;

    const price = calculateMinecraftPrice();

    priceDisplay.innerHTML =
        `${price.toLocaleString("fr-FR", {
            style: "currency",
            currency: "EUR"
        })} <small>/ mois</small>`;
}

if (ramInput && cpuInput && storageInput &&
    softwareInput && versionInput) {
    [ramInput, cpuInput, storageInput, softwareInput, versionInput]
        .forEach(input => {
            input.addEventListener("change", updateMinecraftConfigurator);
        });

    updateMinecraftConfigurator();

    // Bouton Commander
    const orderButton = document.createElement("a");
    orderButton.href = "order.html";
    orderButton.className = "shop-card-button minecraft-order-button";
    orderButton.textContent = "Commander Minecraft →";

    orderButton.addEventListener("click", () => {
        const configuration = {
            game: "Minecraft",
            ram: ramInput.value,
            cpu: cpuInput.value,
            storage: storageInput.value,
            software: softwareInput.value,
            version: versionInput.value,
            displayedPrice: calculateMinecraftPrice().toFixed(2)
        };

        sessionStorage.setItem(
            "itsloni_minecraft_config",
            JSON.stringify(configuration)
        );
    });

    priceDisplay.insertAdjacentElement("afterend", orderButton);
}

console.log("ItsLoni Labs : configurateur Minecraft chargé !");


// =====================================
// ITSLONI LABS - CONFIGURATEUR VPS
// =====================================

const vpsOs = document.getElementById("vps-os");
const vpsCpu = document.getElementById("vps-cpu");
const vpsRam = document.getElementById("vps-ram");
const vpsStorage = document.getElementById("vps-storage");
const vpsBackup = document.getElementById("vps-backup");

function updateVpsConfigurator() {
    if (!vpsOs || !vpsCpu || !vpsRam || !vpsStorage || !vpsBackup) return;

    const os = vpsOs.value;
    const cpu = Number(vpsCpu.value);
    const ram = Number(vpsRam.value);
    const storage = Number(vpsStorage.value);
    const backup = Number(vpsBackup.value);

    const total = 2.99 + cpu * 2 + ram * 1.5 +
        storage * 0.04 + (os === "Windows" ? 5 : 0) +
        (backup === 1 ? 2 : 0);

    document.getElementById("vps-summary-os").textContent = os;
    document.getElementById("vps-summary-cpu").textContent = `${cpu} vCPU`;
    document.getElementById("vps-summary-ram").textContent = `${ram} Go`;
    document.getElementById("vps-summary-storage").textContent = `${storage} Go`;
    document.getElementById("vps-summary-backup").textContent =
        backup === 1 ? "Oui" : "Non";

    document.getElementById("vps-price").textContent =
        total.toLocaleString("fr-FR", {
            style: "currency",
            currency: "EUR"
        }) + " / mois";
}

[vpsOs, vpsCpu, vpsRam, vpsStorage, vpsBackup]
    .filter(Boolean)
    .forEach(input => input.addEventListener("change", updateVpsConfigurator));

updateVpsConfigurator();


// =====================================
// ITSLONI LABS - CONFIGURATEUR WEB
// =====================================

const webStorage = document.getElementById("web-storage");
const webSites = document.getElementById("web-sites");
const webDatabases = document.getElementById("web-databases");
const webEmails = document.getElementById("web-emails");
const webBackup = document.getElementById("web-backup");
const webSsl = document.getElementById("web-ssl");

function updateWebConfigurator() {
    if (!webStorage || !webSites || !webDatabases ||
        !webEmails || !webBackup || !webSsl) return;

    const storage = Number(webStorage.value);
    const sites = Number(webSites.value);
    const databases = Number(webDatabases.value);
    const emails = Number(webEmails.value);
    const backup = Number(webBackup.value);
    const ssl = Number(webSsl.value);

    const total = 2.99 + storage * 0.15 +
        Math.max(0, sites - 1) * 0.40 +
        Math.max(0, databases - 1) * 0.20 +
        emails * 0.15 + (backup === 1 ? 2 : 0);

    document.getElementById("web-summary-storage").textContent = `${storage} Go`;
    document.getElementById("web-summary-sites").textContent = sites;
    document.getElementById("web-summary-databases").textContent = databases;
    document.getElementById("web-summary-emails").textContent = emails;
    document.getElementById("web-summary-backup").textContent =
        backup === 1 ? "Oui" : "Non";
    document.getElementById("web-summary-ssl").textContent =
        ssl === 1 ? "Inclus" : "Non inclus";

    document.getElementById("web-price").textContent =
        total.toLocaleString("fr-FR", {
            style: "currency",
            currency: "EUR"
        }) + " / mois";
}

[webStorage, webSites, webDatabases, webEmails, webBackup, webSsl]
    .filter(Boolean)
    .forEach(input => input.addEventListener("change", updateWebConfigurator));

updateWebConfigurator();


// =====================================
// ITSLONI LABS - CONFIGURATEUR CLOUD
// =====================================

const cloudStorage = document.getElementById("cloud-storage");
const cloudType = document.getElementById("cloud-type");
const cloudBackups = document.getElementById("cloud-backups");
const cloudRetention = document.getElementById("cloud-retention");
const cloudUsers = document.getElementById("cloud-users");

function updateCloudConfigurator() {
    if (!cloudStorage || !cloudType || !cloudBackups ||
        !cloudRetention || !cloudUsers) return;

    const storage = Number(cloudStorage.value);
    const type = cloudType.value;
    const backups = Number(cloudBackups.value);
    const retention = Number(cloudRetention.value);
    const users = Number(cloudUsers.value);

    const total = 2 + storage * 0.015 +
        (type === "premium" ? 5 : 0) +
        (backups === 1 ? 2 : 0) +
        (backups === 1 ? Math.max(0, retention - 7) * 0.03 : 0) +
        users * 0.50;

    document.getElementById("cloud-summary-storage").textContent =
        storage >= 1000 ? `${storage / 1000} To` : `${storage} Go`;
    document.getElementById("cloud-summary-type").textContent =
        type === "premium" ? "Performance" : "Standard";
    document.getElementById("cloud-summary-backups").textContent =
        backups === 1 ? "Activées" : "Désactivées";
    document.getElementById("cloud-summary-retention").textContent =
        backups === 1 ? `${retention} jours` : "Non applicable";
    document.getElementById("cloud-summary-users").textContent = users;

    document.getElementById("cloud-price").textContent =
        total.toLocaleString("fr-FR", {
            style: "currency",
            currency: "EUR"
        }) + " / mois";
}

[cloudStorage, cloudType, cloudBackups, cloudRetention, cloudUsers]
    .filter(Boolean)
    .forEach(input => input.addEventListener("change", updateCloudConfigurator));

updateCloudConfigurator();

console.log("ItsLoni Labs : tous les configurateurs sont chargés !");
