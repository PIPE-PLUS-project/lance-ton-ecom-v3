/**
 * Service GoHighLevel - Notifications et webhooks
 * @module services/external/gohighlevel
 */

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

  constructor(config: GhlConfig) {
    this.config = config;
  }

  /**
   * Envoyer une notification d'installation
   */
  async sendInstallationNotification(data: GhlNotificationData): Promise<GhlResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[GHL] Envoi notification installation: ${data.installationId}`);
      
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
      console.error(`[GHL] Erreur notification:`, error);
      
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
   * Créer ou mettre à jour un contact dans GHL
   */
  async createOrUpdateContact(clientData: GhlNotificationData['client'], shopDomain: string): Promise<GhlResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[GHL] Création/MAJ contact: ${clientData.email}`);
      
      const contactPayload = {
        firstName: clientData.prenom,
        lastName: clientData.nom,
        email: clientData.email,
        source: 'shopify_lte_app',
        tags: [
          'LTE',
          `Niche-${clientData.niche}`,
          `Formule-${clientData.formule}`,
          `Shop-${shopDomain.replace('.myshopify.com', '')}`
        ],
        customFields: {
          niche: clientData.niche,
          formule: clientData.formule,
          shopDomain: shopDomain,
          lastInstallation: new Date().toISOString()
        }
      };

      const baseUrl = this.config.baseUrl || 'https://rest.gohighlevel.com/v1';
      
      const response = await fetch(`${baseUrl}/contacts/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(contactPayload)
      });

      const duration = Date.now() - startTime;

      if (!response.ok) {
        const errorText = await response.text();
        return {
          success: false,
          error: `GHL Contact API error ${response.status}: ${errorText}`,
          duration
        };
      }

      return {
        success: true,
        message: 'Contact créé/mis à jour avec succès',
        duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[GHL] Erreur contact:`, error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur contact inconnue',
        duration
      };
    }
  }

  /**
   * Déclencher un workflow dans GHL
   */
  async triggerWorkflow(workflowId: string, contactEmail: string, additionalData?: any): Promise<GhlResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[GHL] Déclenchement workflow ${workflowId} pour ${contactEmail}`);
      
      const workflowPayload = {
        email: contactEmail,
        eventData: additionalData || {}
      };

      const baseUrl = this.config.baseUrl || 'https://rest.gohighlevel.com/v1';
      
      const response = await fetch(`${baseUrl}/workflows/${workflowId}/trigger`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(workflowPayload)
      });

      const duration = Date.now() - startTime;

      if (!response.ok) {
        const errorText = await response.text();
        return {
          success: false,
          error: `GHL Workflow API error ${response.status}: ${errorText}`,
          duration
        };
      }

      return {
        success: true,
        message: 'Workflow déclenché avec succès',
        duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[GHL] Erreur workflow:`, error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur workflow inconnue',
        duration
      };
    }
  }

  /**
   * Vérifier la configuration du service
   */
  isConfigured(): boolean {
    return !!(this.config.apiKey && this.config.locationId);
  }

  /**
   * Tester la connexion à GoHighLevel
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      if (!this.isConfigured()) {
        return {
          success: false,
          message: 'Configuration GoHighLevel manquante (API Key ou Location ID)'
        };
      }

      const baseUrl = this.config.baseUrl || 'https://rest.gohighlevel.com/v1';
      
      // Test avec l'endpoint locations pour vérifier la connectivité
      const response = await fetch(`${baseUrl}/locations/${this.config.locationId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.status === 401) {
        return {
          success: false,
          message: 'API Key GoHighLevel invalide'
        };
      }

      if (response.status === 404) {
        return {
          success: false,
          message: 'Location ID GoHighLevel introuvable'
        };
      }

      if (!response.ok) {
        return {
          success: false,
          message: `Erreur GoHighLevel: ${response.status}`
        };
      }

      return {
        success: true,
        message: 'Connexion GoHighLevel OK'
      };

    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Erreur de test inconnue'
      };
    }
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