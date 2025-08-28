/**
 * Service Themes - Installation et gestion des thèmes Shopify
 * @module services/shopify/themes
 */

import { createLogger } from '../../utils/logger.server';

export interface ThemeInstallOptions {
  zipFileContent: Buffer;
  themeName: string;
  niche: string;
  makeActive?: boolean;
}

export interface ThemeInstallResult {
  success: boolean;
  message: string;
  themeId?: string;
  stats?: {
    assetsUploaded: number;
    duration: number;
  };
  error?: string;
}

/**
 * Service de gestion des thèmes Shopify
 */
export class ThemesService {
  private admin: any;
  private shopDomain: string;
  private logger = createLogger('ThemesService');

  constructor(admin: any, shopDomain: string) {
    this.admin = admin;
    this.shopDomain = shopDomain;
  }

  /**
   * Installer un thème depuis un fichier ZIP
   */
  async installThemeFromZip(options: ThemeInstallOptions): Promise<ThemeInstallResult> {
    const startTime = Date.now();
    
    try {
      this.logger.info(`🎨 Installation thème: ${options.themeName}`);
      
      // Étape 1: Créer le thème
      const themeId = await this.createTheme(options.themeName, options.niche);
      this.logger.info(`✅ Thème créé: ${themeId}`);

      // Étape 2: Extraire et uploader les assets
      const assetsUploaded = await this.uploadThemeAssets(themeId, options.zipFileContent);
      this.logger.info(`✅ Assets uploadés: ${assetsUploaded}`);

      // Étape 3: Activer le thème si demandé
      if (options.makeActive) {
        await this.publishTheme(themeId);
        this.logger.info(`✅ Thème activé`);
      }

      const duration = Date.now() - startTime;

      return {
        success: true,
        message: `Thème installé avec succès${options.makeActive ? ' et activé' : ''}`,
        themeId,
        stats: {
          assetsUploaded,
          duration
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`❌ Erreur installation thème:`, error);
      
      return {
        success: false,
        message: 'Échec de l\'installation du thème',
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        stats: { assetsUploaded: 0, duration }
      };
    }
  }

  /**
   * Créer un nouveau thème via GraphQL
   */
  private async createTheme(themeName: string, niche: string): Promise<string> {
    const mutation = `
      mutation themeCreate($input: ThemeInput!) {
        themeCreate(input: $input) {
          theme {
            id
            name
            role
          }
          userErrors {
            field
            message
          }
        }
      }
    `;

    const input = {
      name: `${themeName} - ${niche} - ${new Date().toLocaleDateString('fr-FR')}`,
      src: undefined, // Nous uploaderons les assets manuellement
      role: 'UNPUBLISHED'
    };

    const response = await this.admin.graphql(mutation, {
      variables: { input }
    });

    const result = response.body.data.themeCreate;
    
    if (result.userErrors && result.userErrors.length > 0) {
      throw new Error(`Erreur création thème: ${result.userErrors.map((e: any) => e.message).join(', ')}`);
    }

    if (!result.theme) {
      throw new Error('Thème non créé - réponse GraphQL invalide');
    }

    return result.theme.id;
  }

  /**
   * Uploader les assets du thème
   */
  private async uploadThemeAssets(themeId: string, zipContent: Buffer): Promise<number> {
    this.logger.debug(`📦 Extraction ZIP (${zipContent.length} bytes)`);
    
    // TODO: Implémentation complète d'extraction ZIP
    // Cette version utilise des assets par défaut car l'extraction ZIP complète 
    // nécessiterait une librairie comme 'yauzl' ou 'node-stream-zip'
    
    // Assets essentiels à créer pour un thème fonctionnel
    const essentialAssets = [
      'layout/theme.liquid',
      'templates/index.liquid',
      'templates/product.liquid',
      'templates/collection.liquid',
      'templates/page.liquid',
      'templates/cart.liquid',
      'templates/404.liquid',
      'sections/header.liquid',
      'sections/footer.liquid',
      'sections/product-form.liquid',
      'sections/collection-list.liquid',
      'assets/theme.css',
      'assets/theme.js',
      'config/settings_schema.json'
    ];

    let assetsUploaded = 0;
    const errors: string[] = [];

    // Upload par batch pour éviter les rate limits
    const batchSize = 3;
    for (let i = 0; i < essentialAssets.length; i += batchSize) {
      const batch = essentialAssets.slice(i, i + batchSize);
      
      await Promise.all(
        batch.map(async (assetKey) => {
          try {
            const content = this.getAssetContent(assetKey);
            await this.uploadSingleAsset(themeId, assetKey, content);
            assetsUploaded++;
            this.logger.debug(`✅ Asset uploadé: ${assetKey}`);
          } catch (error) {
            const errorMsg = `Erreur upload ${assetKey}: ${error instanceof Error ? error.message : 'Erreur inconnue'}`;
            errors.push(errorMsg);
            this.logger.error(`❌ ${errorMsg}`);
          }
        })
      );
      
      // Pause entre les batches
      if (i + batchSize < essentialAssets.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    if (errors.length > 0) {
      this.logger.warn(`⚠️ ${errors.length} erreurs d'upload sur ${essentialAssets.length} assets`);
    }

    return assetsUploaded;
  }

  /**
   * Uploader un seul asset
   */
  private async uploadSingleAsset(themeId: string, key: string, value: string): Promise<void> {
    const mutation = `
      mutation themeFilesUpsert($themeId: ID!, $files: [ThemeFileInput!]!) {
        themeFilesUpsert(themeId: $themeId, files: $files) {
          themeFiles {
            key
            size
          }
          userErrors {
            field
            message
          }
        }
      }
    `;

    const response = await this.admin.graphql(mutation, {
      variables: {
        themeId,
        files: [{
          key,
          body: {
            type: key.endsWith('.liquid') || key.endsWith('.css') || key.endsWith('.js') ? 'TEXT' : 'BASE64',
            value: key.endsWith('.liquid') || key.endsWith('.css') || key.endsWith('.js') ? value : Buffer.from(value).toString('base64')
          }
        }]
      }
    });

    const result = response.body.data.themeFilesUpsert;
    
    if (result.userErrors && result.userErrors.length > 0) {
      throw new Error(`Erreur upload ${key}: ${result.userErrors.map((e: any) => e.message).join(', ')}`);
    }
  }

  /**
   * Obtenir le contenu d'un asset (templates Liquid par défaut)
   */
  private getAssetContent(assetKey: string): string {
    // TODO: Dans une version complète, ceci devrait extraire le contenu du ZIP
    // Pour l'instant, nous utilisons des templates de base fonctionnels
    
    const templates: Record<string, string> = {
      'layout/theme.liquid': `<!DOCTYPE html>
<html lang="{{ request.locale.iso_code }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ page_title }}{{ page_title ? ' - ' : '' }}{{ shop.name }}</title>
  {{ content_for_header }}
  <link rel="stylesheet" href="{{ 'theme.css' | asset_url }}">
</head>
<body class="template-{{ request.page_type }}">
  {% section 'header' %}
  <main role="main" id="MainContent">
    {{ content_for_layout }}
  </main>
  {% section 'footer' %}
  <script src="{{ 'theme.js' | asset_url }}" defer></script>
</body>
</html>`,

      'templates/index.liquid': `<div class="page-width">
  <header class="section-header">
    <h1 class="section-header__title">{{ section.settings.title | default: 'Nos Produits' }}</h1>
  </header>
  
  <div class="product-grid">
    {% for product in collections.frontpage.products limit: 12 %}
      <div class="product-card">
        <a href="{{ product.url }}" class="product-card__link">
          {% if product.featured_image %}
            <img src="{{ product.featured_image | img_url: '400x' }}" 
                 alt="{{ product.title | escape }}" 
                 class="product-card__image">
          {% endif %}
          <div class="product-card__info">
            <h3 class="product-card__title">{{ product.title }}</h3>
            <p class="product-card__price">{{ product.price | money }}</p>
          </div>
        </a>
      </div>
    {% else %}
      <p>Aucun produit disponible pour le moment.</p>
    {% endfor %}
  </div>
</div>`,

      'templates/product.liquid': `<div class="page-width">
  <div class="product-single">
    <div class="product-single__media">
      {% if product.featured_image %}
        <img src="{{ product.featured_image | img_url: '600x' }}" alt="{{ product.title | escape }}">
      {% endif %}
    </div>
    <div class="product-single__details">
      <h1 class="product-single__title">{{ product.title }}</h1>
      <div class="product-single__price">{{ product.price | money }}</div>
      {% if product.description != blank %}
        <div class="product-single__description">{{ product.description }}</div>
      {% endif %}
      {% section 'product-form' %}
    </div>
  </div>
</div>`,

      'templates/collection.liquid': `<div class="page-width">
  <header class="section-header">
    <h1 class="section-header__title">{{ collection.title }}</h1>
    {% if collection.description != blank %}
      <div class="section-header__description">{{ collection.description }}</div>
    {% endif %}
  </header>
  
  <div class="product-grid">
    {% for product in collection.products %}
      <div class="product-card">
        <a href="{{ product.url }}" class="product-card__link">
          {% if product.featured_image %}
            <img src="{{ product.featured_image | img_url: '400x' }}" 
                 alt="{{ product.title | escape }}" 
                 class="product-card__image">
          {% endif %}
          <div class="product-card__info">
            <h3 class="product-card__title">{{ product.title }}</h3>
            <p class="product-card__price">{{ product.price | money }}</p>
          </div>
        </a>
      </div>
    {% else %}
      <p>Cette collection ne contient aucun produit.</p>
    {% endfor %}
  </div>
</div>`,

      'templates/page.liquid': `<div class="page-width">
  <header class="section-header">
    <h1 class="section-header__title">{{ page.title }}</h1>
  </header>
  
  <div class="page-content">
    {{ page.content }}
  </div>
</div>`,

      'templates/cart.liquid': `<div class="page-width">
  <header class="section-header">
    <h1 class="section-header__title">Panier</h1>
  </header>
  
  {% if cart.items.size > 0 %}
    <form action="{{ routes.cart_url }}" method="post">
      {% for item in cart.items %}
        <div class="cart-item">
          <div class="cart-item__image">
            <img src="{{ item.image | img_url: '150x' }}" alt="{{ item.title | escape }}">
          </div>
          <div class="cart-item__details">
            <h3>{{ item.product.title }}</h3>
            <p>{{ item.price | money }}</p>
            <input type="number" name="updates[{{ item.key }}]" value="{{ item.quantity }}" min="0">
          </div>
        </div>
      {% endfor %}
      <div class="cart-footer">
        <p><strong>Total: {{ cart.total_price | money }}</strong></p>
        <button type="submit">Mettre à jour le panier</button>
        <a href="{{ routes.all_products_collection_url }}">Continuer les achats</a>
      </div>
    </form>
  {% else %}
    <p>Votre panier est vide.</p>
    <a href="{{ routes.all_products_collection_url }}">Voir nos produits</a>
  {% endif %}
</div>`,

      'templates/404.liquid': `<div class="page-width">
  <header class="section-header">
    <h1 class="section-header__title">Page non trouvée</h1>
  </header>
  
  <div class="page-content">
    <p>Désolé, la page que vous recherchez n'existe pas.</p>
    <a href="{{ routes.root_url }}">Retour à l'accueil</a>
  </div>
</div>`,

      'sections/header.liquid': `<header class="site-header">
  <div class="page-width">
    <div class="site-header__logo">
      <a href="{{ routes.root_url }}">{{ shop.name }}</a>
    </div>
    <nav class="site-header__nav">
      <a href="{{ routes.all_products_collection_url }}">Produits</a>
      <a href="{{ routes.cart_url }}">Panier ({{ cart.item_count }})</a>
    </nav>
  </div>
</header>`,

      'sections/footer.liquid': `<footer class="site-footer">
  <div class="page-width">
    <p>&copy; {{ "now" | date: "%Y" }} {{ shop.name }}. Tous droits réservés.</p>
  </div>
</footer>`,

      'sections/product-form.liquid': `<div class="product-form">
  <form action="{{ routes.cart_add_url }}" method="post" enctype="multipart/form-data">
    <div class="product-form__cart-submit">
      <input type="hidden" name="id" value="{{ product.selected_or_first_available_variant.id }}">
      <button type="submit" class="btn btn--full">
        <span>Ajouter au panier - {{ product.selected_or_first_available_variant.price | money }}</span>
      </button>
    </div>
  </form>
</div>`,

      'sections/collection-list.liquid': `<div class="collection-list">
  <div class="page-width">
    <header class="section-header">
      <h2 class="section-header__title">{{ section.settings.title | default: 'Nos Collections' }}</h2>
    </header>
    
    <div class="collection-list__grid">
      {% for collection in collections limit: section.settings.collections_to_show %}
        {% unless collection.handle == 'frontpage' %}
          <div class="collection-item">
            <a href="{{ collection.url }}" class="collection-item__link">
              {% if collection.featured_image %}
                <img src="{{ collection.featured_image | img_url: '300x' }}" 
                     alt="{{ collection.title | escape }}" 
                     class="collection-item__image">
              {% endif %}
              <h3 class="collection-item__title">{{ collection.title }}</h3>
              <p class="collection-item__count">{{ collection.products_count }} produit{% if collection.products_count > 1 %}s{% endif %}</p>
            </a>
          </div>
        {% endunless %}
      {% endfor %}
    </div>
  </div>
</div>

{% schema %}
{
  "name": "Collection list",
  "settings": [
    {
      "type": "text",
      "id": "title",
      "label": "Heading",
      "default": "Nos Collections"
    },
    {
      "type": "range",
      "id": "collections_to_show",
      "min": 2,
      "max": 12,
      "step": 1,
      "label": "Number of collections to show",
      "default": 6
    }
  ],
  "presets": [
    {
      "name": "Collection list"
    }
  ]
}
{% endschema %}`,

      'assets/theme.css': `/* Styles de base */
* {
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  line-height: 1.6;
  margin: 0;
  color: #333;
}

.page-width {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
}

/* Header */
.site-header {
  background: #fff;
  border-bottom: 1px solid #eee;
  padding: 1rem 0;
}

.site-header .page-width {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.site-header__logo a {
  font-size: 1.5rem;
  font-weight: bold;
  text-decoration: none;
  color: #333;
}

.site-header__nav a {
  margin-left: 1rem;
  text-decoration: none;
  color: #666;
}

/* Grid produits */
.product-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 2rem;
  margin: 2rem 0;
}

.product-card {
  border: 1px solid #eee;
  border-radius: 8px;
  overflow: hidden;
  transition: transform 0.2s;
}

.product-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

.product-card__link {
  text-decoration: none;
  color: inherit;
  display: block;
}

.product-card__image {
  width: 100%;
  height: 250px;
  object-fit: cover;
}

.product-card__info {
  padding: 1rem;
}

.product-card__title {
  margin: 0 0 0.5rem 0;
  font-size: 1rem;
}

.product-card__price {
  font-weight: bold;
  color: #e74c3c;
  margin: 0;
}

/* Détails produit */
.product-single {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin: 2rem 0;
}

.product-single__media img {
  width: 100%;
  border-radius: 8px;
}

.product-single__title {
  font-size: 2rem;
  margin: 0 0 1rem 0;
}

.product-single__price {
  font-size: 1.5rem;
  font-weight: bold;
  color: #e74c3c;
  margin: 0 0 1rem 0;
}

/* Boutons */
.btn {
  display: inline-block;
  padding: 12px 24px;
  background: #333;
  color: white;
  text-decoration: none;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 1rem;
  transition: background 0.2s;
}

.btn:hover {
  background: #555;
}

.btn--full {
  width: 100%;
}

/* Footer */
.site-footer {
  background: #f8f8f8;
  padding: 2rem 0;
  margin-top: 3rem;
  text-align: center;
  color: #666;
}

/* Responsive */
@media (max-width: 768px) {
  .product-single {
    grid-template-columns: 1fr;
  }
  
  .site-header .page-width {
    flex-direction: column;
    gap: 1rem;
  }
}`,

      'assets/theme.js': `// Theme JavaScript
document.addEventListener('DOMContentLoaded', function() {
  // Theme LTE chargé - logging supprimé en production
  
  // Gestion du panier AJAX (basique)
  const cartForms = document.querySelectorAll('form[action*="cart/add"]');
  cartForms.forEach(form => {
    form.addEventListener('submit', function(e) {
      const button = form.querySelector('button[type="submit"]');
      if (button) {
        button.disabled = true;
        button.textContent = 'Ajout en cours...';
        
        // Réactiver après 2 secondes (basique)
        setTimeout(() => {
          button.disabled = false;
          button.innerHTML = button.innerHTML.replace('Ajout en cours...', 'Ajouter au panier');
        }, 2000);
      }
    });
  });
});`,

      'config/settings_schema.json': `[
  {
    "name": "theme_info",
    "theme_name": "LTE Theme",
    "theme_version": "1.0.0",
    "theme_author": "LTE",
    "theme_documentation_url": "",
    "theme_support_url": ""
  },
  {
    "name": "Couleurs",
    "settings": [
      {
        "type": "color",
        "id": "color_primary",
        "label": "Couleur principale",
        "default": "#333333"
      },
      {
        "type": "color",
        "id": "color_secondary",
        "label": "Couleur secondaire",
        "default": "#666666"
      }
    ]
  },
  {
    "name": "Typographie",
    "settings": [
      {
        "type": "font_picker",
        "id": "font_body",
        "label": "Police du corps",
        "default": "system"
      }
    ]
  }
]`
    };

    return templates[assetKey] || `<!-- ${assetKey} - Template par défaut -->
<!-- TODO: Implémenter le contenu pour ${assetKey} -->`;
  }

  /**
   * Publier/activer un thème
   */
  private async publishTheme(themeId: string): Promise<void> {
    const mutation = `
      mutation themePublish($id: ID!) {
        themePublish(id: $id) {
          theme {
            id
            role
          }
          userErrors {
            field
            message
          }
        }
      }
    `;

    const response = await this.admin.graphql(mutation, {
      variables: { id: themeId }
    });

    const result = response.body.data.themePublish;
    
    if (result.userErrors && result.userErrors.length > 0) {
      throw new Error(`Erreur activation thème: ${result.userErrors.map((e: any) => e.message).join(', ')}`);
    }
  }


}

/**
 * Factory pour créer une instance du service Themes
 */
export function createThemesService(admin: any, shopDomain: string) {
  return new ThemesService(admin, shopDomain);
}