/**
 * Service Collections - Création de collections manuelles et automatiques
 * @module services/shopify/collections
 */

export interface CollectionCreateOptions {
  title: string;
  description?: string;
  handle?: string;
  isAutomatic?: boolean;
  rules?: CollectionRule[];
  image?: string;
}

export interface CollectionRule {
  column: string;
  relation: string;
  condition: string;
}

export interface CollectionsImportResult {
  success: boolean;
  message: string;
  stats?: {
    collectionsCreated: number;
    productsAdded: number;
    duration: number;
  };
  error?: string;
}

/**
 * Service de gestion des collections Shopify
 */
export class CollectionsService {
  private admin: any;
  private shopDomain: string;

  constructor(admin: any, shopDomain: string) {
    this.admin = admin;
    this.shopDomain = shopDomain;
  }

  /**
   * Créer les collections de base pour une niche
   */
  async createBasicCollections(niche: string): Promise<CollectionsImportResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[${this.shopDomain}] 📁 Création collections pour ${niche}`);
      
      const collections = this.getBasicCollectionsForNiche(niche);
      let collectionsCreated = 0;
      let productsAdded = 0;

      for (const collection of collections) {
        try {
          const result = await this.createCollection(collection);
          if (result.success) {
            collectionsCreated++;
            productsAdded += result.productsCount || 0;
            console.log(`[${this.shopDomain}] ✅ Collection créée: ${collection.title}`);
          }
        } catch (error) {
          console.error(`[${this.shopDomain}] ❌ Erreur collection "${collection.title}":`, error);
        }
      }

      const duration = Date.now() - startTime;
      
      return {
        success: collectionsCreated > 0,
        message: `${collectionsCreated} collections créées`,
        stats: {
          collectionsCreated,
          productsAdded,
          duration
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[${this.shopDomain}] ❌ Erreur création collections:`, error);
      
      return {
        success: false,
        message: 'Échec de la création des collections',
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        stats: { collectionsCreated: 0, productsAdded: 0, duration }
      };
    }
  }

  /**
   * Créer une collection via GraphQL
   */
  async createCollection(options: CollectionCreateOptions): Promise<{
    success: boolean;
    productsCount?: number;
    collectionId?: string;
  }> {
    const mutation = options.isAutomatic 
      ? this.getSmartCollectionMutation()
      : this.getManualCollectionMutation();

    const input = options.isAutomatic 
      ? this.buildSmartCollectionInput(options)
      : this.buildManualCollectionInput(options);

    const response = await this.admin.graphql(mutation, {
      variables: { input }
    });

    const result = options.isAutomatic 
      ? response.body.data.collectionCreate
      : response.body.data.collectionCreate;
    
    if (result.userErrors && result.userErrors.length > 0) {
      throw new Error(`Erreur GraphQL: ${result.userErrors.map((e: any) => e.message).join(', ')}`);
    }

    if (!result.collection) {
      throw new Error('Collection non créée - réponse GraphQL invalide');
    }

    return {
      success: true,
      collectionId: result.collection.id,
      productsCount: 0 // À calculer si nécessaire
    };
  }

  /**
   * Obtenir les collections de base pour une niche
   */
  private getBasicCollectionsForNiche(niche: string): CollectionCreateOptions[] {
    const baseCollections: CollectionCreateOptions[] = [
      // Collection "Tous les produits" (automatique)
      {
        title: `Tous les produits ${niche}`,
        description: `Découvrez tous nos produits ${niche.toLowerCase()}`,
        handle: `tous-${niche.toLowerCase().replace(/\s+/g, '-')}`,
        isAutomatic: true,
        rules: [
          {
            column: 'tag',
            relation: 'equals',
            condition: 'LTE'
          }
        ]
      },
      // Collection "Nouveautés" (automatique)
      {
        title: 'Nouveautés',
        description: 'Nos dernières arrivées',
        handle: 'nouveautes',
        isAutomatic: true,
        rules: [
          {
            column: 'created_at',
            relation: 'greater_than',
            condition: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() // 30 jours
          }
        ]
      },
      // Collection "Meilleures ventes" (manuelle - sera peuplée plus tard)
      {
        title: 'Meilleures ventes',
        description: 'Nos produits les plus populaires',
        handle: 'meilleures-ventes',
        isAutomatic: false
      }
    ];

    // Ajouter des collections spécifiques selon la niche
    switch (niche.toUpperCase()) {
      case 'BEAUTÉ':
        baseCollections.push(
          {
            title: 'Soins visage',
            description: 'Prendre soin de votre visage',
            handle: 'soins-visage',
            isAutomatic: true,
            rules: [{ column: 'tag', relation: 'equals', condition: 'visage' }]
          },
          {
            title: 'Maquillage',
            description: 'Se mettre en beauté',
            handle: 'maquillage',
            isAutomatic: true,
            rules: [{ column: 'tag', relation: 'equals', condition: 'maquillage' }]
          }
        );
        break;

      case 'ACCESSOIRES VOITURE':
        baseCollections.push(
          {
            title: 'Intérieur',
            description: 'Accessoires pour l\'intérieur de votre véhicule',
            handle: 'interieur',
            isAutomatic: true,
            rules: [{ column: 'tag', relation: 'equals', condition: 'intérieur' }]
          },
          {
            title: 'Extérieur',
            description: 'Accessoires pour l\'extérieur de votre véhicule',
            handle: 'exterieur',
            isAutomatic: true,
            rules: [{ column: 'tag', relation: 'equals', condition: 'extérieur' }]
          }
        );
        break;

      case 'ANIMAUX':
        baseCollections.push(
          {
            title: 'Chiens',
            description: 'Accessoires pour vos chiens',
            handle: 'chiens',
            isAutomatic: true,
            rules: [{ column: 'tag', relation: 'equals', condition: 'chien' }]
          },
          {
            title: 'Chats',
            description: 'Accessoires pour vos chats',
            handle: 'chats',
            isAutomatic: true,
            rules: [{ column: 'tag', relation: 'equals', condition: 'chat' }]
          }
        );
        break;

      default:
        // Collections génériques pour les autres niches
        break;
    }

    return baseCollections;
  }

  /**
   * Mutation GraphQL pour collection automatique (Smart Collection)
   */
  private getSmartCollectionMutation(): string {
    return `
      mutation collectionCreate($input: CollectionInput!) {
        collectionCreate(input: $input) {
          collection {
            id
            handle
            title
            ruleSet {
              rules {
                column
                relation
                condition
              }
            }
          }
          userErrors {
            field
            message
          }
        }
      }
    `;
  }

  /**
   * Mutation GraphQL pour collection manuelle
   */
  private getManualCollectionMutation(): string {
    return `
      mutation collectionCreate($input: CollectionInput!) {
        collectionCreate(input: $input) {
          collection {
            id
            handle
            title
          }
          userErrors {
            field
            message
          }
        }
      }
    `;
  }

  /**
   * Construire l'input pour collection automatique
   */
  private buildSmartCollectionInput(options: CollectionCreateOptions) {
    return {
      title: options.title,
      descriptionHtml: options.description || '',
      handle: options.handle,
      ruleSet: {
        rules: options.rules?.map(rule => ({
          column: rule.column.toUpperCase(),
          relation: rule.relation.toUpperCase(),
          condition: rule.condition
        })) || [],
        appliedDisjunctively: false // AND logic between rules
      },
      templateSuffix: null,
      sortOrder: 'BEST_SELLING'
    };
  }

  /**
   * Construire l'input pour collection manuelle
   */
  private buildManualCollectionInput(options: CollectionCreateOptions) {
    return {
      title: options.title,
      descriptionHtml: options.description || '',
      handle: options.handle,
      templateSuffix: null,
      sortOrder: 'MANUAL'
    };
  }

  /**
   * Ajouter des produits à une collection manuelle
   */
  async addProductsToCollection(collectionId: string, productIds: string[]): Promise<boolean> {
    const mutation = `
      mutation collectionAddProducts($id: ID!, $productIds: [ID!]!) {
        collectionAddProducts(id: $id, productIds: $productIds) {
          collection {
            id
            productsCount
          }
          userErrors {
            field
            message
          }
        }
      }
    `;

    try {
      const response = await this.admin.graphql(mutation, {
        variables: {
          id: collectionId,
          productIds
        }
      });

      const result = response.body.data.collectionAddProducts;
      
      if (result.userErrors && result.userErrors.length > 0) {
        console.error('Erreur ajout produits:', result.userErrors);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Erreur GraphQL ajout produits:', error);
      return false;
    }
  }

  /**
   * Obtenir les statistiques des collections
   */
  async getCollectionStats(): Promise<{
    totalCollections: number;
    smartCollections: number;
    manualCollections: number;
  }> {
    const query = `
      query {
        collections(first: 100) {
          edges {
            node {
              id
              ruleSet {
                rules {
                  column
                }
              }
            }
          }
        }
      }
    `;

    try {
      const response = await this.admin.graphql(query);
      const collections = response.body.data.collections.edges;
      
      const totalCollections = collections.length;
      const smartCollections = collections.filter((c: any) => 
        c.node.ruleSet && c.node.ruleSet.rules.length > 0
      ).length;
      const manualCollections = totalCollections - smartCollections;

      return {
        totalCollections,
        smartCollections,
        manualCollections
      };
    } catch (error) {
      console.error('Erreur récupération stats collections:', error);
      return {
        totalCollections: 0,
        smartCollections: 0,
        manualCollections: 0
      };
    }
  }
}

/**
 * Factory pour créer une instance du service Collections
 */
export function createCollectionsService(admin: any, shopDomain: string) {
  return new CollectionsService(admin, shopDomain);
}