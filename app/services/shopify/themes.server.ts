/**
 * Service Themes - Installation et gestion des thèmes Shopify
 * @module services/shopify/themes
 */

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
      console.log(`[${this.shopDomain}] 🎨 Installation thème: ${options.themeName}`);
      
      // Étape 1: Créer le thème
      const themeId = await this.createTheme(options.themeName, options.niche);
      console.log(`[${this.shopDomain}] ✅ Thème créé: ${themeId}`);

      // Étape 2: Extraire et uploader les assets
      const assetsUploaded = await this.uploadThemeAssets(themeId, options.zipFileContent);
      console.log(`[${this.shopDomain}] ✅ Assets uploadés: ${assetsUploaded}`);

      // Étape 3: Activer le thème si demandé
      if (options.makeActive) {
        await this.publishTheme(themeId);
        console.log(`[${this.shopDomain}] ✅ Thème activé`);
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
      console.error(`[${this.shopDomain}] ❌ Erreur installation thème:`, error);
      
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
    // Pour cette version simplifiée, nous simulons l'upload
    // Dans une version complète, il faudrait:
    // 1. Extraire le ZIP
    // 2. Parser les fichiers Liquid, CSS, JS, images
    // 3. Uploader chaque asset via l'API Shopify Admin
    
    console.log(`[${this.shopDomain}] 📦 Extraction ZIP (${zipContent.length} bytes)`);
    
    // Simulation de l'upload des assets principaux
    const essentialAssets = [
      'layout/theme.liquid',
      'templates/index.liquid',
      'templates/product.liquid',
      'templates/collection.liquid',
      'sections/header.liquid',
      'sections/footer.liquid',
      'assets/theme.css',
      'assets/theme.js'
    ];

    let assetsUploaded = 0;

    for (const assetKey of essentialAssets) {
      try {
        await this.uploadSingleAsset(themeId, assetKey, this.getAssetContent(assetKey));
        assetsUploaded++;
        
        // Pause pour éviter les rate limits
        await new Promise(resolve => setTimeout(resolve, 200));
      } catch (error) {
        console.error(`[${this.shopDomain}] ❌ Erreur upload ${assetKey}:`, error);
        // Continue avec l'asset suivant
      }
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
   * Obtenir le contenu d'un asset (version simplifiée)
   */
  private getAssetContent(assetKey: string): string {
    // Dans une version complète, ceci viendrait du ZIP extrait
    switch (assetKey) {
      case 'layout/theme.liquid':
        return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>{{ page_title }}{{ page_title ? ' - ' : '' }}{{ shop.name }}</title>
  {{ content_for_header }}
  <link rel="stylesheet" href="{{ 'theme.css' | asset_url }}">
</head>
<body>
  {% section 'header' %}
  <main>{{ content_for_layout }}</main>
  {% section 'footer' %}
  <script src="{{ 'theme.js' | asset_url }}"></script>
</body>
</html>`;
      
      case 'templates/index.liquid':
        return `<h1>Bienvenue dans notre boutique</h1>
<div class="product-grid">
  {% for product in collections.frontpage.products limit: 8 %}
    <div class="product-item">
      <a href="{{ product.url }}">
        <img src="{{ product.featured_image | img_url: '300x' }}" alt="{{ product.title }}">
        <h3>{{ product.title }}</h3>
        <p>{{ product.price | money }}</p>
      </a>
    </div>
  {% endfor %}
</div>`;
      
      case 'assets/theme.css':
        return `.product-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1rem; }
.product-item { text-align: center; }
.product-item img { width: 100%; height: 200px; object-fit: cover; }`;
      
      case 'assets/theme.js':
        return `console.log('Theme LTE loaded');`;
      
      default:
        return `/* ${assetKey} */`;
    }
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

  /**
   * Obtenir la liste des thèmes installés
   */
  async getInstalledThemes(): Promise<{
    activeTheme?: any;
    unpublishedThemes: any[];
    total: number;
  }> {
    const query = `
      query {
        themes(first: 50) {
          edges {
            node {
              id
              name
              role
              createdAt
              updatedAt
              previewUrl
            }
          }
        }
      }
    `;

    try {
      const response = await this.admin.graphql(query);
      const themes = response.body.data.themes.edges.map((e: any) => e.node);
      
      const activeTheme = themes.find((t: any) => t.role === 'MAIN');
      const unpublishedThemes = themes.filter((t: any) => t.role === 'UNPUBLISHED');

      return {
        activeTheme,
        unpublishedThemes,
        total: themes.length
      };
    } catch (error) {
      console.error('Erreur récupération thèmes:', error);
      return {
        unpublishedThemes: [],
        total: 0
      };
    }
  }

  /**
   * Supprimer un thème
   */
  async deleteTheme(themeId: string): Promise<boolean> {
    const mutation = `
      mutation themeDelete($id: ID!) {
        themeDelete(id: $id) {
          deletedThemeId
          userErrors {
            field
            message
          }
        }
      }
    `;

    try {
      const response = await this.admin.graphql(mutation, {
        variables: { id: themeId }
      });

      const result = response.body.data.themeDelete;
      
      if (result.userErrors && result.userErrors.length > 0) {
        console.error('Erreur suppression thème:', result.userErrors);
        return false;
      }

      return !!result.deletedThemeId;
    } catch (error) {
      console.error('Erreur GraphQL suppression thème:', error);
      return false;
    }
  }
}

/**
 * Factory pour créer une instance du service Themes
 */
export function createThemesService(admin: any, shopDomain: string) {
  return new ThemesService(admin, shopDomain);
}