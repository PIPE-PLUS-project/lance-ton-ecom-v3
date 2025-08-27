/**
 * Service Pages - Création de pages Shopify (À propos, Contact, etc.)
 * @module services/shopify/pages
 */

export interface PageCreateOptions {
  title: string;
  content: string;
  handle?: string;
  published?: boolean;
  templateSuffix?: string;
}

export interface PagesImportResult {
  success: boolean;
  message: string;
  stats?: {
    pagesCreated: number;
    duration: number;
  };
  error?: string;
}

/**
 * Service de gestion des pages Shopify
 */
export class PagesService {
  private admin: any;
  private shopDomain: string;

  constructor(admin: any, shopDomain: string) {
    this.admin = admin;
    this.shopDomain = shopDomain;
  }

  /**
   * Créer les pages de base pour la boutique
   */
  async createBasicPages(niche: string, shopName?: string): Promise<PagesImportResult> {
    const startTime = Date.now();
    
    try {
      console.log(`[${this.shopDomain}] 📄 Création pages de base`);
      
      const pages = this.getBasicPagesForNiche(niche, shopName || 'Notre Boutique');
      let pagesCreated = 0;

      for (const page of pages) {
        try {
          const result = await this.createPage(page);
          if (result.success) {
            pagesCreated++;
            console.log(`[${this.shopDomain}] ✅ Page créée: ${page.title}`);
          }
        } catch (error) {
          console.error(`[${this.shopDomain}] ❌ Erreur page "${page.title}":`, error);
        }
      }

      const duration = Date.now() - startTime;
      
      return {
        success: pagesCreated > 0,
        message: `${pagesCreated} pages créées`,
        stats: {
          pagesCreated,
          duration
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[${this.shopDomain}] ❌ Erreur création pages:`, error);
      
      return {
        success: false,
        message: 'Échec de la création des pages',
        error: error instanceof Error ? error.message : 'Erreur inconnue',
        stats: { pagesCreated: 0, duration }
      };
    }
  }

  /**
   * Créer une page via GraphQL
   */
  async createPage(options: PageCreateOptions): Promise<{
    success: boolean;
    pageId?: string;
  }> {
    const mutation = `
      mutation pageCreate($page: PageInput!) {
        pageCreate(page: $page) {
          page {
            id
            title
            handle
            createdAt
          }
          userErrors {
            field
            message
          }
        }
      }
    `;

    const input = {
      title: options.title,
      body: options.content,
      handle: options.handle || this.generateHandle(options.title),
      isPublished: options.published !== false,
      templateSuffix: options.templateSuffix || null
    };

    const response = await this.admin.graphql(mutation, {
      variables: { page: input }
    });

    const result = response.body.data.pageCreate;
    
    if (result.userErrors && result.userErrors.length > 0) {
      throw new Error(`Erreur GraphQL: ${result.userErrors.map((e: any) => e.message).join(', ')}`);
    }

    if (!result.page) {
      throw new Error('Page non créée - réponse GraphQL invalide');
    }

    return {
      success: true,
      pageId: result.page.id
    };
  }

  /**
   * Obtenir les pages de base pour une niche
   */
  private getBasicPagesForNiche(niche: string, shopName: string): PageCreateOptions[] {
    const currentYear = new Date().getFullYear();
    
    return [
      // Page À propos
      {
        title: 'À propos de nous',
        handle: 'a-propos',
        content: `
<div class="page-content">
  <h1>À propos de ${shopName}</h1>
  
  <p>Bienvenue chez ${shopName}, votre destination privilégiée pour les meilleurs produits ${niche.toLowerCase()}.</p>
  
  <h2>Notre Mission</h2>
  <p>Nous nous engageons à vous offrir une sélection de produits de qualité supérieure, soigneusement choisis pour répondre à vos besoins et dépasser vos attentes.</p>
  
  <h2>Pourquoi Nous Choisir ?</h2>
  <ul>
    <li>✅ Produits de qualité premium</li>
    <li>✅ Livraison rapide et sécurisée</li>
    <li>✅ Service client réactif</li>
    <li>✅ Satisfaction garantie</li>
  </ul>
  
  <h2>Notre Engagement</h2>
  <p>Votre satisfaction est notre priorité absolue. Nous mettons tout en œuvre pour vous garantir une expérience d'achat exceptionnelle, de la navigation sur notre site jusqu'à la réception de votre commande.</p>
  
  <p>N'hésitez pas à nous contacter si vous avez des questions. Notre équipe est là pour vous aider !</p>
</div>
        `.trim()
      },

      // Page Contact
      {
        title: 'Contactez-nous',
        handle: 'contact',
        content: `
<div class="page-content">
  <h1>Contactez-nous</h1>
  
  <p>Vous avez une question ? Nous sommes là pour vous aider !</p>
  
  <div class="contact-methods">
    <div class="contact-item">
      <h3>📧 Email</h3>
      <p>Écrivez-nous à : <strong>contact@${this.shopDomain.replace('.myshopify.com', '')}.com</strong></p>
      <p>Nous répondons généralement sous 24h.</p>
    </div>
    
    <div class="contact-item">
      <h3>📞 Service Client</h3>
      <p>Du lundi au vendredi : 9h00 - 18h00</p>
      <p>Samedi : 10h00 - 16h00</p>
    </div>
    
    <div class="contact-item">
      <h3>❓ Questions Fréquentes</h3>
      <p>Consultez notre page <a href="/pages/faq">FAQ</a> pour obtenir des réponses immédiates aux questions les plus courantes.</p>
    </div>
  </div>
  
  <h2>Formulaire de Contact</h2>
  <p>Vous pouvez également utiliser le formulaire ci-dessous :</p>
  
  {% form 'contact' %}
    {% if form.posted_successfully? %}
      <div class="contact-success">
        <p>Merci pour votre message ! Nous vous répondrons dans les plus brefs délais.</p>
      </div>
    {% endif %}
    
    {% if form.errors %}
      <div class="contact-errors">
        {{ form.errors | default_errors }}
      </div>
    {% endif %}
    
    <div class="contact-form">
      <div class="form-group">
        <label for="contact_name">Nom complet *</label>
        <input type="text" id="contact_name" name="contact[name]" value="{{ form.name }}" required>
      </div>
      
      <div class="form-group">
        <label for="contact_email">Email *</label>
        <input type="email" id="contact_email" name="contact[email]" value="{{ form.email }}" required>
      </div>
      
      <div class="form-group">
        <label for="contact_subject">Sujet</label>
        <input type="text" id="contact_subject" name="contact[subject]" value="{{ form.subject }}">
      </div>
      
      <div class="form-group">
        <label for="contact_message">Message *</label>
        <textarea id="contact_message" name="contact[body]" rows="6" required>{{ form.body }}</textarea>
      </div>
      
      <button type="submit" class="btn btn-primary">Envoyer le message</button>
    </div>
  {% endform %}
</div>
        `.trim()
      },

      // Page Livraison
      {
        title: 'Livraison & Retours',
        handle: 'livraison-retours',
        content: `
<div class="page-content">
  <h1>Livraison & Retours</h1>
  
  <h2>📦 Livraison</h2>
  
  <h3>Délais de Livraison</h3>
  <ul>
    <li>🚚 <strong>Livraison Standard</strong> : 3-7 jours ouvrables</li>
    <li>⚡ <strong>Livraison Express</strong> : 1-3 jours ouvrables</li>
  </ul>
  
  <h3>Frais de Livraison</h3>
  <ul>
    <li>Livraison gratuite à partir de 50€ d'achat</li>
    <li>Livraison standard : 4,90€</li>
    <li>Livraison express : 9,90€</li>
  </ul>
  
  <h2>🔄 Retours & Échanges</h2>
  
  <h3>Politique de Retour</h3>
  <ul>
    <li>✅ 30 jours pour retourner vos articles</li>
    <li>✅ Produits en parfait état dans leur emballage d'origine</li>
    <li>✅ Remboursement intégral garanti</li>
  </ul>
  
  <h3>Comment Procéder ?</h3>
  <ol>
    <li>Contactez notre service client</li>
    <li>Nous vous enverrons une étiquette de retour gratuite</li>
    <li>Renvoyez les articles dans leur emballage d'origine</li>
    <li>Remboursement sous 5-10 jours après réception</li>
  </ol>
  
  <p><strong>Questions ?</strong> N'hésitez pas à nous <a href="/pages/contact">contacter</a> !</p>
</div>
        `.trim()
      },

      // Page Politique de Confidentialité
      {
        title: 'Politique de Confidentialité',
        handle: 'politique-confidentialite',
        content: `
<div class="page-content">
  <h1>Politique de Confidentialité</h1>
  
  <p><em>Dernière mise à jour : ${new Date().toLocaleDateString('fr-FR')}</em></p>
  
  <h2>1. Collecte des Informations</h2>
  <p>Nous collectons les informations que vous nous fournissez directement lors de :</p>
  <ul>
    <li>La création d'un compte</li>
    <li>Une commande</li>
    <li>L'inscription à notre newsletter</li>
    <li>Le contact via nos formulaires</li>
  </ul>
  
  <h2>2. Utilisation des Informations</h2>
  <p>Nous utilisons vos informations pour :</p>
  <ul>
    <li>Traiter vos commandes</li>
    <li>Vous contacter concernant votre compte ou vos commandes</li>
    <li>Améliorer nos services</li>
    <li>Vous envoyer des informations marketing (avec votre consentement)</li>
  </ul>
  
  <h2>3. Protection des Données</h2>
  <p>Nous mettons en œuvre des mesures de sécurité appropriées pour protéger vos informations personnelles contre tout accès non autorisé, modification, divulgation ou destruction.</p>
  
  <h2>4. Partage des Informations</h2>
  <p>Nous ne vendons, n'échangeons ni ne louons vos informations personnelles à des tiers, sauf dans les cas suivants :</p>
  <ul>
    <li>Avec votre consentement explicite</li>
    <li>Pour respecter la loi ou une procédure judiciaire</li>
    <li>Avec nos prestataires de services (livraison, paiement)</li>
  </ul>
  
  <h2>5. Vos Droits</h2>
  <p>Conformément au RGPD, vous disposez des droits suivants :</p>
  <ul>
    <li>Droit d'accès à vos données</li>
    <li>Droit de rectification</li>
    <li>Droit d'effacement</li>
    <li>Droit à la portabilité</li>
    <li>Droit d'opposition</li>
  </ul>
  
  <h2>6. Cookies</h2>
  <p>Notre site utilise des cookies pour améliorer votre expérience. Vous pouvez configurer votre navigateur pour refuser les cookies, mais cela peut affecter certaines fonctionnalités.</p>
  
  <h2>7. Contact</h2>
  <p>Pour toute question concernant cette politique, contactez-nous via notre <a href="/pages/contact">page de contact</a>.</p>
</div>
        `.trim()
      }
    ];
  }

  /**
   * Générer un handle à partir d'un titre
   */
  private generateHandle(title: string): string {
    return title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // Supprimer les accents
      .replace(/[^a-z0-9\s-]/g, '') // Garder seulement alphanumériques, espaces et tirets
      .replace(/\s+/g, '-') // Remplacer espaces par tirets
      .replace(/-+/g, '-') // Éviter tirets multiples
      .replace(/^-|-$/g, ''); // Supprimer tirets en début/fin
  }

  /**
   * Obtenir les statistiques des pages
   */
  async getPageStats(): Promise<{
    totalPages: number;
    publishedPages: number;
    draftPages: number;
  }> {
    const query = `
      query {
        pages(first: 100) {
          edges {
            node {
              id
              isPublished
            }
          }
        }
      }
    `;

    try {
      const response = await this.admin.graphql(query);
      const pages = response.body.data.pages.edges.map((e: any) => e.node);
      
      const totalPages = pages.length;
      const publishedPages = pages.filter((p: any) => p.isPublished).length;
      const draftPages = totalPages - publishedPages;

      return {
        totalPages,
        publishedPages,
        draftPages
      };
    } catch (error) {
      console.error('Erreur récupération stats pages:', error);
      return {
        totalPages: 0,
        publishedPages: 0,
        draftPages: 0
      };
    }
  }

  /**
   * Supprimer une page
   */
  async deletePage(pageId: string): Promise<boolean> {
    const mutation = `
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

    try {
      const response = await this.admin.graphql(mutation, {
        variables: { id: pageId }
      });

      const result = response.body.data.pageDelete;
      
      if (result.userErrors && result.userErrors.length > 0) {
        console.error('Erreur suppression page:', result.userErrors);
        return false;
      }

      return !!result.deletedPageId;
    } catch (error) {
      console.error('Erreur GraphQL suppression page:', error);
      return false;
    }
  }
}

/**
 * Factory pour créer une instance du service Pages
 */
export function createPagesService(admin: any, shopDomain: string) {
  return new PagesService(admin, shopDomain);
}