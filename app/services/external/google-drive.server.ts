/**
 * Service Google Drive - Récupération de fichiers depuis Google Drive
 * @module services/external/google-drive
 */

export interface GoogleDriveConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  apiKey?: string;
  webServiceUrl?: string;
  timeout?: number;
}

export interface FileData {
  id: string;
  name: string;
  content: string;
  size: number;
  mimeType: string;
  extension: string;
  downloadUrl?: string;
}

export interface DriveFileResult {
  success: boolean;
  data?: FileData;
  error?: string;
  duration?: number;
}

/**
 * Service de récupération de fichiers depuis Google Drive
 */
export class GoogleDriveService {
  private config: GoogleDriveConfig;

  constructor(config: GoogleDriveConfig) {
    this.config = config;
  }

  /**
   * Récupérer un fichier depuis Google Drive par son ID
   */
  async getFile(fileId: string, includeContent: boolean = true): Promise<DriveFileResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[GoogleDrive] Récupération fichier: ${fileId}`);
      
      // Si on a un WebService configuré, l'utiliser
      if (this.config.webServiceUrl && this.config.apiKey) {
        return await this.getFileViaWebService(fileId, includeContent);
      }
      
      // Sinon utiliser l'API Google Drive directe
      return await this.getFileViaApi(fileId, includeContent);
      
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[GoogleDrive] Erreur récupération fichier ${fileId}:`, error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        duration
      };
    }
  }

  /**
   * Récupérer un fichier via WebService AppScript (méthode préférée)
   */
  private async getFileViaWebService(fileId: string, includeContent: boolean): Promise<DriveFileResult> {
    const startTime = Date.now();
    
    try {
      const url = new URL(this.config.webServiceUrl!);
      url.searchParams.set('action', 'getFile');
      url.searchParams.set('id', fileId);
      url.searchParams.set('apiKey', this.config.apiKey!);
      
      if (!includeContent) {
        url.searchParams.set('contentOnly', 'false');
      }

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        },
        signal: AbortSignal.timeout(this.config.timeout || 120000) // 2 minutes
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType?.includes('application/json')) {
        throw new Error(`Réponse non-JSON reçue: ${contentType}`);
      }

      const result = await response.json();
      
      if (!result.success) {
        throw new Error(result.error || 'Erreur WebService inconnue');
      }

      const duration = Date.now() - startTime;
      
      return {
        success: true,
        data: {
          id: fileId,
          name: result.data.name,
          content: result.data.content || '',
          size: result.data.size || 0,
          mimeType: result.data.mimeType || 'application/octet-stream',
          extension: result.data.name.split('.').pop()?.toLowerCase() || '',
          downloadUrl: result.data.downloadUrl
        },
        duration
      };

    } catch (error) {
      throw new Error(`WebService error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Récupérer un fichier via l'API Google Drive directe
   */
  private async getFileViaApi(fileId: string, includeContent: boolean): Promise<DriveFileResult> {
    const startTime = Date.now();
    
    try {
      // Obtenir un token d'accès
      const accessToken = await this.getAccessToken();
      
      // Récupérer les métadonnées du fichier
      const metadataResponse = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,size,mimeType`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`
          }
        }
      );

      if (!metadataResponse.ok) {
        throw new Error(`API Drive error: ${metadataResponse.status}`);
      }

      const metadata = await metadataResponse.json();
      
      let content = '';
      
      if (includeContent) {
        // Récupérer le contenu du fichier
        const contentResponse = await fetch(
          `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
          {
            headers: {
              'Authorization': `Bearer ${accessToken}`
            }
          }
        );

        if (!contentResponse.ok) {
          throw new Error(`Erreur téléchargement contenu: ${contentResponse.status}`);
        }

        content = await contentResponse.text();
      }

      const duration = Date.now() - startTime;
      
      return {
        success: true,
        data: {
          id: fileId,
          name: metadata.name,
          content,
          size: parseInt(metadata.size) || 0,
          mimeType: metadata.mimeType,
          extension: metadata.name.split('.').pop()?.toLowerCase() || '',
          downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`
        },
        duration
      };

    } catch (error) {
      throw new Error(`API Drive error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Obtenir un token d'accès via refresh token
   */
  private async getAccessToken(): Promise<string> {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: this.config.refreshToken,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret
      })
    });

    if (!response.ok) {
      throw new Error(`OAuth error: ${response.status}`);
    }

    const data = await response.json();
    
    if (!data.access_token) {
      throw new Error('Token d\'accès non reçu');
    }

    return data.access_token;
  }

  /**
   * Récupérer plusieurs fichiers en parallèle
   */
  async getFiles(fileIds: string[], includeContent: boolean = true): Promise<Map<string, DriveFileResult>> {
    console.log(`[GoogleDrive] Récupération batch de ${fileIds.length} fichiers`);
    
    const results = new Map<string, DriveFileResult>();
    
    // Traiter par batches pour éviter de surcharger l'API
    const batchSize = 5;
    for (let i = 0; i < fileIds.length; i += batchSize) {
      const batch = fileIds.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (fileId) => {
        const result = await this.getFile(fileId, includeContent);
        return { fileId, result };
      });
      
      const batchResults = await Promise.all(batchPromises);
      
      for (const { fileId, result } of batchResults) {
        results.set(fileId, result);
      }
      
      // Pause entre les batches
      if (i + batchSize < fileIds.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    
    return results;
  }

  /**
   * Vérifier la configuration du service
   */
  isConfigured(): boolean {
    return !!(
      (this.config.webServiceUrl && this.config.apiKey) ||
      (this.config.clientId && this.config.clientSecret && this.config.refreshToken)
    );
  }

  /**
   * Tester la connexion au service
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      if (!this.isConfigured()) {
        return {
          success: false,
          message: 'Configuration manquante'
        };
      }

      // Tenter de récupérer un fichier test (sans contenu)
      const testFileId = '1test'; // ID fictif pour tester la connectivité
      const result = await this.getFile(testFileId, false);
      
      // On s'attend à une erreur (fichier inexistant), mais pas d'erreur de connexion
      if (result.error && !result.error.includes('not found') && !result.error.includes('404')) {
        return {
          success: false,
          message: `Erreur de connexion: ${result.error}`
        };
      }
      
      return {
        success: true,
        message: 'Connexion Google Drive OK'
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
 * Factory pour créer une instance du service Google Drive
 */
export function createGoogleDriveService(): GoogleDriveService {
  const config: GoogleDriveConfig = {
    clientId: process.env.GOOGLE_DRIVE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_DRIVE_CLIENT_SECRET || '',
    refreshToken: process.env.GOOGLE_DRIVE_REFRESH_TOKEN || '',
    apiKey: process.env.GOOGLE_DRIVE_API_KEY || '',
    webServiceUrl: process.env.GOOGLE_DRIVE_WEB_SERVICE_URL || '',
    timeout: 120000 // 2 minutes
  };

  return new GoogleDriveService(config);
}