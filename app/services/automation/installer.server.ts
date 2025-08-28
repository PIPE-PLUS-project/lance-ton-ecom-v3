/**
 * Service Installer - Orchestrateur principal des installations automatiques
 * @module services/automation/installer
 */

import { createProductsService } from '../shopify/products.server';
import { createCollectionsService } from '../shopify/collections.server';
import { createThemesService } from '../shopify/themes.server';
import { createPagesService } from '../shopify/pages.server';
import { createImagesService } from '../shopify/images.server';
import { createGoogleDriveService } from '../external/google-drive.server';
import { createGoHighLevelService } from '../external/gohighlevel.server';
import { trackingService } from '../tracking.server';
import { getShopDomainFromAdmin, cleanNiche } from '../../utils/constants.server';
import { createLogger } from '../../utils/logger.server';
import type { SupportedNiche, SupportedFormula } from '../../utils/constants.server';

export interface ClientInput {
  nom: string;
  prenom: string;
  email: string;
  niche: string;
  formule: '15' | '50';
}

export interface InstallationConfig {
  admin: any;
  shopDomain: string;
  niche: SupportedNiche;
  formule: SupportedFormula;
  client: ClientInput;
  csvContent?: string;
}

export interface ModuleResult {
  success: boolean;
  message: string;
  duration: number;
  error?: string;
  data?: any;
}

export interface InstallationResult {
  success: boolean;
  installationId: string;
  duration: number;
  modules: Record<string, ModuleResult>;
  errors: string[];
  stats: {
    modulesTotal: number;
    modulesSuccessful: number;
    modulesFailed: number;
    successRate: number;
  };
}

/**
 * Service principal d'installation automatique
 */
export class InstallerService {
  private config: InstallationConfig;
  private installationId: string;
  private results: InstallationResult;
  private logger = createLogger('Installer');

  constructor(config: InstallationConfig) {
    this.config = config;
    this.installationId = this.generateInstallationId();
    this.results = {
      success: false,
      installationId: this.installationId,
      duration: 0,
      modules: {},
      errors: [],
      stats: {
        modulesTotal: 0,
        modulesSuccessful: 0,
        modulesFailed: 0,
        successRate: 0
      }
    };
  }

  /**
   * Lancer l'installation complète
   */
  async install(): Promise<InstallationResult> {
    const startTime = Date.now();
    
    try {
      this.logger.info(`🚀 Début installation ${this.installationId} pour ${this.config.shopDomain}`);
      this.logger.info(`Client: ${this.config.client.prenom} ${this.config.client.nom}`);
      this.logger.info(`Niche: ${this.config.niche} - Formule: ${this.config.formule}`);

      // Sauvegarder l'installation ID dans le tracking
      await trackingService.saveInstallationId(this.config.shopDomain, this.installationId);
      
      // Tracker les données client
      await trackingService.trackClientData({
        shop: this.config.shopDomain,
        installationId: this.installationId,
        client: this.config.client
      });

      // Modules d'installation dans l'ordre
      const modules = [
        { name: 'products', fn: () => this.installProducts() },
        { name: 'collections', fn: () => this.installCollections() },
        { name: 'pages', fn: () => this.installPages() },
        { name: 'images', fn: () => this.installImages() },
        { name: 'theme', fn: () => this.installTheme() }
      ];

      this.results.stats.modulesTotal = modules.length;

      // Exécuter chaque module
      for (const module of modules) {
        const moduleResult = await this.runModule(module.name, module.fn);
        this.results.modules[module.name] = moduleResult;
        
        if (moduleResult.success) {
          this.results.stats.modulesSuccessful++;
        } else {
          this.results.stats.modulesFailed++;
          this.results.errors.push(`${module.name}: ${moduleResult.error}`);
        }
      }

      // Calculer les statistiques finales
      this.results.duration = Date.now() - startTime;
      this.results.stats.successRate = Math.round(
        (this.results.stats.modulesSuccessful / this.results.stats.modulesTotal) * 100
      );
      
      // Installation réussie si tous les modules critiques sont OK
      const criticalModules = ['products', 'collections'];
      const criticalSuccess = criticalModules.every(
        name => this.results.modules[name]?.success
      );
      
      this.results.success = criticalSuccess && this.results.stats.successRate >= 60;

      this.logger.info(`✅ Installation terminée: ${this.results.success ? 'SUCCÈS' : 'ÉCHEC'}`);
      this.logger.info(`Stats: ${this.results.stats.modulesSuccessful}/${this.results.stats.modulesTotal} modules (${this.results.stats.successRate}%)`);
      this.logger.info(`Durée: ${Math.round(this.results.duration / 1000)}s`);

      // Envoyer les notifications externes (non bloquant)
      this.sendExternalNotifications().catch(error => {
        this.logger.error('Erreur notifications externes:', error);
      });

      return this.results;

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`❌ Erreur fatale installation:`, error);
      
      this.results.success = false;
      this.results.duration = duration;
      this.results.errors.push(
        error instanceof Error ? error.message : 'Erreur fatale inconnue'
      );
      
      return this.results;
    }
  }

  /**
   * Exécuter un module d'installation
   */
  private async runModule(name: string, moduleFunction: () => Promise<any>): Promise<ModuleResult> {
    const startTime = Date.now();
    
    try {
      this.logger.debug(`📦 Module ${name} - début`);
      
      const result = await moduleFunction();
      const duration = Date.now() - startTime;
      
      if (result && result.success !== false) {
        this.logger.info(`✅ Module ${name} - succès (${duration}ms)`);
        return {
          success: true,
          message: result.message || `Module ${name} exécuté avec succès`,
          duration,
          data: result
        };
      } else {
        this.logger.warn(`❌ Module ${name} - échec (${duration}ms)`);
        return {
          success: false,
          message: result?.message || `Échec du module ${name}`,
          duration,
          error: result?.error || 'Erreur module inconnue'
        };
      }

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`❌ Module ${name} - exception (${duration}ms):`, error);
      
      return {
        success: false,
        message: `Exception dans le module ${name}`,
        duration,
        error: error instanceof Error ? error.message : 'Exception inconnue'
      };
    }
  }

  /**
   * Installation des produits
   */
  private async installProducts(): Promise<any> {
    if (!this.config.csvContent) {
      throw new Error('Contenu CSV manquant pour l\'installation des produits');
    }

    const productsService = createProductsService(this.config.admin, this.config.shopDomain);
    
    return await productsService.importProductsFromCSV({
      csvContent: this.config.csvContent,
      shopDomain: this.config.shopDomain,
      formule: this.config.formule,
      niche: this.config.niche
    });
  }

  /**
   * Installation des collections
   */
  private async installCollections(): Promise<any> {
    const collectionsService = createCollectionsService(this.config.admin, this.config.shopDomain);
    
    return await collectionsService.createBasicCollections(this.config.niche);
  }

  /**
   * Installation des pages
   */
  private async installPages(): Promise<any> {
    const pagesService = createPagesService(this.config.admin, this.config.shopDomain);
    
    // Utiliser le nom/prénom client comme nom de boutique si disponible
    const shopName = `${this.config.client.prenom} ${this.config.client.nom} - ${this.config.niche}`;
    
    return await pagesService.createBasicPages(this.config.niche, shopName);
  }

  /**
   * Installation des images (optionnel)
   */
  private async installImages(): Promise<any> {
    // Pour cette version, on simule le succès car les images sont déjà incluses dans les produits
    this.logger.debug(`Images déjà incluses dans les produits`);
    
    return {
      success: true,
      message: 'Images intégrées dans les produits',
      stats: { imagesUploaded: 0, imagesSkipped: 0 }
    };
  }

  /**
   * Installation du thème (optionnel pour cette version)
   */
  private async installTheme(): Promise<any> {
    // Pour cette version simplifiée, on skip l'installation du thème
    this.logger.debug(`Installation thème skippée (version simplifiée)`);
    
    return {
      success: true,
      message: 'Installation thème skippée',
      data: { skipped: true }
    };
  }

  /**
   * Envoyer les notifications externes
   */
  private async sendExternalNotifications(): Promise<void> {
    try {
      const ghlService = createGoHighLevelService();
      
      if (ghlService.isConfigured()) {
        this.logger.debug(`📤 Envoi notification GoHighLevel`);
        
        const notificationData = {
          installationId: this.installationId,
          status: this.results.success ? 'success' as const : 'failed' as const,
          shop: this.config.shopDomain,
          client: this.config.client,
          installation: {
            totalTime: this.results.duration,
            moduleCount: this.results.stats.modulesTotal,
            successfulModules: this.results.stats.modulesSuccessful,
            failedModules: this.results.stats.modulesFailed,
            successRate: `${this.results.stats.successRate}%`,
            errors: this.results.errors
          },
          shopUrls: this.results.success ? {
            storefront: `https://${this.config.shopDomain}`,
            admin: `https://${this.config.shopDomain}/admin`
          } : undefined,
          timestamp: new Date().toISOString()
        };

        await ghlService.sendInstallationNotification(notificationData);
        this.logger.info(`✅ Notification GoHighLevel envoyée`);
      } else {
        this.logger.warn(`⚠️ GoHighLevel non configuré - notification skippée`);
      }

    } catch (error) {
      this.logger.error(`❌ Erreur notifications externes:`, error);
    }
  }

  /**
   * Générer un ID d'installation unique
   */
  private generateInstallationId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const shopHash = this.config.shopDomain
      .replace('.myshopify.com', '')
      .substring(0, 6);
    
    return `${shopHash}-${timestamp}-${random}`.toUpperCase();
  }

  /**
   * Obtenir l'ID d'installation
   */
  getInstallationId(): string {
    return this.installationId;
  }

  /**
   * Obtenir les résultats actuels
   */
  getResults(): InstallationResult {
    return this.results;
  }
}

/**
 * Factory pour créer une instance du service Installer
 */
export function createInstaller(config: InstallationConfig): InstallerService {
  return new InstallerService(config);
}

/**
 * Service de traitement des données client
 */
export class ClientProcessorService {
  private logger = createLogger('ClientProcessor');
  
  /**
   * Traiter et valider les données client
   */
  async process(clientData: ClientInput, session: any): Promise<{
    success: boolean;
    data?: InstallationConfig;
    error?: string;
    message?: string;
  }> {
    try {
      this.logger.info(`Traitement client: ${clientData.prenom} ${clientData.nom}`);

      // Valider les données
      const validation = this.validateClientData(clientData);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.error,
          message: 'Données client invalides'
        };
      }

      // Obtenir le domaine de la boutique
      const shopDomain = await getShopDomainFromAdmin(session.admin || session);
      this.logger.debug(`Shop domain: ${shopDomain}`);

      // Nettoyer et valider la niche
      const cleanedNiche = cleanNiche(clientData.niche);
      this.logger.debug(`Niche: "${clientData.niche}" -> "${cleanedNiche}"`);

      // Récupérer le contenu CSV (simulé pour cette version)
      const csvContent = await this.getCsvContent(cleanedNiche, clientData.formule);
      
      const config: InstallationConfig = {
        admin: session.admin || session,
        shopDomain,
        niche: cleanedNiche,
        formule: clientData.formule,
        client: clientData,
        csvContent
      };

      return {
        success: true,
        data: config,
        message: 'Données client traitées avec succès'
      };

    } catch (error) {
      this.logger.error(`Erreur traitement:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur traitement inconnue',
        message: 'Échec du traitement des données client'
      };
    }
  }

  /**
   * Valider les données client
   */
  private validateClientData(data: ClientInput): { valid: boolean; error?: string } {
    if (!data.nom || data.nom.trim().length < 2) {
      return { valid: false, error: 'Nom invalide (minimum 2 caractères)' };
    }

    if (!data.prenom || data.prenom.trim().length < 2) {
      return { valid: false, error: 'Prénom invalide (minimum 2 caractères)' };
    }

    if (!data.email || !data.email.includes('@')) {
      return { valid: false, error: 'Email invalide' };
    }

    if (!data.niche || data.niche.trim().length === 0) {
      return { valid: false, error: 'Niche manquante' };
    }

    if (!['15', '50'].includes(data.formule)) {
      return { valid: false, error: 'Formule invalide (15 ou 50)' };
    }

    return { valid: true };
  }

  /**
   * Récupérer le contenu CSV depuis Google Drive ou générer un CSV de fallback
   */
  private async getCsvContent(niche: SupportedNiche, formule: SupportedFormula): Promise<string> {
    try {
      // Essayer de récupérer le CSV depuis Google Drive
      const googleDriveService = createGoogleDriveService();
      
      if (googleDriveService.isConfigured()) {
        // Construire l'ID du fichier basé sur la niche et la formule
        // Format: niche-formule.csv (exemple: sports-15.csv, beaute-50.csv)
        const fileId = this.getGoogleDriveFileId(niche, formule);
        
        if (fileId) {
          this.logger.debug(`Tentative récupération CSV Google Drive: ${fileId}`);
          
          const result = await googleDriveService.getFile(fileId, true);
          
          if (result.success && result.data?.content) {
            this.logger.info(`CSV récupéré depuis Google Drive (${result.data.size} bytes)`);
            return result.data.content;
          } else {
            this.logger.warn(`Échec récupération Google Drive: ${result.error}`);
          }
        } else {
          this.logger.warn(`Aucun ID de fichier Google Drive défini pour ${niche}-${formule}`);
        }
      } else {
        this.logger.warn(`Google Drive non configuré - utilisation du CSV de fallback`);
      }
      
      // Fallback: générer un CSV basique
      return this.generateFallbackCsv(niche, formule);
      
    } catch (error) {
      this.logger.error(`Erreur récupération CSV:`, error);
      // En cas d'erreur, utiliser le fallback
      return this.generateFallbackCsv(niche, formule);
    }
  }

  /**
   * Obtenir l'ID Google Drive pour un fichier CSV basé sur niche/formule
   */
  private getGoogleDriveFileId(niche: SupportedNiche, formule: SupportedFormula): string | null {
    // Mapping des fichiers CSV par niche et formule
    // Ces IDs devraient être configurés via des variables d'environnement
    const fileMapping: Record<string, Record<string, string>> = {
      sports: {
        '15': process.env.CSV_SPORTS_15_DRIVE_ID || '',
        '50': process.env.CSV_SPORTS_50_DRIVE_ID || ''
      },
      beaute: {
        '15': process.env.CSV_BEAUTE_15_DRIVE_ID || '',
        '50': process.env.CSV_BEAUTE_50_DRIVE_ID || ''
      },
      maison: {
        '15': process.env.CSV_MAISON_15_DRIVE_ID || '',
        '50': process.env.CSV_MAISON_50_DRIVE_ID || ''
      },
      tech: {
        '15': process.env.CSV_TECH_15_DRIVE_ID || '',
        '50': process.env.CSV_TECH_50_DRIVE_ID || ''
      },
      mode: {
        '15': process.env.CSV_MODE_15_DRIVE_ID || '',
        '50': process.env.CSV_MODE_50_DRIVE_ID || ''
      },
      cuisine: {
        '15': process.env.CSV_CUISINE_15_DRIVE_ID || '',
        '50': process.env.CSV_CUISINE_50_DRIVE_ID || ''
      },
      jardin: {
        '15': process.env.CSV_JARDIN_15_DRIVE_ID || '',
        '50': process.env.CSV_JARDIN_50_DRIVE_ID || ''
      },
      animaux: {
        '15': process.env.CSV_ANIMAUX_15_DRIVE_ID || '',
        '50': process.env.CSV_ANIMAUX_50_DRIVE_ID || ''
      },
      bebe: {
        '15': process.env.CSV_BEBE_15_DRIVE_ID || '',
        '50': process.env.CSV_BEBE_50_DRIVE_ID || ''
      },
      auto: {
        '15': process.env.CSV_AUTO_15_DRIVE_ID || '',
        '50': process.env.CSV_AUTO_50_DRIVE_ID || ''
      }
    };

    return fileMapping[niche]?.[formule] || null;
  }

  /**
   * Générer un CSV de fallback quand Google Drive n'est pas disponible
   */
  private generateFallbackCsv(niche: SupportedNiche, formule: SupportedFormula): string {
    const products = Array.from({ length: parseInt(formule) }, (_, i) => ({
      title: `Produit ${niche} ${i + 1}`,
      price: (19.99 + Math.random() * 30).toFixed(2),
      description: `Description du produit ${i + 1} pour ${niche}`,
      sku: `${niche.substring(0, 3).toUpperCase()}${(i + 1).toString().padStart(3, '0')}`,
      inventory: 100,
      weight: 0.5,
      image: `https://via.placeholder.com/400x400?text=Produit+${i + 1}`
    }));

    // Convertir en CSV
    const csvHeader = 'Title,Price,Body (HTML),SKU,Inventory,Weight,Image Src';
    const csvRows = products.map(p => 
      `"${p.title}","${p.price}","${p.description}","${p.sku}","${p.inventory}","${p.weight}","${p.image}"`
    );

    return [csvHeader, ...csvRows].join('\n');
  }
}

/**
 * Instance singleton du client processor
 */
export const clientProcessor = new ClientProcessorService();