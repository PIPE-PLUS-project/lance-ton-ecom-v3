/**
 * Service OpenAI - Génération de contenu avec IA
 * @module services/external/openai
 */

// Importation dynamique d'OpenAI (optionnelle)
type OpenAI = any;

export interface OpenAIConfig {
  apiKey: string;
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

export interface ContentGenerationOptions {
  type: 'product_description' | 'collection_description' | 'page_content' | 'seo_meta';
  context: {
    title: string;
    niche: string;
    keywords?: string[];
    tone?: 'professional' | 'casual' | 'friendly' | 'luxury';
  };
  maxLength?: number;
}

export interface GenerationResult {
  success: boolean;
  content?: string;
  error?: string;
  duration?: number;
  tokensUsed?: number;
}

/**
 * Service OpenAI pour génération de contenu automatique
 */
export class OpenAIService {
  private config: OpenAIConfig;
  private openai: OpenAI | null = null;

  constructor(config: OpenAIConfig) {
    this.config = config;
  }

  /**
   * Initialiser le client OpenAI (chargement dynamique)
   */
  private async initOpenAI(): Promise<void> {
    if (this.openai) return;

    try {
      // Import dynamique d'OpenAI pour éviter les erreurs si pas installé
      const { default: OpenAI } = await import('openai');
      
      this.openai = new OpenAI({
        apiKey: this.config.apiKey
      });
    } catch (error) {
      throw new Error('OpenAI package non installé. Installer avec: npm install openai');
    }
  }

  /**
   * Générer du contenu avec OpenAI
   */
  async generateContent(options: ContentGenerationOptions): Promise<GenerationResult> {
    const startTime = Date.now();

    try {
      if (!this.isConfigured()) {
        throw new Error('Configuration OpenAI manquante');
      }

      await this.initOpenAI();
      
      console.log(`[OpenAI] Génération ${options.type} pour: ${options.context.title}`);
      
      const prompt = this.buildPrompt(options);
      
      const response = await this.openai.chat.completions.create({
        model: this.config.model || 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: this.getSystemMessage(options.type, options.context.niche)
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: options.maxLength || this.config.maxTokens || 300,
        temperature: this.config.temperature || 0.7,
        stream: false
      });

      const content = response.choices[0]?.message?.content?.trim();
      
      if (!content) {
        throw new Error('Aucun contenu généré par OpenAI');
      }

      const duration = Date.now() - startTime;
      
      return {
        success: true,
        content,
        duration,
        tokensUsed: response.usage?.total_tokens
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[OpenAI] Erreur génération:`, error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur génération inconnue',
        duration
      };
    }
  }

  /**
   * Construire le prompt selon le type de contenu
   */
  private buildPrompt(options: ContentGenerationOptions): string {
    const { type, context } = options;
    
    switch (type) {
      case 'product_description':
        return `Écris une description de produit attrayante pour "${context.title}" dans le domaine ${context.niche}.
Ton: ${context.tone || 'professionnel et engageant'}
Mots-clés à inclure: ${context.keywords?.join(', ') || 'qualité, livraison rapide'}
Longueur: ${options.maxLength || 200} caractères maximum
Format: Description directe sans titre, focus sur les bénéfices client.`;

      case 'collection_description':
        return `Écris une description de collection e-commerce pour "${context.title}" dans le domaine ${context.niche}.
Ton: ${context.tone || 'professionnel et engageant'}
Objectif: Inciter à explorer les produits de cette collection
Longueur: ${options.maxLength || 150} caractères maximum
Format: Description courte et percutante.`;

      case 'page_content':
        return `Écris le contenu d'une page web pour "${context.title}" dans le contexte d'une boutique ${context.niche}.
Ton: ${context.tone || 'professionnel et confiant'}
Structure: Introduction + points clés + conclusion
Longueur: ${options.maxLength || 500} caractères maximum
Format: HTML simple avec <p>, <h2>, <ul> si nécessaire.`;

      case 'seo_meta':
        return `Génère une meta description SEO pour "${context.title}" - boutique ${context.niche}.
Mots-clés: ${context.keywords?.join(', ') || context.niche}
Contraintes: 155 caractères maximum, inciter au clic, inclure un appel à l'action
Format: Meta description uniquement, sans guillemets.`;

      default:
        return `Génère du contenu pour "${context.title}" dans le domaine ${context.niche}.`;
    }
  }

  /**
   * Message système selon le type de contenu
   */
  private getSystemMessage(type: string, niche: string): string {
    const baseMessage = `Tu es un expert en rédaction e-commerce spécialisé dans ${niche}. 
Tu écris en français, de manière claire et convaincante pour des clients français.
Focus sur les bénéfices client et l'incitation à l'achat.`;

    switch (type) {
      case 'product_description':
        return `${baseMessage} Tu écris des descriptions produit qui convertissent, en mettant en avant la qualité, l'utilité et la satisfaction client.`;
      
      case 'collection_description':
        return `${baseMessage} Tu écris des descriptions de collections qui donnent envie d'explorer et découvrir les produits.`;
      
      case 'page_content':
        return `${baseMessage} Tu écris des pages web informatives qui rassurent et inspirent confiance aux visiteurs.`;
      
      case 'seo_meta':
        return `${baseMessage} Tu écris des meta descriptions SEO optimisées qui apparaissent dans Google et incitent au clic.`;
      
      default:
        return baseMessage;
    }
  }

  /**
   * Générer plusieurs contenus en batch
   */
  async generateBatch(requests: ContentGenerationOptions[]): Promise<Map<string, GenerationResult>> {
    console.log(`[OpenAI] Génération batch de ${requests.length} contenus`);
    
    const results = new Map<string, GenerationResult>();
    
    // Traiter séquentiellement pour éviter les rate limits
    for (const request of requests) {
      const key = `${request.type}_${request.context.title}`;
      
      try {
        const result = await this.generateContent(request);
        results.set(key, result);
        
        // Pause pour éviter les rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        results.set(key, {
          success: false,
          error: error instanceof Error ? error.message : 'Erreur batch inconnue'
        });
      }
    }
    
    return results;
  }

  /**
   * Optimiser du contenu existant
   */
  async optimizeContent(originalContent: string, context: ContentGenerationOptions['context']): Promise<GenerationResult> {
    return await this.generateContent({
      type: 'product_description', // Type par défaut
      context: {
        ...context,
        title: `Optimisation: ${context.title}`
      }
    });
  }

  /**
   * Vérifier la configuration du service
   */
  isConfigured(): boolean {
    return !!this.config.apiKey;
  }

  /**
   * Tester la connexion à OpenAI
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      if (!this.isConfigured()) {
        return {
          success: false,
          message: 'API Key OpenAI manquante'
        };
      }

      await this.initOpenAI();
      
      // Test simple avec une génération courte
      const testResult = await this.generateContent({
        type: 'product_description',
        context: {
          title: 'Test de connexion',
          niche: 'Test'
        },
        maxLength: 50
      });

      if (testResult.success) {
        return {
          success: true,
          message: `Connexion OpenAI OK (${testResult.tokensUsed || 0} tokens utilisés)`
        };
      } else {
        return {
          success: false,
          message: testResult.error || 'Erreur test OpenAI'
        };
      }

    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Erreur de test inconnue'
      };
    }
  }
}

/**
 * Factory pour créer une instance du service OpenAI
 */
export function createOpenAIService(): OpenAIService {
  const config: OpenAIConfig = {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS || '300'),
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE || '0.7')
  };

  return new OpenAIService(config);
}