/**
 * API de tracking
 * GET /api/tracking - Obtenir les données de tracking
 * POST /api/tracking - Enregistrer une interaction
 */

import type { ActionFunctionArgs, LoaderFunctionArgs } from '@remix-run/node';
import { json } from '@remix-run/node';
import { authenticate } from '../shopify.server';
import { trackingService } from '../services/tracking.server';

// GET - Obtenir les données de tracking
export async function loader({ request }: LoaderFunctionArgs) {
  try {
    // Authentification Shopify
    const { session } = await authenticate.admin(request);
    const shop = session.shop;

    console.log(`[Tracking-API] GET tracking data for: ${shop}`);

    // Récupérer les données de tracking
    const trackingData = await trackingService.getShopTracking(shop);
    const globalStats = await trackingService.getGlobalStats();

    if (!trackingData) {
      return json({
        success: false,
        message: 'Aucune donnée de tracking trouvée',
        shop
      }, { status: 404 });
    }

    // Formater les données pour la réponse
    const response = {
      success: true,
      shop,
      tracking: {
        // Informations générales
        installationId: trackingData.installationId,
        firstVisit: trackingData.firstVisit,
        lastActivity: trackingData.lastActivity,
        isAppInstalled: trackingData.isAppInstalled,
        appInstalledAt: trackingData.appInstalledAt,
        onboardingCompleted: trackingData.onboardingCompleted,
        onboardingCompletedAt: trackingData.onboardingCompletedAt,

        // Visites de pages
        pageVisits: trackingData.pageVisits.map((visit: any) => ({
          pageType: visit.pageType,
          visitCount: visit.visitCount,
          firstVisit: visit.firstVisit,
          lastVisit: visit.lastVisit,
          utmSource: visit.utmSource,
          utmMedium: visit.utmMedium,
          utmCampaign: visit.utmCampaign
        })),

        // Données d'onboarding
        onboardingData: trackingData.onboardingData ? {
          niche: trackingData.onboardingData.niche,
          email: trackingData.onboardingData.email,
          submittedAt: trackingData.onboardingData.submittedAt
        } : null,

        // Données client
        clientData: trackingData.clientData ? {
          nom: trackingData.clientData.nom,
          prenom: trackingData.clientData.prenom,
          email: trackingData.clientData.email,
          formule: trackingData.clientData.formule,
          createdAt: trackingData.clientData.createdAt
        } : null,

        // Interactions sur page de succès
        successInteractions: trackingData.successInteractions.map((interaction: any) => ({
          element: interaction.element,
          interactionType: interaction.interactionType,
          clickCount: interaction.clickCount,
          isFirstTime: interaction.isFirstTime,
          firstInteraction: interaction.firstInteraction,
          lastInteraction: interaction.lastInteraction
        }))
      },

      // Statistiques globales (anonymisées)
      globalStats,

      // Métadonnées de la requête
      timestamp: new Date().toISOString()
    };

    return json(response);

  } catch (error) {
    console.error(`[Tracking-API] GET error:`, error);

    // Si erreur d'authentification, retourner 401
    if (error instanceof Error && error.message.includes('auth')) {
      return json({
        success: false,
        message: 'Authentication required',
        error: 'Unauthorized'
      }, { status: 401 });
    }

    return json({
      success: false,
      message: 'Erreur lors de la récupération des données de tracking',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// POST - Enregistrer une interaction
export async function action({ request }: ActionFunctionArgs) {
  try {
    // Authentification Shopify
    const { session } = await authenticate.admin(request);
    const shop = session.shop;

    console.log(`[Tracking-API] POST tracking data for: ${shop}`);

    // Récupérer les données du body
    const body = await request.json();
    const { action, data, pageType, interactionType, element } = body;

    console.log(`[Tracking-API] Action: ${action}`, { pageType, interactionType, element });

    switch (action) {
      case 'page_visit':
        if (!pageType) {
          return json({
            success: false,
            message: 'pageType requis pour page_visit'
          }, { status: 400 });
        }

        await trackingService.trackPageVisit({
          shop,
          pageType,
          fullUrl: data?.fullUrl,
          utmParams: data?.utmParams,
          userAgent: data?.userAgent,
          referrer: data?.referrer,
          ipAddress: data?.ipAddress
        });

        return json({
          success: true,
          message: 'Page visit enregistrée',
          action: 'page_visit',
          pageType
        });

      case 'success_interaction':
        if (!interactionType || !element) {
          return json({
            success: false,
            message: 'interactionType et element requis pour success_interaction'
          }, { status: 400 });
        }

        await trackingService.trackSuccessInteraction({
          shop,
          interactionType,
          element
        });

        return json({
          success: true,
          message: 'Interaction succès enregistrée',
          action: 'success_interaction',
          element
        });

      case 'onboarding_data':
        if (!data?.niche || !data?.email) {
          return json({
            success: false,
            message: 'niche et email requis pour onboarding_data'
          }, { status: 400 });
        }

        await trackingService.trackOnboardingData({
          shop,
          installationId: data.installationId,
          niche: data.niche,
          email: data.email,
          isAuthorized: data.isAuthorized || true
        });

        return json({
          success: true,
          message: 'Données onboarding enregistrées',
          action: 'onboarding_data'
        });

      default:
        return json({
          success: false,
          message: 'Action non supportée',
          supportedActions: ['page_visit', 'success_interaction', 'onboarding_data']
        }, { status: 400 });
    }

  } catch (error) {
    console.error(`[Tracking-API] POST error:`, error);

    // Si erreur d'authentification, retourner 401
    if (error instanceof Error && error.message.includes('auth')) {
      return json({
        success: false,
        message: 'Authentication required',
        error: 'Unauthorized'
      }, { status: 401 });
    }

    return json({
      success: false,
      message: 'Erreur lors de l\'enregistrement du tracking',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}