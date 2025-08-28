/**
 * API d'installation complète
 * POST /api/install
 */

import type { ActionFunctionArgs } from '@remix-run/node';
import { json } from '@remix-run/node';
import { authenticate } from '../shopify.server';
import { clientProcessor, createInstaller } from '../services/automation/installer.server';
import type { ClientInput } from '../services/automation/installer.server';

export async function action({ request }: ActionFunctionArgs) {
  const { createLogger } = await import('../utils/logger.server');
  const logger = createLogger('InstallAPI');
  // Seules les requêtes POST sont acceptées
  if (request.method !== 'POST') {
    return json({
      success: false,
      message: 'Seules les requêtes POST sont acceptées',
      error: 'Method not allowed'
    }, { status: 405 });
  }

  try {
    console.log('🚀 [INSTALL-API] Starting installation...');
    console.log('='.repeat(70));

    // ═══════ ÉTAPE 1: RÉCUPÉRATION DES DONNÉES CLIENT ═══════
    console.log('\n📥 Step 1: Getting client data from request...');
    
    let clientData: ClientInput;
    
    try {
      const body = await request.json();
      console.log('Raw request body:', body);
      
      // Validation des champs obligatoires
      if (!body.nom || !body.prenom || !body.email || !body.niche || !body.formule) {
        return json({
          success: false,
          message: 'Données manquantes',
          error: 'Champs obligatoires: nom, prenom, email, niche, formule',
          required: ['nom', 'prenom', 'email', 'niche', 'formule'],
          received: Object.keys(body)
        }, { status: 400 });
      }

      // Validation de la formule
      if (body.formule !== '15' && body.formule !== '50') {
        return json({
          success: false,
          message: 'Formule invalide',
          error: 'La formule doit être "15" ou "50"',
          received: body.formule
        }, { status: 400 });
      }

      clientData = {
        nom: body.nom.toString().trim(),
        prenom: body.prenom.toString().trim(),
        email: body.email.toString().trim().toLowerCase(),
        niche: body.niche.toString().trim(),
        formule: body.formule as '15' | '50'
      };

      console.log('✅ Client data validated:');
      console.log(`   Client: ${clientData.prenom} ${clientData.nom}`);
      console.log(`   Email: ${clientData.email}`);
      console.log(`   Niche: ${clientData.niche}`);
      console.log(`   Formule: ${clientData.formule} produits`);

    } catch (error) {
      return json({
        success: false,
        message: 'Erreur lors du parsing des données',
        error: error instanceof Error ? error.message : 'Invalid JSON',
        example: {
          nom: "Dupont",
          prenom: "Marie",
          email: "marie@example.com",
          niche: "🟥 BEAUTÉ",
          formule: "15"
        }
      }, { status: 400 });
    }

    // ═══════ ÉTAPE 2: AUTHENTIFICATION SHOPIFY ═══════
    console.log('\n🔐 Step 2: Shopify Authentication...');
    
    let session, admin;
    
    try {
      const authResult = await authenticate.admin(request);
      session = authResult.session;
      admin = authResult.admin;
      
      console.log(`✅ Session: ${session.shop}`);
      console.log(`✅ Admin API: ${!!admin}`);
      
    } catch (error) {
      console.error('❌ Authentication failed:', error);
      return json({
        success: false,
        message: 'Échec de l\'authentification Shopify',
        error: error instanceof Error ? error.message : 'Authentication error',
        step: 'authentication'
      }, { status: 401 });
    }

    // ═══════ ÉTAPE 3: TRAITEMENT CLIENT ═══════
    console.log('\n⚙️ Step 3: Client Processing...');
    
    const clientProcessingStart = Date.now();
    const clientResult = await clientProcessor.process(clientData, session);
    const clientProcessingTime = Date.now() - clientProcessingStart;

    if (!clientResult.success || !clientResult.data) {
      console.log('❌ Client processing failed:', clientResult.error);
      return json({
        success: false,
        message: 'Échec du traitement client',
        error: clientResult.error,
        details: clientResult.message,
        step: 'client-processing',
        processingTime: clientProcessingTime
      }, { status: 400 });
    }

    console.log(`✅ Client processed in ${clientProcessingTime}ms`);
    
    const config = clientResult.data;
    console.log(`   Shop: ${config.shopDomain}`);
    console.log(`   Niche cleaned: "${clientData.niche}" → "${config.niche}"`);
    console.log(`   CSV: ${config.csvContent ? 'Generated' : 'Missing'} (${config.csvContent?.length || 0} chars)`);

    // ═══════ ÉTAPE 4: INSTALLATION ═══════
    console.log('\n🏗️ Step 4: Installation Process...');
    
    const installer = createInstaller(config);
    const installationId = installer.getInstallationId();
    
    console.log(`Installation ID: ${installationId}`);
    console.log('Starting installation modules...');

    const installationStart = Date.now();
    const installationResult = await installer.install();
    const installationTime = Date.now() - installationStart;

    // ═══════ ÉTAPE 5: RÉSULTATS FINAUX ═══════
    console.log('\n📊 Step 5: Final Results...');
    
    const totalTime = clientProcessingTime + installationTime;
    const moduleResults = installationResult.modules;
    const moduleCount = installationResult.stats.modulesTotal;
    const successfulModules = installationResult.stats.modulesSuccessful;
    const failedModules = installationResult.stats.modulesFailed;
    const successRate = installationResult.stats.successRate;

    console.log(`Total time: ${Math.round(totalTime / 1000)}s`);
    console.log(`Modules: ${successfulModules}/${moduleCount} successful (${successRate}%)`);
    
    if (installationResult.errors.length > 0) {
      console.log('Errors:');
      installationResult.errors.forEach(error => console.log(`  ❌ ${error}`));
    }

    const overallSuccess = installationResult.success;
    console.log(`\n🎯 RESULT: ${overallSuccess ? '✅ SUCCESS' : '❌ FAILURE'}`);

    // ═══════ RÉPONSE API ═══════
    const response = {
      success: overallSuccess,
      message: overallSuccess 
        ? `Installation terminée avec succès pour ${clientData.prenom} ${clientData.nom}!`
        : 'Installation échouée - voir les détails ci-dessous',
      
      installationId,
      totalTime,
      
      client: {
        nom: clientData.nom,
        prenom: clientData.prenom,
        email: clientData.email,
        niche: config.niche,
        nicheOriginal: clientData.niche,
        formule: clientData.formule,
        shop: config.shopDomain
      },
      
      processing: {
        clientProcessing: {
          success: clientResult.success,
          duration: clientProcessingTime,
          csvGenerated: !!config.csvContent,
          csvSize: config.csvContent?.length || 0
        }
      },
      
      installation: {
        success: installationResult.success,
        duration: installationTime,
        moduleCount,
        successfulModules,
        failedModules,
        successRate: `${successRate}%`,
        errors: installationResult.errors
      },
      
      modules: Object.entries(moduleResults).map(([name, result]) => ({
        name,
        success: result.success,
        duration: result.duration,
        message: result.message,
        error: result.error,
        skipped: result.data?.skipped || false
      })),
      
      shopUrls: overallSuccess ? {
        storefront: `https://${config.shopDomain}`,
        admin: `https://${config.shopDomain}/admin`,
        products: `https://${config.shopDomain}/admin/products`,
        collections: `https://${config.shopDomain}/admin/collections`
      } : null,
      
      nextSteps: overallSuccess ? [
        '✅ Installation terminée avec succès',
        '🏪 Vérifiez votre boutique sur le storefront',
        '⚙️ Configurez les paramètres finaux dans l\'admin',
        '🎯 Testez les fonctionnalités avec des commandes test',
        '📧 Contactez le support si vous avez des questions'
      ] : [
        '❌ Analysez les erreurs ci-dessus',
        '🔧 Corrigez les problèmes identifiés',
        '🔄 Relancez l\'installation si nécessaire',
        '📞 Contactez le support si le problème persiste'
      ]
    };

    const statusCode = overallSuccess ? 200 : 400;
    return json(response, { status: statusCode });

  } catch (error) {
    console.error('💥 Fatal installation error:', error);
    return json({
      success: false,
      message: 'Erreur fatale lors de l\'installation',
      error: error instanceof Error ? error.message : 'Unknown error',
      step: 'unknown'
    }, { status: 500 });
  }
}

// GET method pour afficher les instructions d'utilisation
export async function loader() {
  return json({
    message: 'API d\'installation Shopify LTE v3',
    method: 'POST',
    endpoint: '/api/install',
    contentType: 'application/json',
    
    example: {
      nom: "Dupont",
      prenom: "Marie", 
      email: "marie@example.com",
      niche: "🟥 BEAUTÉ",
      formule: "15"
    },
    
    niches: [
      "🟥 BEAUTÉ",
      "🟦 BÉBÉ", 
      "🟩 FITNESS",
      "🟪 GAMING",
      "🟨 MOBILIER",
      "🟧 ANIMAUX",
      "⬛ MONTRE",
      "🟫 LUNETTES",
      "⬜ ACCESSOIRES VOITURE"
    ],
    
    formules: ["15", "50"],
    
    curl: `curl -X POST /api/install \\
  -H "Content-Type: application/json" \\
  -d '{
    "nom": "Dupont",
    "prenom": "Marie",
    "email": "marie@example.com", 
    "niche": "🟥 BEAUTÉ",
    "formule": "15"
  }'`,
  
    features: [
      "✅ Import automatique de produits via CSV généré",
      "✅ Création de collections personnalisées par niche", 
      "✅ Pages légales et informatives automatiques",
      "✅ Tracking complet des installations",
      "✅ Notifications externes (GoHighLevel)",
      "✅ Architecture Shopify CLI native",
      "✅ Support de 9 niches différentes"
    ],
    
    architecture: {
      auth: "Shopify CLI native - authenticate.admin()",
      database: "Prisma + SQLite",
      services: "Modulaires et réutilisables",
      external: "Google Drive, GoHighLevel, OpenAI (opt.)"
    }
  });
}