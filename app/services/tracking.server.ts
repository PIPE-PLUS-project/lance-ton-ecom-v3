/**
 * Service Tracking - Gestion du tracking des installations et interactions
 * @module services/tracking
 */

import prisma from '../db.server';

export interface TrackingData {
  shop: string;
  installationId?: string;
  pageType?: string;
  action?: string;
  data?: any;
}

export interface InstallationTrackingData {
  shop: string;
  installationId: string;
  client: {
    nom: string;
    prenom: string;
    email: string;
    niche: string;
    formule: string;
  };
}

/**
 * Service de tracking des installations et interactions
 */
export class TrackingService {
  /**
   * Initialiser le tracking pour une boutique
   */
  async initializeShopTracking(shop: string): Promise<void> {
    try {
      await prisma.shopTracking.upsert({
        where: { shop },
        update: {
          lastActivity: new Date(),
          isAppInstalled: true,
          appInstalledAt: new Date()
        },
        create: {
          shop,
          firstVisit: new Date(),
          lastActivity: new Date(),
          isAppInstalled: true,
          appInstalledAt: new Date()
        }
      });

      console.log(`[Tracking] Shop tracking initialisé: ${shop}`);
    } catch (error) {
      console.error(`[Tracking] Erreur init shop tracking:`, error);
    }
  }

  /**
   * Enregistrer une visite de page
   */
  async trackPageVisit(data: {
    shop: string;
    pageType: string;
    fullUrl?: string;
    utmParams?: Record<string, string>;
    userAgent?: string;
    referrer?: string;
    ipAddress?: string;
  }): Promise<void> {
    try {
      // S'assurer que le ShopTracking existe
      await this.initializeShopTracking(data.shop);

      // Chercher une visite existante pour cette page
      const existingVisit = await prisma.pageVisit.findFirst({
        where: {
          shop: data.shop,
          pageType: data.pageType
        }
      });

      if (existingVisit) {
        // Mettre à jour la visite existante
        await prisma.pageVisit.update({
          where: { id: existingVisit.id },
          data: {
            lastVisit: new Date(),
            visitCount: { increment: 1 },
            fullUrl: data.fullUrl || existingVisit.fullUrl,
            utmSource: data.utmParams?.utm_source || existingVisit.utmSource,
            utmMedium: data.utmParams?.utm_medium || existingVisit.utmMedium,
            utmCampaign: data.utmParams?.utm_campaign || existingVisit.utmCampaign,
            utmContent: data.utmParams?.utm_content || existingVisit.utmContent,
            utmTerm: data.utmParams?.utm_term || existingVisit.utmTerm
          }
        });
      } else {
        // Créer une nouvelle visite
        await prisma.pageVisit.create({
          data: {
            shop: data.shop,
            pageType: data.pageType,
            fullUrl: data.fullUrl,
            utmSource: data.utmParams?.utm_source,
            utmMedium: data.utmParams?.utm_medium,
            utmCampaign: data.utmParams?.utm_campaign,
            utmContent: data.utmParams?.utm_content,
            utmTerm: data.utmParams?.utm_term,
            userAgent: data.userAgent,
            referrer: data.referrer,
            ipAddress: data.ipAddress,
            visitCount: 1
          }
        });
      }

      console.log(`[Tracking] Page visit enregistrée: ${data.shop} - ${data.pageType}`);
    } catch (error) {
      console.error(`[Tracking] Erreur track page visit:`, error);
    }
  }

  /**
   * Enregistrer les données d'onboarding
   */
  async trackOnboardingData(data: {
    shop: string;
    installationId?: string;
    niche: string;
    email: string;
    isAuthorized: boolean;
  }): Promise<void> {
    try {
      await prisma.onboardingData.upsert({
        where: { shop: data.shop },
        update: {
          installationId: data.installationId,
          niche: data.niche,
          email: data.email,
          isAuthorized: data.isAuthorized,
          lastModified: new Date()
        },
        create: {
          shop: data.shop,
          installationId: data.installationId,
          niche: data.niche,
          email: data.email,
          isAuthorized: data.isAuthorized
        }
      });

      // Marquer l'onboarding comme terminé
      await prisma.shopTracking.update({
        where: { shop: data.shop },
        data: {
          onboardingCompleted: true,
          onboardingCompletedAt: new Date()
        }
      });

      console.log(`[Tracking] Onboarding data enregistrée: ${data.shop}`);
    } catch (error) {
      console.error(`[Tracking] Erreur track onboarding:`, error);
    }
  }

  /**
   * Enregistrer une interaction sur la page de succès
   */
  async trackSuccessInteraction(data: {
    shop: string;
    interactionType: string;
    element: string;
  }): Promise<void> {
    try {
      await prisma.successPageInteraction.upsert({
        where: {
          shop_element: {
            shop: data.shop,
            element: data.element
          }
        },
        update: {
          interactionType: data.interactionType,
          isFirstTime: false,
          clickCount: { increment: 1 },
          lastInteraction: new Date()
        },
        create: {
          shop: data.shop,
          interactionType: data.interactionType,
          element: data.element,
          isFirstTime: true,
          clickCount: 1
        }
      });

      console.log(`[Tracking] Success interaction enregistrée: ${data.shop} - ${data.element}`);
    } catch (error) {
      console.error(`[Tracking] Erreur track success interaction:`, error);
    }
  }

  /**
   * Enregistrer les données client depuis l'installation
   */
  async trackClientData(data: InstallationTrackingData): Promise<void> {
    try {
      await prisma.clientData.upsert({
        where: { shop: data.shop },
        update: {
          nom: data.client.nom,
          prenom: data.client.prenom,
          email: data.client.email,
          formule: data.client.formule,
          lastSyncFromFirestore: new Date(),
          additionalData: {
            niche: data.client.niche,
            lastInstallationId: data.installationId
          }
        },
        create: {
          shop: data.shop,
          nom: data.client.nom,
          prenom: data.client.prenom,
          email: data.client.email,
          formule: data.client.formule,
          additionalData: {
            niche: data.client.niche,
            installationId: data.installationId
          }
        }
      });

      console.log(`[Tracking] Client data enregistrées: ${data.shop} - ${data.client.email}`);
    } catch (error) {
      console.error(`[Tracking] Erreur track client data:`, error);
    }
  }

  /**
   * Sauvegarder l'installation ID dans le tracking
   */
  async saveInstallationId(shop: string, installationId: string): Promise<void> {
    try {
      await prisma.shopTracking.upsert({
        where: { shop },
        update: {
          installationId,
          lastActivity: new Date()
        },
        create: {
          shop,
          installationId,
          firstVisit: new Date(),
          lastActivity: new Date()
        }
      });

      console.log(`[Tracking] Installation ID sauvegardé: ${shop} - ${installationId}`);
    } catch (error) {
      console.error(`[Tracking] Erreur save installation ID:`, error);
    }
  }

  /**
   * Obtenir les données de tracking d'une boutique
   */
  async getShopTracking(shop: string): Promise<any> {
    try {
      const tracking = await prisma.shopTracking.findUnique({
        where: { shop },
        include: {
          pageVisits: true,
          onboardingData: true,
          successInteractions: true,
          clientData: true,
          appointments: true
        }
      });

      return tracking;
    } catch (error) {
      console.error(`[Tracking] Erreur get shop tracking:`, error);
      return null;
    }
  }

  /**
   * Obtenir les statistiques globales
   */
  async getGlobalStats(): Promise<{
    totalShops: number;
    installedShops: number;
    completedOnboarding: number;
    totalInstallations: number;
  }> {
    try {
      const [
        totalShops,
        installedShops,
        completedOnboarding,
        totalInstallations
      ] = await Promise.all([
        prisma.shopTracking.count(),
        prisma.shopTracking.count({
          where: { isAppInstalled: true }
        }),
        prisma.shopTracking.count({
          where: { onboardingCompleted: true }
        }),
        prisma.shopTracking.count({
          where: {
            installationId: {
              not: null
            }
          }
        })
      ]);

      return {
        totalShops,
        installedShops,
        completedOnboarding,
        totalInstallations
      };
    } catch (error) {
      console.error(`[Tracking] Erreur get global stats:`, error);
      return {
        totalShops: 0,
        installedShops: 0,
        completedOnboarding: 0,
        totalInstallations: 0
      };
    }
  }

  /**
   * Nettoyer les anciennes données de tracking (RGPD)
   */
  async cleanOldTrackingData(olderThanDays: number = 365): Promise<void> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      // Supprimer les visites anciennes
      const deletedVisits = await prisma.pageVisit.deleteMany({
        where: {
          firstVisit: {
            lt: cutoffDate
          }
        }
      });

      // Supprimer les interactions anciennes
      const deletedInteractions = await prisma.successPageInteraction.deleteMany({
        where: {
          firstInteraction: {
            lt: cutoffDate
          }
        }
      });

      console.log(`[Tracking] Nettoyage effectué: ${deletedVisits.count} visites, ${deletedInteractions.count} interactions supprimées`);
    } catch (error) {
      console.error(`[Tracking] Erreur nettoyage tracking:`, error);
    }
  }
}

/**
 * Instance singleton du service de tracking
 */
export const trackingService = new TrackingService();