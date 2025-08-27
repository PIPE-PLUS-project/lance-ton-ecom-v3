/**
 * Configuration des niches et thèmes - Version simplifiée
 * @module utils/constants
 */

// Types de base
export interface NicheConfig {
  productType: string;
  weight: number;
  weightUnit: string;
  themes: Record<string, ThemeConfig>;
}

export interface ThemeConfig {
  name: string;
  products: {
    csv_50: { name: string; file_id: string };
    csv_15: { name: string; file_id: string };
  };
  images: {
    name: string;
    drive_folder_id: string;
  };
  theme: {
    name: string;
    zip_file_id: string;
  };
}

// Mapping emojis vers noms de niches
export const EMOJI_TO_NICHE_MAP: Record<string, string> = {
  '🟥': 'BEAUTÉ',
  '🟦': 'BÉBÉ', 
  '🟩': 'FITNESS',
  '🟪': 'GAMING',
  '🟨': 'MOBILIER',
  '🟧': 'ANIMAUX',
  '⬛': 'MONTRE',
  '🟫': 'LUNETTES',
  '⬜': 'ACCESSOIRES VOITURE',
};

// Liste des niches supportées
export const SUPPORTED_NICHES = [
  'BEAUTÉ',
  'BÉBÉ',
  'FITNESS', 
  'GAMING',
  'MOBILIER',
  'ANIMAUX',
  'MONTRE',
  'LUNETTES',
  'ACCESSOIRES VOITURE'
] as const;

export type SupportedNiche = typeof SUPPORTED_NICHES[number];

// Configuration des niches (version simplifiée - sera étendue)
export const NICHES_DATA: Record<SupportedNiche, NicheConfig> = {
  'BEAUTÉ': {
    productType: 'Beauté & Cosmétiques',
    weight: 200,
    weightUnit: 'g',
    themes: {
      theme1: {
        name: 'theme1',
        products: {
          csv_50: { name: 'Beauté 50 produits.csv', file_id: 'beaute_50_id' },
          csv_15: { name: 'Beauté 15 produits.csv', file_id: 'beaute_15_id' }
        },
        images: { name: 'Images', drive_folder_id: 'beaute_images_id' },
        theme: { name: 'theme-beaute.zip', zip_file_id: 'theme_beaute_id' }
      }
    }
  },
  'ACCESSOIRES VOITURE': {
    productType: 'Automobile & Accessoires',
    weight: 300,
    weightUnit: 'g',
    themes: {
      theme1: {
        name: 'theme1',
        products: {
          csv_50: { name: 'Accessoires voiture 50 produits.csv', file_id: 'voiture_50_id' },
          csv_15: { name: 'Accessoires voiture 15 produits.csv', file_id: 'voiture_15_id' }
        },
        images: { name: 'Images', drive_folder_id: 'voiture_images_id' },
        theme: { name: 'theme-voiture.zip', zip_file_id: 'theme_voiture_id' }
      }
    }
  },
  // Placeholder pour les autres niches - seront ajoutées plus tard
  'BÉBÉ': { productType: 'Bébé & Enfant', weight: 150, weightUnit: 'g', themes: {} },
  'FITNESS': { productType: 'Sport & Fitness', weight: 250, weightUnit: 'g', themes: {} },
  'GAMING': { productType: 'Gaming & Tech', weight: 200, weightUnit: 'g', themes: {} },
  'MOBILIER': { productType: 'Maison & Mobilier', weight: 1000, weightUnit: 'g', themes: {} },
  'ANIMAUX': { productType: 'Animaux & Accessoires', weight: 200, weightUnit: 'g', themes: {} },
  'MONTRE': { productType: 'Montres & Bijoux', weight: 100, weightUnit: 'g', themes: {} },
  'LUNETTES': { productType: 'Lunettes & Accessoires', weight: 100, weightUnit: 'g', themes: {} }
};

// Formules supportées
export const SUPPORTED_FORMULAS = ['15', '50'] as const;
export type SupportedFormula = typeof SUPPORTED_FORMULAS[number];

// Utilitaires
export function cleanNiche(nicheWithEmoji: string): SupportedNiche {
  if (!nicheWithEmoji || typeof nicheWithEmoji !== 'string') {
    throw new Error('Niche invalide');
  }

  // Supprimer les emojis et espaces
  const cleanedNiche = nicheWithEmoji
    .replace(/^[\u{1F000}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}⬛⬜🟥🟦🟩🟧🟨🟪🟫][\u{FE00}-\u{FE0F}]?\s*/gu, '')
    .trim() as SupportedNiche;

  if (!SUPPORTED_NICHES.includes(cleanedNiche)) {
    throw new Error(`Niche non supportée: ${cleanedNiche}`);
  }

  return cleanedNiche;
}

export function getShopDomainFromAdmin(admin: any): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!admin?.graphql) {
      reject(new Error('Admin GraphQL non disponible'));
      return;
    }

    admin.graphql(`{ shop { myshopifyDomain } }`)
      .then((response: any) => {
        const shopDomain = response.body?.data?.shop?.myshopifyDomain;
        if (!shopDomain) {
          reject(new Error('Impossible de récupérer le domaine de la boutique'));
          return;
        }
        resolve(shopDomain);
      })
      .catch(reject);
  });
}