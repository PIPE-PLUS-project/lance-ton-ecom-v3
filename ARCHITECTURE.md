# Lance ton E-com v3 - Architecture

## 🚀 Vue d'ensemble

Cette version v3 migre complètement vers une architecture **Shopify CLI native** tout en conservant toutes les fonctionnalités du MVP. Elle combine la simplicité du template Remix officiel avec une structure modulaire et extensible.

## 📁 Structure du projet

```
lance-ton-ecom-v3/
├── app/
│   ├── routes/                          # Routes Remix avec auth Shopify native
│   │   ├── app.tsx                      # Layout principal authentifié
│   │   ├── app._index.tsx               # Dashboard avec tracking
│   │   ├── api.install.tsx              # API installation complète
│   │   ├── api.reset.tsx                # API reset boutique
│   │   └── api.tracking.tsx             # API tracking interactions
│   │
│   ├── services/                        # Services métier modulaires
│   │   ├── shopify/                     # Services Shopify GraphQL
│   │   │   ├── products.server.ts       # Import CSV + Bulk Operations
│   │   │   ├── collections.server.ts    # Collections automatiques
│   │   │   ├── themes.server.ts         # Installation thèmes
│   │   │   ├── pages.server.ts          # Pages légales/info
│   │   │   └── images.server.ts         # Upload images batch
│   │   │
│   │   ├── external/                    # Services externes
│   │   │   ├── google-drive.server.ts   # Récupération fichiers
│   │   │   ├── gohighlevel.server.ts    # Notifications CRM
│   │   │   └── openai.server.ts         # IA génération contenu
│   │   │
│   │   ├── automation/                  # Orchestration installations
│   │   │   └── installer.server.ts      # Service principal
│   │   │
│   │   └── tracking.server.ts           # Service tracking complet
│   │
│   ├── utils/
│   │   └── constants.server.ts          # Configuration niches/thèmes
│   │
│   ├── shopify.server.ts                # ✅ Configuration Shopify CLI (JAMAIS MODIFIÉE)
│   └── db.server.ts                     # Client Prisma
│
├── prisma/
│   └── schema.prisma                    # Base de données avec tracking
└── package.json                        # Dépendances optimisées
```

## 🔐 Authentification

**Principe clé :** Utilisation exclusive de l'authentification Shopify CLI native.

```typescript
// Dans chaque route qui nécessite l'auth
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  
  // ✅ session.shop : domaine de la boutique
  // ✅ admin : client GraphQL authentifié
  
  return json({ /* data */ });
};
```

### Avantages
- 🛡️ **Sécurité native** : Pas de bugs d'authentification
- 🔄 **Auto-refresh tokens** : Gestion automatique des tokens
- 📱 **App Bridge intégré** : Interface native Shopify
- ⚡ **Performance** : Pas de couche d'abstraction

## 🏗️ Services modulaires

### Services Shopify (GraphQL)

Chaque service encapsule une fonctionnalité Shopify spécifique :

```typescript
// Exemple : ProductsService
const productsService = createProductsService(admin, shopDomain);
const result = await productsService.importProductsFromCSV({
  csvContent,
  formule: '15',
  niche: 'BEAUTÉ'
});
```

**Fonctionnalités supportées :**
- ✅ Import produits via CSV
- ✅ Collections automatiques par niche
- ✅ Pages légales/informatives
- ✅ Upload images en batch
- ✅ Installation thèmes (structure prête)

### Services externes

```typescript
// Google Drive
const driveService = createGoogleDriveService();
const file = await driveService.getFile(fileId);

// GoHighLevel
const ghlService = createGoHighLevelService();
await ghlService.sendInstallationNotification(data);
```

### Service d'installation (Orchestrateur)

```typescript
const installer = createInstaller({
  admin,
  shopDomain,
  niche: 'BEAUTÉ',
  formule: '15',
  client: { nom, prenom, email, ... },
  csvContent
});

const result = await installer.install();
// ✅ Résultat détaillé avec stats par module
```

## 📊 Tracking complet

Base de données Prisma avec tables dédiées :
- `ShopTracking` : Données principales boutique
- `PageVisit` : Visites et sources traffic
- `OnboardingData` : Formulaires d'installation  
- `ClientData` : Informations client
- `SuccessPageInteraction` : Interactions post-installation

```typescript
// Utilisation simple
await trackingService.saveInstallationId(shop, installationId);
await trackingService.trackClientData({ shop, installationId, client });
```

## 🔌 APIs RESTful

### POST /api/install
Installation complète automatique par niche.

**Payload :**
```json
{
  "nom": "Dupont",
  "prenom": "Marie",
  "email": "marie@example.com",
  "niche": "🟥 BEAUTÉ",
  "formule": "15"
}
```

**Processus :**
1. ✅ Authentification Shopify native
2. ✅ Traitement et validation des données client
3. ✅ Génération CSV adapté à la niche/formule
4. ✅ Installation modulaire (produits, collections, pages)
5. ✅ Tracking complet + notifications externes

### GET/POST /api/tracking
Tracking des interactions et récupération des données.

### POST /api/reset
Nettoyage sécurisé de la boutique (produits, collections, pages).

## 🌍 Support multi-niches

**9 niches supportées :**
- 🟥 BEAUTÉ
- 🟦 BÉBÉ
- 🟩 FITNESS
- 🟪 GAMING
- 🟨 MOBILIER
- 🟧 ANIMAUX
- ⬛ MONTRE
- 🟫 LUNETTES
- ⬜ ACCESSOIRES VOITURE

Chaque niche a sa configuration :
- 📦 Produits CSV spécifiques (15/50 variantes)
- 📂 Collections automatiques adaptées
- 🎨 Thèmes dédiés (structure prête)
- 🖼️ Images Google Drive associées

## 🚀 Extensibilité

### Ajouter une nouvelle niche
1. Mettre à jour `utils/constants.server.ts`
2. Ajouter la configuration produits/thèmes
3. Adapter les collections dans `services/shopify/collections.server.ts`

### Ajouter un nouveau service externe
1. Créer `services/external/mon-service.server.ts`
2. Implémenter l'interface standard avec `isConfigured()` et `testConnection()`
3. Intégrer dans l'orchestrateur d'installation

### Ajouter une nouvelle route
1. Créer `app/routes/app.ma-page.tsx`
2. Utiliser `authenticate.admin(request)` dans le loader
3. Accès automatique via la navigation Shopify

## 🔧 Configuration

### Variables d'environnement
```env
# Shopify (configuré automatiquement par CLI)
SHOPIFY_API_KEY=
SHOPIFY_API_SECRET=
SHOPIFY_APP_URL=
SCOPES=

# Base de données
DATABASE_URL="file:./dev.sqlite"

# Services externes (optionnels)
GOOGLE_DRIVE_CLIENT_ID=
GOOGLE_DRIVE_CLIENT_SECRET=
GOOGLE_DRIVE_REFRESH_TOKEN=

GHL_API_KEY=
GHL_LOCATION_ID=

OPENAI_API_KEY=
```

### Installation

```bash
# Installer les dépendances
npm install

# Configurer la base de données
npx prisma generate
npx prisma db push

# Lancer en développement
npm run dev
```

## ✅ Garanties de qualité

### Tests d'authentification
Toutes les routes utilisent `authenticate.admin(request)` :
- ✅ Routes app.*
- ✅ Routes api.*
- ✅ Webhooks (via authenticate pattern)

### Architecture testée
- ✅ Build successful (npm run build)
- ✅ Types TypeScript valides
- ✅ Structure JSX correcte
- ✅ Services modulaires découplés

### Compatibilité
- ✅ Shopify CLI 3.x
- ✅ Remix 2.x
- ✅ Node.js 18+
- ✅ Polaris Design System
- ✅ App Bridge React

## 📈 Roadmap

### Version actuelle (v3.0)
- [x] Architecture Shopify CLI native
- [x] Services modulaires
- [x] Tracking complet
- [x] APIs RESTful
- [x] Support 9 niches
- [x] Dashboard amélioré

### Prochaines versions
- [ ] Installation thèmes complète (ZIP processing)
- [ ] Interface graphique d'installation
- [ ] Analytics avancées
- [ ] Support niches custom
- [ ] Mode multi-boutiques
- [ ] Tests automatisés

---

## 💡 Philosophie de développement

Cette v3 privilégie :

1. **Simplicité** : Architecture proche du template officiel
2. **Maintenabilité** : Code modulaire et bien structuré  
3. **Extensibilité** : Facile d'ajouter des fonctionnalités
4. **Fiabilité** : Auth native sans bugs
5. **Performance** : Services optimisés et découplés

L'objectif est de conserver toute la puissance du MVP tout en ayant une base de code propre et extensible pour les développements futurs.