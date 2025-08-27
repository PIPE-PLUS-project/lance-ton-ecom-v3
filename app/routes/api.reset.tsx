/**
 * API de reset de boutique
 * POST /api/reset - Supprimer tous les produits, collections, etc.
 */

import type { ActionFunctionArgs } from '@remix-run/node';
import { json } from '@remix-run/node';
import { authenticate } from '../shopify.server';
import { createProductsService } from '../services/shopify/products.server';
import { createCollectionsService } from '../services/shopify/collections.server';
import { createPagesService } from '../services/shopify/pages.server';

export async function action({ request }: ActionFunctionArgs) {
  // Seules les requêtes POST sont acceptées
  if (request.method !== 'POST') {
    return json({
      success: false,
      message: 'Seules les requêtes POST sont acceptées',
      error: 'Method not allowed'
    }, { status: 405 });
  }

  try {
    console.log('🧹 [RESET-API] Starting store reset...');

    // ═══════ AUTHENTIFICATION SHOPIFY ═══════
    const { session, admin } = await authenticate.admin(request);
    const shop = session.shop;
    
    console.log(`[RESET-API] Shop: ${shop}`);

    // ═══════ RÉCUPÉRATION DES OPTIONS ═══════
    const body = await request.json().catch(() => ({}));
    const options = {
      resetProducts: body.resetProducts !== false, // true par défaut
      resetCollections: body.resetCollections !== false, // true par défaut
      resetPages: body.resetPages !== false, // true par défaut
      resetThemes: body.resetThemes === true, // false par défaut (dangereux)
      confirmReset: body.confirmReset === true // Sécurité
    };

    console.log('[RESET-API] Options:', options);

    // ═══════ VÉRIFICATION DE SÉCURITÉ ═══════
    if (!options.confirmReset) {
      return json({
        success: false,
        message: 'Confirmation requise pour le reset',
        error: 'Pour des raisons de sécurité, vous devez passer confirmReset: true',
        example: {
          confirmReset: true,
          resetProducts: true,
          resetCollections: true,
          resetPages: true,
          resetThemes: false
        }
      }, { status: 400 });
    }

    const startTime = Date.now();
    const results: Record<string, any> = {};
    let totalItemsDeleted = 0;

    // ═══════ RESET PRODUITS ═══════
    if (options.resetProducts) {
      console.log('\n🗑️ Resetting products...');
      try {
        const productsResult = await resetProducts(admin, shop);
        results.products = productsResult;
        totalItemsDeleted += productsResult.deleted || 0;
      } catch (error) {
        results.products = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        };
      }
    }

    // ═══════ RESET COLLECTIONS ═══════
    if (options.resetCollections) {
      console.log('\n🗑️ Resetting collections...');
      try {
        const collectionsResult = await resetCollections(admin, shop);
        results.collections = collectionsResult;
        totalItemsDeleted += collectionsResult.deleted || 0;
      } catch (error) {
        results.collections = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        };
      }
    }

    // ═══════ RESET PAGES ═══════
    if (options.resetPages) {
      console.log('\n🗑️ Resetting pages...');
      try {
        const pagesResult = await resetPages(admin, shop);
        results.pages = pagesResult;
        totalItemsDeleted += pagesResult.deleted || 0;
      } catch (error) {
        results.pages = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        };
      }
    }

    // ═══════ RÉSULTATS ═══════
    const duration = Date.now() - startTime;
    const overallSuccess = Object.values(results).every((r: any) => r.success !== false);

    console.log(`\n✅ Reset completed in ${duration}ms`);
    console.log(`Total items deleted: ${totalItemsDeleted}`);

    return json({
      success: overallSuccess,
      message: overallSuccess 
        ? `Reset terminé avec succès - ${totalItemsDeleted} éléments supprimés`
        : 'Reset partiellement réussi - voir les détails',
      
      shop,
      duration,
      totalItemsDeleted,
      
      results,
      
      options,
      
      warnings: [
        '⚠️ Cette action est irréversible',
        '⚠️ Sauvegardez vos données importantes avant le reset',
        '⚠️ Les commandes et clients ne sont pas affectés'
      ],
      
      nextSteps: overallSuccess ? [
        '✅ Reset terminé avec succès',
        '🔄 Vous pouvez maintenant relancer une installation',
        '📊 Vérifiez votre boutique pour confirmer le reset'
      ] : [
        '⚠️ Reset partiellement réussi',
        '🔍 Vérifiez les erreurs dans les résultats',
        '🔄 Relancez le reset si nécessaire'
      ]
    });

  } catch (error) {
    console.error('💥 Fatal reset error:', error);
    return json({
      success: false,
      message: 'Erreur fatale lors du reset',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

/**
 * Supprimer tous les produits
 */
async function resetProducts(admin: any, shop: string): Promise<any> {
  const query = `
    query {
      products(first: 250) {
        edges {
          node {
            id
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  try {
    const response = await admin.graphql(query);
    const products = response.body.data.products.edges;
    
    console.log(`[RESET] Found ${products.length} products to delete`);
    
    if (products.length === 0) {
      return {
        success: true,
        message: 'Aucun produit à supprimer',
        deleted: 0
      };
    }

    let deleted = 0;
    const errors: string[] = [];

    // Supprimer par batches
    for (const product of products) {
      try {
        const deleteMutation = `
          mutation productDelete($input: ProductDeleteInput!) {
            productDelete(input: $input) {
              deletedProductId
              userErrors {
                field
                message
              }
            }
          }
        `;

        const deleteResponse = await admin.graphql(deleteMutation, {
          variables: {
            input: { id: product.node.id }
          }
        });

        const deleteResult = deleteResponse.body.data.productDelete;
        
        if (deleteResult.userErrors && deleteResult.userErrors.length > 0) {
          errors.push(`Product ${product.node.id}: ${deleteResult.userErrors[0].message}`);
        } else if (deleteResult.deletedProductId) {
          deleted++;
        }

        // Pause pour éviter les rate limits
        await new Promise(resolve => setTimeout(resolve, 100));

      } catch (error) {
        errors.push(`Product ${product.node.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    return {
      success: errors.length === 0,
      message: `${deleted} produits supprimés${errors.length > 0 ? ` (${errors.length} erreurs)` : ''}`,
      deleted,
      errors: errors.slice(0, 10) // Limiter les erreurs affichées
    };

  } catch (error) {
    return {
      success: false,
      message: 'Erreur lors du reset des produits',
      error: error instanceof Error ? error.message : 'Unknown error',
      deleted: 0
    };
  }
}

/**
 * Supprimer toutes les collections (sauf les automatiques)
 */
async function resetCollections(admin: any, shop: string): Promise<any> {
  const query = `
    query {
      collections(first: 100) {
        edges {
          node {
            id
            handle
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
    const response = await admin.graphql(query);
    const collections = response.body.data.collections.edges;
    
    // Filtrer les collections à supprimer (éviter les collections système)
    const collectionsToDelete = collections.filter((collection: any) => {
      const handle = collection.node.handle;
      return handle !== 'frontpage' && handle !== 'all';
    });
    
    console.log(`[RESET] Found ${collectionsToDelete.length} collections to delete`);
    
    if (collectionsToDelete.length === 0) {
      return {
        success: true,
        message: 'Aucune collection à supprimer',
        deleted: 0
      };
    }

    let deleted = 0;
    const errors: string[] = [];

    for (const collection of collectionsToDelete) {
      try {
        const deleteMutation = `
          mutation collectionDelete($input: CollectionDeleteInput!) {
            collectionDelete(input: $input) {
              deletedCollectionId
              userErrors {
                field
                message
              }
            }
          }
        `;

        const deleteResponse = await admin.graphql(deleteMutation, {
          variables: {
            input: { id: collection.node.id }
          }
        });

        const deleteResult = deleteResponse.body.data.collectionDelete;
        
        if (deleteResult.userErrors && deleteResult.userErrors.length > 0) {
          errors.push(`Collection ${collection.node.handle}: ${deleteResult.userErrors[0].message}`);
        } else if (deleteResult.deletedCollectionId) {
          deleted++;
        }

        await new Promise(resolve => setTimeout(resolve, 100));

      } catch (error) {
        errors.push(`Collection ${collection.node.handle}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    return {
      success: errors.length === 0,
      message: `${deleted} collections supprimées${errors.length > 0 ? ` (${errors.length} erreurs)` : ''}`,
      deleted,
      errors: errors.slice(0, 10)
    };

  } catch (error) {
    return {
      success: false,
      message: 'Erreur lors du reset des collections',
      error: error instanceof Error ? error.message : 'Unknown error',
      deleted: 0
    };
  }
}

/**
 * Supprimer toutes les pages personnalisées
 */
async function resetPages(admin: any, shop: string): Promise<any> {
  const query = `
    query {
      pages(first: 100) {
        edges {
          node {
            id
            handle
            title
          }
        }
      }
    }
  `;

  try {
    const response = await admin.graphql(query);
    const pages = response.body.data.pages.edges;
    
    console.log(`[RESET] Found ${pages.length} pages to delete`);
    
    if (pages.length === 0) {
      return {
        success: true,
        message: 'Aucune page à supprimer',
        deleted: 0
      };
    }

    let deleted = 0;
    const errors: string[] = [];

    for (const page of pages) {
      try {
        const deleteMutation = `
          mutation pageDelete($id: ID!) {
            pageDelete(id: $id) {
              deletedPageId
              userErrors {
                field
                message
              }
            }
          }
        `;

        const deleteResponse = await admin.graphql(deleteMutation, {
          variables: { id: page.node.id }
        });

        const deleteResult = deleteResponse.body.data.pageDelete;
        
        if (deleteResult.userErrors && deleteResult.userErrors.length > 0) {
          errors.push(`Page ${page.node.handle}: ${deleteResult.userErrors[0].message}`);
        } else if (deleteResult.deletedPageId) {
          deleted++;
        }

        await new Promise(resolve => setTimeout(resolve, 100));

      } catch (error) {
        errors.push(`Page ${page.node.handle}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    return {
      success: errors.length === 0,
      message: `${deleted} pages supprimées${errors.length > 0 ? ` (${errors.length} erreurs)` : ''}`,
      deleted,
      errors: errors.slice(0, 10)
    };

  } catch (error) {
    return {
      success: false,
      message: 'Erreur lors du reset des pages',
      error: error instanceof Error ? error.message : 'Unknown error',
      deleted: 0
    };
  }
}

// GET method pour afficher les instructions
export async function loader() {
  return json({
    message: 'API de reset de boutique Shopify LTE v3',
    method: 'POST',
    endpoint: '/api/reset',
    contentType: 'application/json',
    
    warning: '⚠️ ATTENTION: Cette action est IRRÉVERSIBLE!',
    
    example: {
      confirmReset: true,
      resetProducts: true,
      resetCollections: true,
      resetPages: true,
      resetThemes: false
    },
    
    options: {
      confirmReset: 'OBLIGATOIRE - Confirmation de sécurité',
      resetProducts: 'Supprimer tous les produits (défaut: true)',
      resetCollections: 'Supprimer toutes les collections (défaut: true)',
      resetPages: 'Supprimer toutes les pages (défaut: true)',
      resetThemes: 'Supprimer les thèmes (défaut: false - DANGEREUX)'
    },
    
    safety: [
      '✅ Les commandes et clients ne sont jamais supprimés',
      '✅ Les paramètres de boutique sont préservés',
      '✅ Les webhooks et apps restent intacts',
      '⚠️ Sauvegardez vos données importantes avant le reset',
      '⚠️ Cette action ne peut pas être annulée'
    ]
  });
}