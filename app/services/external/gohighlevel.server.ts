/**
 * Service GoHighLevel - Notifications et webhooks
 * @module services/external/gohighlevel
 */

import { createLogger } from '../../utils/logger.server';

export interface GhlConfig {
  apiKey: string;
  locationId: string;
  baseUrl?: string;
}

export interface GhlNotificationData {
  installationId: string;
  status: 'success' | 'failed' | 'in_progress';
  shop: string;
  client: {
    nom: string;
    prenom: string;
    email: string;
    niche: string;
    formule: string;
  };
  installation?: {
    totalTime: number;
    moduleCount: number;
    successfulModules: number;
    failedModules: number;
    successRate: string;
    errors: string[];
  };
  shopUrls?: {
    storefront: string;
    admin: string;
  };
  timestamp: string;
}

export interface GhlResult {
  success: boolean;
  message?: string;
  error?: string;
  duration?: number;
}

/**
 * Service GoHighLevel pour notifications externes
 */
export class GoHighLevelService {
  private config: GhlConfig;
  private logger = createLogger('GoHighLevel');

  constructor(config: GhlConfig) {
    this.config = config;
  }

  /**
   * Envoyer une notification d'installation
   */
  async sendInstallationNotification(data: GhlNotificationData): Promise<GhlResult> {
    const startTime = Date.now();
    
    try {
      this.logger.info(`Envoi notification installation: ${data.installationId}`);
      
      // Préparer le payload pour GoHighLevel
      const payload = this.buildNotificationPayload(data);
      
      // Envoyer via l'API GoHighLevel
      const result = await this.sendToGhl(payload);
      
      const duration = Date.now() - startTime;
      
      return {
        success: result.success,
        message: result.success ? 'Notification envoyée avec succès' : result.error,
        error: result.success ? undefined : result.error,
        duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`Erreur notification:`, error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        duration
      };
    }
  }

  /**
   * Construire le payload de notification pour GHL
   */
  private buildNotificationPayload(data: GhlNotificationData) {
    const basePayload = {
      locationId: this.config.locationId,
      source: 'shopify_lte_app',
      timestamp: data.timestamp,
      installation: {
        id: data.installationId,
        status: data.status,
        shop: data.shop
      },
      client: data.client
    };

    // Ajouter les détails d'installation si disponibles
    if (data.installation) {
      return {
        ...basePayload,
        installation: {
          ...basePayload.installation,
          details: data.installation,
          urls: data.shopUrls
        }
      };
    }

    return basePayload;
  }

  /**
   * Envoyer les données à GoHighLevel
   */
  private async sendToGhl(payload: any): Promise<{ success: boolean; error?: string }> {
    const baseUrl = this.config.baseUrl || 'https://rest.gohighlevel.com/v1';
    
    try {
      // Endpoint pour les webhooks/notifications GoHighLevel
      const response = await fetch(`${baseUrl}/webhooks/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`GHL API error ${response.status}: ${errorText}`);
      }

      const result = await response.json();
      
      return {
        success: true
      };

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur API GHL'
      };
    }
  }

  /**
   * Vérifier la configuration du service
   */
  isConfigured(): boolean {
    return !!(this.config.apiKey && this.config.locationId);
  }

}

/**
 * Factory pour créer une instance du service GoHighLevel
 */
export function createGoHighLevelService(): GoHighLevelService {
  const config: GhlConfig = {
    apiKey: process.env.GHL_API_KEY || '',
    locationId: process.env.GHL_LOCATION_ID || '',
    baseUrl: process.env.GHL_BASE_URL || 'https://rest.gohighlevel.com/v1'
  };

  return new GoHighLevelService(config);
}