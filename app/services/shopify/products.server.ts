/**
 * Service Products - Import via CSV et Bulk Operations
 * @module services/shopify/products
 */

import { parse } from 'csv-parse/sync';
import { ImportResult } from '../../utils/types.server';

export interface ProductImportOptions {
  csvContent: string;
  shopDomain: string;
  formule: '15' | '50';
  niche: string;
}


/**
 * Service d'import de produits avec GraphQL Bulk Operations
 */
export class ProductsService {
  private admin: any;
  private shopDomain: string;

  constructor(admin: any, shopDomain: string) {
    this.admin = admin;
    this.shopDomain = shopDomain;
  }

  /**
   * Importer des produits depuis un contenu CSV
   */
  async importProductsFromCSV(options: ProductImportOptions): Promise<ImportResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[${this.shopDomain}] 📦 Début import produits - ${options.formule} produits`);
      
      // Parser le CSV
      const products = this.parseCSV(options.csvContent);
      console.log(`[${this.shopDomain}] ✅ CSV parsé: ${products.length} produits`);

      if (products.length === 0) {
        return {
          success: false,
          message: 'Aucun produit trouvé dans le CSV',
          error: 'CSV vide ou format invalide'
        };
      }

      // Créer les produits via GraphQL
      const stats = await this.createProductsViaGraphQL(products);
      const duration = Date.now() - startTime;

      console.log(`[${this.shopDomain}] ✅ Import terminé en ${duration}ms`);
      console.log(`[${this.shopDomain}] 📊 Stats: ${stats.productsCreated} produits, ${stats.variantsCreated} variantes`);

      return {
        success: true,
        message: `Import réussi: ${stats.productsCreated} produits créés`,
        stats: {
          total: products.length,
          created: stats.productsCreated,
          failed: products.length - stats.productsCreated,
          duration
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[${this.shopDomain}] ❌ Erreur import produits:`, error);
      
      return {
        success: false,
        message: 'Échec de l\'import des produits',
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        stats: { total: 0, created: 0, failed: 0, duration }
      };
    }
  }

  /**
   * Parser le contenu CSV en objets produits
   */
  private parseCSV(csvContent: string): any[] {
    try {
      const records = parse(csvContent, {
        columns: true,
        skip_empty_lines: true,
        delimiter: ',',
        encoding: 'utf8'
      });

      return records.filter((record: any) => record.Title && record.Title.trim());
    } catch (error) {
      console.error('Erreur parsing CSV:', error);
      throw new Error('Format CSV invalide');
    }
  }

  /**
   * Créer les produits via GraphQL Bulk Operations
   */
  private async createProductsViaGraphQL(products: any[]): Promise<{
    productsCreated: number;
    variantsCreated: number;
    imagesAdded: number;
  }> {
    let productsCreated = 0;
    let variantsCreated = 0;
    let imagesAdded = 0;

    // Traiter les produits par batches pour éviter les timeouts
    const batchSize = 10;
    for (let i = 0; i < products.length; i += batchSize) {
      const batch = products.slice(i, i + batchSize);
      
      for (const productData of batch) {
        try {
          const result = await this.createSingleProduct(productData);
          if (result.success) {
            productsCreated++;
            variantsCreated += result.variantsCount || 0;
            imagesAdded += result.imagesCount || 0;
          }
        } catch (error) {
          console.error(`[${this.shopDomain}] ❌ Erreur produit "${productData.Title}":`, error);
          // Continue avec le produit suivant
        }
      }

      // Pause entre les batches
      if (i + batchSize < products.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return { productsCreated, variantsCreated, imagesAdded };
  }

  /**
   * Créer un seul produit via GraphQL
   */
  private async createSingleProduct(productData: any): Promise<{
    success: boolean;
    variantsCount?: number;
    imagesCount?: number;
  }> {
    const mutation = `
      mutation productCreate($input: ProductInput!) {
        productCreate(input: $input) {
          product {
            id
            handle
            title
            variants(first: 10) {
              edges {
                node {
                  id
                }
              }
            }
            images(first: 10) {
              edges {
                node {
                  id
                }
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

    const input = this.buildProductInput(productData);
    
    const response = await this.admin.graphql(mutation, {
      variables: { input }
    });

    const result = response.body.data.productCreate;
    
    if (result.userErrors && result.userErrors.length > 0) {
      throw new Error(`Erreur GraphQL: ${result.userErrors.map((e: any) => e.message).join(', ')}`);
    }

    if (!result.product) {
      throw new Error('Produit non créé - réponse GraphQL invalide');
    }

    return {
      success: true,
      variantsCount: result.product.variants.edges.length,
      imagesCount: result.product.images.edges.length
    };
  }

  /**
   * Construire l'input GraphQL à partir des données CSV
   */
  private buildProductInput(productData: any) {
    return {
      title: productData.Title || 'Produit sans titre',
      bodyHtml: productData['Body (HTML)'] || productData.Description || '',
      vendor: productData.Vendor || 'Lance ton E-com',
      productType: productData['Product Type'] || 'Général',
      tags: this.buildTags(productData),
      variants: this.buildVariants(productData),
      images: this.buildImages(productData),
      seo: {
        title: productData['SEO Title'] || productData.Title,
        description: productData['SEO Description'] || productData.Description
      },
      status: 'ACTIVE'
    };
  }

  /**
   * Construire les tags du produit
   */
  private buildTags(productData: any): string[] {
    const tags = [];
    
    if (productData.Tags) {
      tags.push(...productData.Tags.split(',').map((tag: string) => tag.trim()));
    }
    
    // Ajouter des tags par défaut
    tags.push('LTE', 'Import Auto');
    
    return [...new Set(tags)]; // Supprimer les doublons
  }

  /**
   * Construire les variantes du produit
   */
  private buildVariants(productData: any) {
    return [{
      price: productData.Price || '29.99',
      compareAtPrice: productData['Compare At Price'] || undefined,
      sku: productData.SKU || undefined,
      inventoryQuantity: parseInt(productData.Inventory) || 100,
      inventoryManagement: 'SHOPIFY',
      inventoryPolicy: 'DENY',
      weight: parseFloat(productData.Weight) || 0.5,
      weightUnit: 'KILOGRAMS',
      requiresShipping: true,
      taxable: true
    }];
  }

  /**
   * Construire les images du produit
   */
  private buildImages(productData: any) {
    const images = [];
    
    // Supporter plusieurs colonnes d'images
    for (let i = 1; i <= 5; i++) {
      const imageUrl = productData[`Image ${i === 1 ? 'Src' : i + ' Src'}`];
      if (imageUrl && imageUrl.startsWith('http')) {
        images.push({
          src: imageUrl,
          altText: productData.Title
        });
      }
    }
    
    return images;
  }

}

/**
 * Factory pour créer une instance du service Products
 */
export function createProductsService(admin: any, shopDomain: string) {
  return new ProductsService(admin, shopDomain);
}