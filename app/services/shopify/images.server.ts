/**
 * Service Images - Upload et gestion des images de produits
 * @module services/shopify/images
 */

export interface ImageUploadOptions {
  productId: string;
  imageUrls: string[];
  altTexts?: string[];
}

export interface ImageUploadResult {
  success: boolean;
  message: string;
  stats?: {
    imagesUploaded: number;
    imagesSkipped: number;
    duration: number;
  };
  error?: string;
}

export interface BatchImageUploadOptions {
  productImages: Map<string, string[]>; // productId -> imageUrls
}

/**
 * Service de gestion des images Shopify
 */
export class ImagesService {
  private admin: any;
  private shopDomain: string;

  constructor(admin: any, shopDomain: string) {
    this.admin = admin;
    this.shopDomain = shopDomain;
  }

  /**
   * Uploader des images pour un produit
   */
  async uploadImagesForProduct(options: ImageUploadOptions): Promise<ImageUploadResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[${this.shopDomain}] 🖼️ Upload images pour produit ${options.productId}`);
      
      let imagesUploaded = 0;
      let imagesSkipped = 0;

      for (let i = 0; i < options.imageUrls.length; i++) {
        const imageUrl = options.imageUrls[i];
        const altText = options.altTexts?.[i] || `Image ${i + 1}`;

        try {
          // Vérifier que l'URL est valide
          if (!this.isValidImageUrl(imageUrl)) {
            console.warn(`[${this.shopDomain}] ⚠️ URL invalide ignorée: ${imageUrl}`);
            imagesSkipped++;
            continue;
          }

          await this.uploadSingleImage(options.productId, imageUrl, altText);
          imagesUploaded++;
          
          // Pause pour éviter les rate limits
          await new Promise(resolve => setTimeout(resolve, 500));
          
        } catch (error) {
          console.error(`[${this.shopDomain}] ❌ Erreur upload image ${imageUrl}:`, error);
          imagesSkipped++;
        }
      }

      const duration = Date.now() - startTime;
      
      return {
        success: imagesUploaded > 0,
        message: `${imagesUploaded} images uploadées${imagesSkipped > 0 ? `, ${imagesSkipped} ignorées` : ''}`,
        stats: {
          imagesUploaded,
          imagesSkipped,
          duration
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[${this.shopDomain}] ❌ Erreur upload images:`, error);
      
      return {
        success: false,
        message: 'Échec de l\'upload des images',
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        stats: { imagesUploaded: 0, imagesSkipped: 0, duration }
      };
    }
  }

  /**
   * Upload d'images en batch pour plusieurs produits
   */
  async uploadImagesBatch(options: BatchImageUploadOptions): Promise<ImageUploadResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[${this.shopDomain}] 🖼️ Upload batch pour ${options.productImages.size} produits`);
      
      let totalImagesUploaded = 0;
      let totalImagesSkipped = 0;

      for (const [productId, imageUrls] of options.productImages.entries()) {
        try {
          const result = await this.uploadImagesForProduct({
            productId,
            imageUrls
          });

          if (result.stats) {
            totalImagesUploaded += result.stats.imagesUploaded;
            totalImagesSkipped += result.stats.imagesSkipped;
          }

          // Pause entre les produits
          await new Promise(resolve => setTimeout(resolve, 1000));

        } catch (error) {
          console.error(`[${this.shopDomain}] ❌ Erreur batch produit ${productId}:`, error);
          totalImagesSkipped += imageUrls.length;
        }
      }

      const duration = Date.now() - startTime;
      
      return {
        success: totalImagesUploaded > 0,
        message: `Batch terminé: ${totalImagesUploaded} images uploadées`,
        stats: {
          imagesUploaded: totalImagesUploaded,
          imagesSkipped: totalImagesSkipped,
          duration
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[${this.shopDomain}] ❌ Erreur upload batch:`, error);
      
      return {
        success: false,
        message: 'Échec de l\'upload batch',
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        stats: { imagesUploaded: 0, imagesSkipped: 0, duration }
      };
    }
  }

  /**
   * Uploader une seule image via GraphQL
   */
  private async uploadSingleImage(productId: string, imageUrl: string, altText: string): Promise<void> {
    const mutation = `
      mutation productCreateMedia($productId: ID!, $media: [CreateMediaInput!]!) {
        productCreateMedia(productId: $productId, media: $media) {
          media {
            id
            mediaContentType
            status
          }
          mediaUserErrors {
            field
            message
          }
          product {
            id
          }
        }
      }
    `;

    const media = {
      originalSource: imageUrl,
      alt: altText,
      mediaContentType: 'IMAGE'
    };

    const response = await this.admin.graphql(mutation, {
      variables: {
        productId,
        media: [media]
      }
    });

    const result = response.body.data.productCreateMedia;
    
    if (result.mediaUserErrors && result.mediaUserErrors.length > 0) {
      throw new Error(`Erreur GraphQL: ${result.mediaUserErrors.map((e: any) => e.message).join(', ')}`);
    }

    if (!result.media || result.media.length === 0) {
      throw new Error('Image non uploadée - réponse GraphQL invalide');
    }

    // Vérifier le statut de l'upload
    const uploadedMedia = result.media[0];
    if (uploadedMedia.status === 'FAILED') {
      throw new Error('Échec de l\'upload de l\'image');
    }
  }

  /**
   * Vérifier si une URL d'image est valide
   */
  private isValidImageUrl(url: string): boolean {
    if (!url || typeof url !== 'string') {
      return false;
    }

    // Vérifier que l'URL commence par http/https
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return false;
    }

    // Vérifier les extensions d'images courantes
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'];
    const urlLower = url.toLowerCase();
    const hasImageExtension = imageExtensions.some(ext => 
      urlLower.includes(ext) || urlLower.endsWith(ext)
    );

    // Si pas d'extension, vérifier si c'est une URL de service d'images
    const imageServices = ['images.unsplash.com', 'cdn.shopify.com', 'via.placeholder.com'];
    const hasImageService = imageServices.some(service => urlLower.includes(service));

    return hasImageExtension || hasImageService;
  }

  /**
   * Obtenir les images d'un produit
   */
  async getProductImages(productId: string): Promise<{
    images: Array<{
      id: string;
      url: string;
      altText: string;
      width: number;
      height: number;
    }>;
  }> {
    const query = `
      query getProductImages($id: ID!) {
        product(id: $id) {
          images(first: 20) {
            edges {
              node {
                id
                url
                altText
                width
                height
              }
            }
          }
        }
      }
    `;

    try {
      const response = await this.admin.graphql(query, {
        variables: { id: productId }
      });

      const product = response.body.data.product;
      if (!product) {
        return { images: [] };
      }

      const images = product.images.edges.map((edge: any) => ({
        id: edge.node.id,
        url: edge.node.url,
        altText: edge.node.altText || '',
        width: edge.node.width || 0,
        height: edge.node.height || 0
      }));

      return { images };
    } catch (error) {
      console.error('Erreur récupération images produit:', error);
      return { images: [] };
    }
  }

  /**
   * Supprimer une image de produit
   */
  async deleteProductImage(productId: string, imageId: string): Promise<boolean> {
    const mutation = `
      mutation productDeleteMedia($productId: ID!, $mediaIds: [ID!]!) {
        productDeleteMedia(productId: $productId, mediaIds: $mediaIds) {
          deletedMediaIds
          deletedProductImageIds
          mediaUserErrors {
            field
            message
          }
        }
      }
    `;

    try {
      const response = await this.admin.graphql(mutation, {
        variables: {
          productId,
          mediaIds: [imageId]
        }
      });

      const result = response.body.data.productDeleteMedia;
      
      if (result.mediaUserErrors && result.mediaUserErrors.length > 0) {
        console.error('Erreur suppression image:', result.mediaUserErrors);
        return false;
      }

      return result.deletedMediaIds && result.deletedMediaIds.length > 0;
    } catch (error) {
      console.error('Erreur GraphQL suppression image:', error);
      return false;
    }
  }

  /**
   * Optimiser l'ordre des images d'un produit
   */
  async reorderProductImages(productId: string, imageIds: string[]): Promise<boolean> {
    const mutation = `
      mutation productReorderMedia($id: ID!, $moves: [MoveInput!]!) {
        productReorderMedia(id: $id, moves: $moves) {
          mediaUserErrors {
            field
            message
          }
        }
      }
    `;

    try {
      // Construire les mouvements pour réordonner
      const moves = imageIds.map((imageId, index) => ({
        id: imageId,
        newPosition: `${index}`
      }));

      const response = await this.admin.graphql(mutation, {
        variables: {
          id: productId,
          moves
        }
      });

      const result = response.body.data.productReorderMedia;
      
      if (result.mediaUserErrors && result.mediaUserErrors.length > 0) {
        console.error('Erreur réorganisation images:', result.mediaUserErrors);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Erreur GraphQL réorganisation images:', error);
      return false;
    }
  }
}

/**
 * Factory pour créer une instance du service Images
 */
export function createImagesService(admin: any, shopDomain: string) {
  return new ImagesService(admin, shopDomain);
}