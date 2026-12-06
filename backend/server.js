
const path = require('path');
const Stripe = require('stripe');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const fs = require('fs');

require('dotenv').config({
    path: path.join(__dirname, '..', '.env')
});

if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('La clé STRIPE_SECRET_KEY est absente du fichier .env');
}

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const app = express();
const PORT = Number(process.env.PORT) || 3000;

// SÉCURITÉ
if (
    !process.env.SESSION_SECRET ||
    process.env.SESSION_SECRET.length < 32 ||
    process.env.SESSION_SECRET.includes('ChangeThis')
) {
    throw new Error('Configure une clé SESSION_SECRET valide dans .env');
}

app.disable('x-powered-by');
app.use(helmet());

// CORS LOCAL
const allowedOrigins = new Set([
    process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5501',
    'http://localhost:5501',
    'http://127.0.0.1:5501',
    'http://localhost:5500',
    'http://127.0.0.1:5500'
]);

app.use((req, res, next) => {
    const origin = req.headers.origin;

    if (origin && allowedOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
        res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    next();
});

// LIMITATION DES REQUÊTES
app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: 'draft-8',
    legacyHeaders: false
}));

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Trop de tentatives. Réessaie dans 15 minutes.'
    }
});

// BASE DE DONNÉES
const dataDirectory = path.join(__dirname, 'data');

if (!fs.existsSync(dataDirectory)) {
    fs.mkdirSync(dataDirectory, { recursive: true });
}

const db = new Database(
    path.join(dataDirectory, 'itsloni.db')
);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS servers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        game TEXT NOT NULL,
        version TEXT,
        status TEXT DEFAULT 'offline',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        description TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );
`);

// MIGRATION DES COMMANDES
const orderColumns = db.prepare(
    'PRAGMA table_info(orders)'
).all();

if (!orderColumns.some(column => column.name === 'amount_cents')) {
    db.exec(`
        ALTER TABLE orders
        ADD COLUMN amount_cents INTEGER NOT NULL DEFAULT 0
    `);
}

// INFORMATIONS DES COMMANDES MINECRAFT
const orderDetailsColumns = [
    ['game', "TEXT NOT NULL DEFAULT 'Minecraft'"],
    ['plan', "TEXT NOT NULL DEFAULT ''"],
    ['server_name', "TEXT NOT NULL DEFAULT ''"],
    ['version', "TEXT NOT NULL DEFAULT ''"],
    ['software', "TEXT NOT NULL DEFAULT 'Paper'"]
];

// INFORMATIONS DE PAIEMENT STRIPE
const stripeColumns = [
    ['stripe_session_id', 'TEXT'],
    ['stripe_payment_intent', 'TEXT'],
    ['stripe_subscription_id', 'TEXT'],
    ['paid_at', 'TEXT']
];

const currentOrderColumns = db.prepare(
    'PRAGMA table_info(orders)'
).all();

for (const [columnName, columnType] of stripeColumns) {
    if (!currentOrderColumns.some(column => column.name === columnName)) {
        db.exec(`
            ALTER TABLE orders
            ADD COLUMN ${columnName} ${columnType}
        `);
    }
}


const existingOrderColumns = db.prepare(
    'PRAGMA table_info(orders)'
).all();

for (const [columnName, columnType] of orderDetailsColumns) {
    if (!existingOrderColumns.some(column => column.name === columnName)) {
        db.exec(`
            ALTER TABLE orders
            ADD COLUMN ${columnName} ${columnType}
        `);
    }
}
// CONFIGURATIONS MINECRAFT PERSONNALISÉES
const customOrderColumns = [
    ['ram_gb', 'INTEGER'],
    ['cpu_cores', 'INTEGER'],
    ['storage_gb', 'INTEGER']
];

const latestOrderColumns = db.prepare(
    'PRAGMA table_info(orders)'
).all();

for (const [columnName, columnType] of customOrderColumns) {
    if (!latestOrderColumns.some(column => column.name === columnName)) {
        db.exec(`
            ALTER TABLE orders
            ADD COLUMN ${columnName} ${columnType}
        `);
    }
}

// ==========================================
// MIGRATION DES SERVEURS CLIENTS
// ==========================================

const serverColumns = db.prepare(
    'PRAGMA table_info(servers)'
).all();

const serverNewColumns = [
    ['order_id', 'INTEGER'],
    ['provider_id', 'TEXT'],
    ['ram_gb', 'INTEGER NOT NULL DEFAULT 0'],
    ['cpu_cores', 'INTEGER NOT NULL DEFAULT 0'],
    ['storage_gb', 'INTEGER NOT NULL DEFAULT 0'],
    ['software', "TEXT NOT NULL DEFAULT 'Paper'"]
];

for (const [columnName, columnType] of serverNewColumns) {
    if (!serverColumns.some(column => column.name === columnName)) {
        db.exec(`
            ALTER TABLE servers
            ADD COLUMN ${columnName} ${columnType}
        `);
    }
}

// Une commande ne peut créer qu'un seul serveur.
db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_servers_order_id
    ON servers(order_id)
    WHERE order_id IS NOT NULL
`);

// ==========================================
// STRIPE WEBHOOK
// ==========================================

app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json' }),
    (req, res) => {
        const signature = req.headers['stripe-signature'];

        let event;

        try {
            event = stripe.webhooks.constructEvent(
                req.body,
                signature,
                process.env.STRIPE_WEBHOOK_SECRET
            );
        } catch (error) {
            console.error('Erreur signature Stripe :', error.message);
            return res.status(400).send(`Webhook Error: ${error.message}`);
        }

        try {
            // 1. Commande créée après le paiement Checkout
            if (event.type === 'checkout.session.completed') {
                const session = event.data.object;
                const orderId = Number(session.metadata?.orderId);

                const subscriptionId =
                    typeof session.subscription === 'string'
                        ? session.subscription
                        : session.subscription?.id || null;

                if (Number.isInteger(orderId) && orderId > 0) {
                    db.prepare(`
                        UPDATE orders
                        SET stripe_subscription_id = ?,
                            stripe_payment_intent = ?,
                            status = ?,
                            paid_at = CASE
                                WHEN ? = 'paid' THEN CURRENT_TIMESTAMP
                                ELSE paid_at
                            END
                        WHERE id = ?
                    `).run(
                        subscriptionId,
                        typeof session.payment_intent === 'string'
                            ? session.payment_intent
                            : null,
                        session.payment_status === 'paid' ? 'paid' : 'pending',
                        session.payment_status === 'paid' ? 'paid' : 'pending',
                        orderId
                    );
                }
            }

            // 2. Paiement réussi ou renouvellement réussi
            if (event.type === 'invoice.paid') {
                const invoice = event.data.object;

                const subscriptionId =
                    typeof invoice.subscription === 'string'
                        ? invoice.subscription
                        : invoice.subscription?.id ||
                          invoice.parent?.subscription_details?.subscription ||
                          null;

                if (subscriptionId) {
                    db.prepare(`
                        UPDATE orders
                        SET status = 'paid',
                            paid_at = CURRENT_TIMESTAMP
                        WHERE stripe_subscription_id = ?
                    `).run(subscriptionId);
                }
            }

            // 3. Paiement échoué
            if (event.type === 'invoice.payment_failed') {
                const invoice = event.data.object;

                const subscriptionId =
                    typeof invoice.subscription === 'string'
                        ? invoice.subscription
                        : invoice.subscription?.id ||
                          invoice.parent?.subscription_details?.subscription ||
                          null;

                if (subscriptionId) {
                    db.prepare(`
                        UPDATE orders
                        SET status = 'payment_failed'
                        WHERE stripe_subscription_id = ?
                    `).run(subscriptionId);
                }
            }

            res.json({ received: true });

        } catch (error) {
            console.error('Erreur traitement webhook Stripe :', error);
            return res.status(500).json({
                error: 'Erreur lors du traitement du webhook'
            });
        }
    }
);

// Le JSON classique doit être activé après le webhook.
app.use(express.json({ limit: '10kb' }));

// SESSIONS
app.use(session({
    name: 'itsloni.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// OUTILS
function getUserFromSession(req) {
    return req.session.user || null;
}

function requireAuth(req, res, next) {
    if (!getUserFromSession(req)) {
        return res.status(401).json({
            success: false,
            message: 'Connexion nécessaire.'
        });
    }

    next();
}

function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => {
            if (error) reject(error);
            else resolve();
        });
    });
}

function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save(error => {
            if (error) reject(error);
            else resolve();
        });
    });
}

// API
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        name: 'ItsLoni Labs API',
        status: 'online',
        environment: process.env.NODE_ENV || 'development',
        database: 'connected'
    });
});

app.get('/api', (req, res) => {
    res.json({
        name: 'ItsLoni Labs API',
        version: '1.0.0',
        message: 'Bienvenue sur notre API.'
    });
});

// INSCRIPTION
app.post('/api/auth/register', authLimiter, async (req, res, next) => {
    try {
        const name = String(req.body.name || '').trim();
        const email = String(req.body.email || '').trim().toLowerCase();
        const password = String(req.body.password || '');

        if (name.length < 2 || name.length > 80) {
            return res.status(400).json({
                success: false,
                message: 'Le nom doit contenir entre 2 et 80 caractères.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            email.length > 254) {
            return res.status(400).json({
                success: false,
                message: 'Adresse e-mail invalide.'
            });
        }

        if (
            password.length < 10 ||
            password.length > 72 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Le mot de passe doit contenir au moins 10 caractères et au maximum 72 octets.'
            });
        }

        const existingUser = db.prepare(
            'SELECT id FROM users WHERE email = ?'
        ).get(email);

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'Cette adresse e-mail possède déjà un compte.'
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = db.prepare(`
            INSERT INTO users (name, email, password_hash)
            VALUES (?, ?, ?)
        `).run(name, email, passwordHash);

        await regenerateSession(req);

        req.session.user = {
            id: Number(result.lastInsertRowid),
            name,
            email
        };

        req.session.cookie.maxAge = 7 * 24 * 60 * 60 * 1000;

        await saveSession(req);

        return res.status(201).json({
            success: true,
            message: 'Compte créé avec succès.',
            user: req.session.user
        });

    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return res.status(409).json({
                success: false,
                message: 'Cette adresse e-mail est déjà utilisée.'
            });
        }

        next(error);
    }
});

// CONNEXION
app.post('/api/auth/login', authLimiter, async (req, res, next) => {
    try {
        const email = String(req.body.email || '').trim().toLowerCase();
        const password = String(req.body.password || '');
        const remember = req.body.remember === true;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Veuillez remplir tous les champs.'
            });
        }

        const user = db.prepare(`
            SELECT id, name, email, password_hash
            FROM users
            WHERE email = ?
        `).get(email);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Adresse e-mail ou mot de passe incorrect.'
            });
        }

        const passwordValid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordValid) {
            return res.status(401).json({
                success: false,
                message: 'Adresse e-mail ou mot de passe incorrect.'
            });
        }

        await regenerateSession(req);

        req.session.user = {
            id: user.id,
            name: user.name,
            email: user.email
        };

        if (remember) {
            req.session.cookie.maxAge = 7 * 24 * 60 * 60 * 1000;
        } else {
            req.session.cookie.expires = false;
        }

        await saveSession(req);

        res.json({
            success: true,
            message: 'Connexion réussie.',
            user: req.session.user
        });

    } catch (error) {
        next(error);
    }
});

// VÉRIFIER LA SESSION
app.get('/api/auth/me', (req, res) => {
    const user = getUserFromSession(req);

    if (!user) {
        return res.status(401).json({
            success: false,
            message: 'Aucun utilisateur connecté.'
        });
    }

    res.json({
        success: true,
        user
    });
});

// DÉCONNEXION
app.post('/api/auth/logout', requireAuth, (req, res, next) => {
    req.session.destroy(error => {
        if (error) {
            return next(error);
        }

        res.clearCookie('itsloni.sid', {
            httpOnly: true,
            secure: false,
            sameSite: 'lax'
        });

        res.json({
            success: true,
            message: 'Déconnexion réussie.'
        });
    });
});

 // INFORMATIONS DU COMPTE
app.get('/api/account', requireAuth, (req, res) => {
    const sessionUser = getUserFromSession(req);

    const user = db.prepare(`
        SELECT id, name, email, created_at
        FROM users
        WHERE id = ?
    `).get(sessionUser.id);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: 'Compte introuvable.'
        });
    }

    res.json({
        success: true,
        account: {
            id: user.id,
            name: user.name,
            email: user.email,
            createdAt: user.created_at
        }
    });
});

// MODIFIER LE NOM ET L'ADRESSE E-MAIL
app.patch('/api/account', requireAuth, async (req, res, next) => {
    try {
        const sessionUser = getUserFromSession(req);
        const name = String(req.body.name || '').trim();
        const email = String(req.body.email || '').trim().toLowerCase();
        const currentPassword = String(req.body.currentPassword || '');

        if (name.length < 2 || name.length > 80) {
            return res.status(400).json({
                success: false,
                message: 'Le nom doit contenir entre 2 et 80 caractères.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
            return res.status(400).json({
                success: false,
                message: 'Adresse e-mail invalide.'
            });
        }

        if (!currentPassword) {
            return res.status(400).json({
                success: false,
                message: 'Ton mot de passe actuel est nécessaire.'
            });
        }

        const user = db.prepare(`
            SELECT id, password_hash
            FROM users
            WHERE id = ?
        `).get(sessionUser.id);

        if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
            return res.status(401).json({
                success: false,
                message: 'Mot de passe actuel incorrect.'
            });
        }

        const existingEmail = db.prepare(`
            SELECT id FROM users
            WHERE email = ? AND id != ?
        `).get(email, sessionUser.id);

        if (existingEmail) {
            return res.status(409).json({
                success: false,
                message: 'Cette adresse e-mail est déjà utilisée.'
            });
        }

        db.prepare(`
            UPDATE users
            SET name = ?, email = ?
            WHERE id = ?
        `).run(name, email, sessionUser.id);

        req.session.user.name = name;
        req.session.user.email = email;

        res.json({
            success: true,
            message: 'Profil mis à jour.',
            user: req.session.user
        });

    } catch (error) {
        next(error);
    }
});

// MODIFIER LE MOT DE PASSE
app.post('/api/account/password', requireAuth, async (req, res, next) => {
    try {
        const sessionUser = getUserFromSession(req);
        const currentPassword = String(req.body.currentPassword || '');
        const newPassword = String(req.body.newPassword || '');

        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: 'Tous les champs sont obligatoires.'
            });
        }

        if (
            newPassword.length < 10 ||
            newPassword.length > 72 ||
            Buffer.byteLength(newPassword, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Le nouveau mot de passe doit contenir au moins 10 caractères et au maximum 72 octets.'
            });
        }

        const user = db.prepare(`
            SELECT password_hash
            FROM users
            WHERE id = ?
        `).get(sessionUser.id);

        if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
            return res.status(401).json({
                success: false,
                message: 'Ton mot de passe actuel est incorrect.'
            });
        }

        const newHash = await bcrypt.hash(newPassword, 12);

        db.prepare(`
            UPDATE users
            SET password_hash = ?
            WHERE id = ?
        `).run(newHash, sessionUser.id);

        res.json({
            success: true,
            message: 'Mot de passe modifié avec succès.'
        });

    } catch (error) {
        next(error);
    }
});

// RÉCUPÉRER LES COMMANDES DU CLIENT
app.get('/api/orders', requireAuth, (req, res, next) => {
    try {
        const user = getUserFromSession(req);

        const orders = db.prepare(`
            SELECT
                id, description, amount_cents, status, created_at,
                game, plan, server_name, version, software
            FROM orders
            WHERE user_id = ?
            ORDER BY id DESC
        `).all(user.id);

        res.json({
            success: true,
            orders: orders.map(order => ({
                id: order.id,
                description: order.description,
                amount: order.amount_cents / 100,
                status: order.status,
                createdAt: order.created_at,
                game: order.game,
                plan: order.plan,
                serverName: order.server_name,
                version: order.version,
                software: order.software
            }))
        });

    } catch (error) {
        next(error);
    }
});

// ==========================================
// GESTION DES SERVEURS CLIENTS
// SIMULATION LOCALE - PAS DE SERVEUR RÉEL
// ==========================================

// RÉCUPÉRER LES SERVEURS DU CLIENT
app.get('/api/servers', requireAuth, (req, res, next) => {
    try {
        const user = getUserFromSession(req);

        // Seules les commandes payées peuvent créer un serveur.
        const paidOrders = db.prepare(`
            SELECT
                o.id,
                o.game,
                o.plan,
                o.server_name,
                o.version,
                o.software,
                o.ram_gb,
                o.cpu_cores,
                o.storage_gb
            FROM orders o
            LEFT JOIN servers s ON s.order_id = o.id
            WHERE o.user_id = ?
              AND o.status = 'paid'
              AND s.id IS NULL
            ORDER BY o.id ASC
        `).all(user.id);

        // Création automatique d'une fiche serveur
        // pour chaque commande payée sans serveur associé.
        const insertServer = db.prepare(`
            INSERT INTO servers (
                user_id,
                order_id,
                name,
                game,
                version,
                status,
                ram_gb,
                cpu_cores,
                storage_gb,
                software
            )
            VALUES (?, ?, ?, ?, ?, 'offline', ?, ?, ?, ?)
        `);

        const planResources = {
            starter: { ram: 4, cpu: 2, storage: 40 },
            advanced: { ram: 8, cpu: 4, storage: 80 },
            ultimate: { ram: 16, cpu: 6, storage: 150 }
        };

        const createPaidServers = db.transaction(() => {
            for (const order of paidOrders) {
                const planKey = String(order.plan || '')
                    .toLowerCase()
                    .replace('minecraft ', '');

                const defaults = planResources[planKey] || {
                    ram: 4,
                    cpu: 2,
                    storage: 40
                };

                const ram = Number(order.ram_gb) || defaults.ram;
                const cpu = Number(order.cpu_cores) || defaults.cpu;
                const storage = Number(order.storage_gb) || defaults.storage;

                const serverName =
                    order.server_name || `${order.game || 'Serveur'}-${order.id}`;

                insertServer.run(
                    user.id,
                    order.id,
                    serverName,
                    order.game || 'Minecraft',
                    order.version || '',
                    ram,
                    cpu,
                    storage,
                    order.software || 'Paper'
                );
            }
        });

        createPaidServers();

        // Retourner les serveurs du client connecté.
        const servers = db.prepare(`
            SELECT
                id,
                order_id,
                name,
                game,
                version,
                status,
                ram_gb,
                cpu_cores,
                storage_gb,
                software,
                created_at
            FROM servers
            WHERE user_id = ?
            ORDER BY id DESC
        `).all(user.id);

        res.json({
            success: true,
            servers
        });

    } catch (error) {
        console.error('Erreur récupération serveurs :', error);
        next(error);
    }
});


// DÉMARRER UN SERVEUR (SIMULATION)
app.post('/api/servers/:id/start', requireAuth, (req, res, next) => {
    try {
        const user = getUserFromSession(req);
        const serverId = Number(req.params.id);

        if (!Number.isInteger(serverId) || serverId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Identifiant serveur invalide.'
            });
        }

        const server = db.prepare(`
            SELECT id, status
            FROM servers
            WHERE id = ? AND user_id = ?
        `).get(serverId, user.id);

        if (!server) {
            return res.status(404).json({
                success: false,
                message: 'Serveur introuvable.'
            });
        }

        db.prepare(`
            UPDATE servers
            SET status = 'running'
            WHERE id = ? AND user_id = ?
        `).run(serverId, user.id);

        res.json({
            success: true,
            message: 'Simulation de démarrage effectuée.',
            status: 'running'
        });

    } catch (error) {
        console.error('Erreur démarrage serveur :', error);
        next(error);
    }
});


// ARRÊTER UN SERVEUR (SIMULATION)
app.post('/api/servers/:id/stop', requireAuth, (req, res, next) => {
    try {
        const user = getUserFromSession(req);
        const serverId = Number(req.params.id);

        if (!Number.isInteger(serverId) || serverId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Identifiant serveur invalide.'
            });
        }

        const server = db.prepare(`
            SELECT id, status
            FROM servers
            WHERE id = ? AND user_id = ?
        `).get(serverId, user.id);

        if (!server) {
            return res.status(404).json({
                success: false,
                message: 'Serveur introuvable.'
            });
        }

        db.prepare(`
            UPDATE servers
            SET status = 'offline'
            WHERE id = ? AND user_id = ?
        `).run(serverId, user.id);

        res.json({
            success: true,
            message: 'Simulation d’arrêt effectuée.',
            status: 'offline'
        });

    } catch (error) {
        console.error('Erreur arrêt serveur :', error);
        next(error);
    }
});

// CRÉER UNE COMMANDE DE TEST (DÉVELOPPEMENT UNIQUEMENT)
app.post('/api/orders/test', requireAuth, (req, res, next) => {
    try {
        if (process.env.NODE_ENV !== 'development') {
            return res.sendStatus(404);
        }

        const user = getUserFromSession(req);

        const result = db.prepare(`
            INSERT INTO orders (
                user_id, description, amount_cents, status
            )
            VALUES (?, ?, ?, ?)
        `).run(
            user.id,
            'Commande de test — Hébergement Minecraft',
            0,
            'pending'
        );

        res.status(201).json({
            success: true,
            message: 'Commande de test créée.',
            orderId: Number(result.lastInsertRowid)
        });

    } catch (error) {
        next(error);
    }
});



// ==========================================
// CRÉER UNE COMMANDE MINECRAFT AVEC STRIPE
// FORFAIT FIXE OU CONFIGURATION PERSONNALISÉE
// ==========================================

app.post('/api/orders', requireAuth, async (req, res, next) => {
    let orderId = null;

    try {
        const user = getUserFromSession(req);

        const plans = {
            starter: { name: 'Minecraft Starter', price: 499 },
            advanced: { name: 'Minecraft Advanced', price: 899 },
            ultimate: { name: 'Minecraft Ultimate', price: 1499 }
        };

        const planId = String(req.body.planId || '');
        const serverName = String(req.body.serverName || '').trim();
        const version = String(req.body.version || '');
        const software = String(req.body.software || '');

        const allowedVersions = ['1.21.x', '1.20.1', '1.19.4'];
        const allowedSoftware = ['Paper', 'Vanilla', 'Spigot', 'Forge', 'Fabric'];

        if (serverName.length < 3 || serverName.length > 40) {
            return res.status(400).json({
                success: false,
                message: 'Le nom du serveur doit contenir entre 3 et 40 caractères.'
            });
        }

        if (
            !allowedVersions.includes(version) ||
            !allowedSoftware.includes(software)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Configuration Minecraft invalide.'
            });
        }

        let plan;
        let amountCents;
        let ram = null;
        let cpu = null;
        let storage = null;
        let description;

        // MODE CONFIGURATION PERSONNALISÉE
        if (
            req.body.customConfig === true ||
            req.body.customConfig === 'true'
        ) {
            ram = Number(req.body.ram);
            cpu = Number(req.body.cpu);
            storage = Number(req.body.storage);

            if (
                !Number.isInteger(ram) ||
                !Number.isInteger(cpu) ||
                !Number.isInteger(storage) ||
                ram < 2 || ram > 64 ||
                cpu < 1 || cpu > 16 ||
                storage < 10 || storage > 1000
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Les ressources sélectionnées sont invalides.'
                });
            }

            // PRIX RECALCULÉ SUR LE SERVEUR
            // Base : 2,99 €
            // RAM : 0,875 €/Go
            // CPU : 0,75 €/vCPU
            // Stockage : 0,05 €/Go

            amountCents = Math.round(
                299 + ram * 87.5 + cpu * 75 + storage * 5
            );

            plan = {
                name: 'Minecraft Personnalisé',
                price: amountCents
            };

            description = `Minecraft personnalisé - ${ram} Go RAM - ${cpu} vCPU - ${storage} Go NVMe`;
        } else {
            // MODE ANCIENS FORFAITS FIXES
            plan = plans[planId];

            if (!plan) {
                return res.status(400).json({
                    success: false,
                    message: 'Offre Minecraft invalide.'
                });
            }

            amountCents = plan.price;
            description = plan.name;
        }

        // ENREGISTRER LA COMMANDE
        const result = db.prepare(`
            INSERT INTO orders (
                user_id,
                description,
                amount_cents,
                status,
                game,
                plan,
                server_name,
                version,
                software,
                ram_gb,
                cpu_cores,
                storage_gb
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            user.id,
            description,
            amountCents,
            'pending',
            'Minecraft',
            req.body.customConfig ? 'Personnalisé' : plan.name,
            serverName,
            version,
            software,
            ram,
            cpu,
            storage
        );

        orderId = Number(result.lastInsertRowid);

        // CRÉER LA SESSION STRIPE
        const clientOrigin = (
            process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5501'
        ).replace(/\/+$/, '');

        const checkoutSession = await stripe.checkout.sessions.create({
            mode: 'subscription',

            customer_email: user.email,

            line_items: [
                {
                    price_data: {
                        currency: 'eur',
                        product_data: {
                            name: plan.name,
                            description: description + ` - Serveur : ${serverName}`
                        },
                        unit_amount: amountCents,
                        recurring: {
                            interval: 'month'
                        }
                    },
                    quantity: 1
                }
            ],

            metadata: {
                orderId: String(orderId),
                userId: String(user.id)
            },

            subscription_data: {
                metadata: {
                    orderId: String(orderId),
                    userId: String(user.id)
                }
            },

            success_url:
                `${clientOrigin}/payment-success.html?session_id={CHECKOUT_SESSION_ID}`,

            cancel_url:
                `${clientOrigin}/order.html?cancelled=1`

        }, {
            idempotencyKey: `itsloni-order-${orderId}`
        });

        // ENREGISTRER L'IDENTIFIANT STRIPE
        db.prepare(`
            UPDATE orders
            SET stripe_session_id = ?
            WHERE id = ?
        `).run(checkoutSession.id, orderId);

        return res.status(201).json({
            success: true,
            message: 'Commande créée. Redirection vers Stripe.',
            orderId,
            amount: amountCents / 100,
            status: 'pending',
            url: checkoutSession.url
        });

    } catch (error) {
        if (orderId !== null) {
            db.prepare(`
                DELETE FROM orders
                WHERE id = ? AND status = 'pending'
            `).run(orderId);
        }

        console.error('Erreur création commande Stripe :', error);
        next(error);
    }
});


// ==========================================
// FACTURATION ET ABONNEMENTS STRIPE
// ==========================================

app.get('/api/billing/subscriptions', requireAuth, async (req, res, next) => {
    try {
        const user = getUserFromSession(req);

        // Récupérer uniquement les abonnements appartenant au client
        const orders = db.prepare(`
            SELECT
                id,
                description,
                amount_cents,
                status,
                created_at,
                game,
                plan,
                server_name,
                stripe_subscription_id
            FROM orders
            WHERE user_id = ?
              AND stripe_subscription_id IS NOT NULL
              AND stripe_subscription_id != ''
            ORDER BY id DESC
        `).all(user.id);

        const subscriptions = [];
        const customerIds = new Set();

        for (const order of orders) {
            const subscription = await stripe.subscriptions.retrieve(
                order.stripe_subscription_id
            );

            const customerId =
                typeof subscription.customer === 'string'
                    ? subscription.customer
                    : subscription.customer?.id;

            if (customerId) {
                customerIds.add(customerId);
            }

            const item = subscription.items?.data?.[0];
            const price = item?.price;

            subscriptions.push({
                orderId: order.id,
                name: order.description,
                game: order.game,
                plan: order.plan,
                serverName: order.server_name,
                amount: price?.unit_amount != null
                    ? price.unit_amount / 100
                    : order.amount_cents / 100,
                currency: price?.currency || 'eur',
                status: subscription.status,
                cancelAtPeriodEnd: subscription.cancel_at_period_end,
                currentPeriodEnd:
                    subscription.current_period_end ||
                    item?.current_period_end ||
                    null,
                canceledAt: subscription.canceled_at || null,
                createdAt: order.created_at
            });
        }

        // Récupérer les factures des clients Stripe associés
        let invoiceTotal = 0;
        let unpaidCount = 0;
        let unpaidAmount = 0;

        for (const customerId of customerIds) {
            const invoices = await stripe.invoices.list({
                customer: customerId,
                limit: 100
            });

            invoiceTotal += invoices.data.length;

            for (const invoice of invoices.data) {
                if (
                    invoice.status === 'open' &&
                    invoice.amount_remaining > 0
                ) {
                    unpaidCount++;
                    unpaidAmount += invoice.amount_remaining;
                }
            }
        }

        res.json({
            success: true,
            subscriptions,
            statistics: {
                subscriptionCount: subscriptions.length,
                invoiceTotal,
                unpaidCount,
                unpaidAmount: unpaidAmount / 100
            }
        });

    } catch (error) {
        console.error('Erreur récupération facturation Stripe :', error);
        next(error);
    }
});

// ==========================================
// PORTAIL CLIENT STRIPE
// ==========================================

app.post('/api/billing/portal', requireAuth, async (req, res, next) => {
    try {
        const user = getUserFromSession(req);
        const orderId = Number(req.body.orderId);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Commande invalide.'
            });
        }

        // Vérifier que la commande appartient au client
        const order = db.prepare(`
            SELECT id, stripe_subscription_id, status
            FROM orders
            WHERE id = ? AND user_id = ?
        `).get(orderId, user.id);

        if (!order || !order.stripe_subscription_id) {
            return res.status(404).json({
                success: false,
                message: 'Abonnement introuvable pour cette commande.'
            });
        }

        // Récupérer le client Stripe depuis son abonnement
        const subscription = await stripe.subscriptions.retrieve(
            order.stripe_subscription_id
        );

        const customerId =
            typeof subscription.customer === 'string'
                ? subscription.customer
                : subscription.customer?.id;

        if (!customerId) {
            return res.status(400).json({
                success: false,
                message: 'Client Stripe introuvable.'
            });
        }

        const clientOrigin = (
            process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5501'
        ).replace(/\/+$/, '');

        // Créer une session du portail Stripe
        const portalSession = await stripe.billingPortal.sessions.create({
            customer: customerId,
            return_url: `${clientOrigin}/dashboard.html`
        });

        res.json({
            success: true,
            url: portalSession.url
        });

    } catch (error) {
        console.error('Erreur portail Stripe :', error);
        next(error);
    }
});

// ERREURS
app.use((error, req, res, next) => {
    console.error('Erreur API :', error);

    if (res.headersSent) {
        return next(error);
    }

    res.status(500).json({
        success: false,
        message: 'Une erreur interne est survenue.'
    });
});

// DÉMARRAGE DU SERVEUR
app.listen(PORT, '127.0.0.1', () => {
    console.log('');
    console.log('----------------------------------');
    console.log(' ITSLONI LABS - BACKEND');
    console.log('----------------------------------');
    console.log(` API : http://127.0.0.1:${PORT}/api`);
    console.log(` Test : http://127.0.0.1:${PORT}/api/health`);
    console.log(' Authentification : prête');
    console.log(' SQLite : connectée');
    console.log(` Environnement : ${process.env.NODE_ENV || 'development'}`);
    console.log(' Stripe : initialisé');
    console.log('----------------------------------');
    console.log('');
});
