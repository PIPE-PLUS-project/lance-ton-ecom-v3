import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import {
  Card,
  Layout,
  Page,
  Text,
  BlockStack,
  InlineStack,
  Badge,
  Button,
  Banner,
  Box,
  Divider,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { trackingService } from "../services/tracking.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  
  // Initialiser le tracking pour cette boutique
  await trackingService.initializeShopTracking(session.shop);
  
  // Récupérer les données de tracking
  const tracking = await trackingService.getShopTracking(session.shop);
  const globalStats = await trackingService.getGlobalStats();
  
  // Récupérer quelques stats Shopify basiques
  try {
    const shopQuery = `
      query {
        shop {
          name
          email
          myshopifyDomain
          plan {
            displayName
          }
        }
        products(first: 5) {
          edges {
            node {
              id
              title
              createdAt
            }
          }
        }
        collections(first: 3) {
          edges {
            node {
              id
              title
              handle
            }
          }
        }
      }
    `;
    
    const response = await admin.graphql(shopQuery);
    const shopData = response.body.data;
    
    return json({
      shop: shopData.shop,
      products: shopData.products.edges,
      collections: shopData.collections.edges,
      tracking,
      globalStats,
      apiKey: process.env.SHOPIFY_API_KEY || ""
    });
  } catch (error) {
    console.error('Error fetching shop data:', error);
    return json({
      shop: { name: 'Boutique', myshopifyDomain: session.shop },
      products: [],
      collections: [],
      tracking,
      globalStats,
      apiKey: process.env.SHOPIFY_API_KEY || ""
    });
  }
};

export default function Index() {
  const { shop, products, collections, tracking, globalStats } = useLoaderData<typeof loader>();

  const hasInstallation = !!tracking?.installationId;
  const hasProducts = products.length > 0;
  const hasCollections = collections.length > 0;

  return (
    <Page title={`Lance ton E-com v3 - ${shop.name}`}>
      <Layout>
        {/* Status Banner */}
        <Layout.Section>
          {hasInstallation ? (
            <Banner tone="success" title="Installation détectée">
              <Text as="p">
                Installation ID: <strong>{tracking.installationId}</strong>
              </Text>
              <Text as="p">
                Dernière activité: {tracking.lastActivity ? 
                  new Date(tracking.lastActivity).toLocaleString('fr-FR') : 'Inconnue'}
              </Text>
            </Banner>
          ) : (
            <Banner tone="info" title="Prêt pour l'installation automatique">
              <Text as="p">
                Utilisez l'API d'installation pour configurer automatiquement votre boutique avec produits, collections et pages.
              </Text>
            </Banner>
          )}
        </Layout.Section>

        <Layout.Section>
          <InlineStack gap="400">
            {/* Stats principales */}
            <Card>
              <BlockStack gap="200">
                <Text variant="headingMd" as="h3">📊 Statistiques de la boutique</Text>
                <Divider />
                
                <InlineStack align="space-between">
                  <Text as="p">Produits</Text>
                  <Badge tone={hasProducts ? "success" : "attention"}>
                    {products.length}
                  </Badge>
                </InlineStack>
                
                <InlineStack align="space-between">
                  <Text as="p">Collections</Text>
                  <Badge tone={hasCollections ? "success" : "attention"}>
                    {collections.length}
                  </Badge>
                </InlineStack>
                
                <InlineStack align="space-between">
                  <Text as="p">Plan Shopify</Text>
                  <Badge>{shop.plan?.displayName || 'Basic'}</Badge>
                </InlineStack>
                
                <InlineStack align="space-between">
                  <Text as="p">LTE App</Text>
                  <Badge tone="success">✅ Installée</Badge>
                </InlineStack>
              </BlockStack>
            </Card>

            {/* Actions rapides */}
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h3">⚡ Actions rapides</Text>
                <Divider />
                
                <BlockStack gap="200">
                  <Button
                    variant="primary"
                    url="/api/install"
                    external
                    fullWidth
                  >
                    📖 Documentation API Installation
                  </Button>
                  
                  <Button
                    url={`https://${shop.myshopifyDomain}/admin/products`}
                    external
                    fullWidth
                  >
                    🛍️ Gérer les produits
                  </Button>
                  
                  <Button
                    url={`https://${shop.myshopifyDomain}/admin/collections`}
                    external
                    fullWidth
                  >
                    📂 Gérer les collections
                  </Button>
                  
                  <Button
                    url={`https://${shop.myshopifyDomain}`}
                    external
                    fullWidth
                  >
                    🏪 Voir la boutique
                  </Button>
                </BlockStack>
              </BlockStack>
            </Card>
          </InlineStack>
        </Layout.Section>

        {/* Produits récents */}
        {products.length > 0 && (
          <Layout.Section>
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h3">🛍️ Produits récents</Text>
                <Divider />
                
                <BlockStack gap="200">
                  {products.map((product: any) => (
                    <Box key={product.node.id} padding="200" background="bg-surface-secondary">
                      <InlineStack align="space-between">
                        <Text as="p" fontWeight="semibold">
                          {product.node.title}
                        </Text>
                        <Text as="p" tone="subdued">
                          {new Date(product.node.createdAt).toLocaleDateString('fr-FR')}
                        </Text>
                      </InlineStack>
                    </Box>
                  ))}
                </BlockStack>
                
                <Button
                  url={`https://${shop.myshopifyDomain}/admin/products`}
                  external
                  variant="plain"
                >
                  Voir tous les produits →
                </Button>
              </BlockStack>
            </Card>
          </Layout.Section>
        )}

        {/* Collections */}
        {collections.length > 0 && (
          <Layout.Section>
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h3">📂 Collections</Text>
                <Divider />
                
                <BlockStack gap="200">
                  {collections.map((collection: any) => (
                    <Box key={collection.node.id} padding="200" background="bg-surface-secondary">
                      <InlineStack align="space-between">
                        <Text as="p" fontWeight="semibold">
                          {collection.node.title}
                        </Text>
                        <Badge tone="info">
                          /{collection.node.handle}
                        </Badge>
                      </InlineStack>
                    </Box>
                  ))}
                </BlockStack>
                
                <Button
                  url={`https://${shop.myshopifyDomain}/admin/collections`}
                  external
                  variant="plain"
                >
                  Voir toutes les collections →
                </Button>
              </BlockStack>
            </Card>
          </Layout.Section>
        )}

        {/* API Information */}
        <Layout.Section>
          <Card>
            <BlockStack gap="300">
              <Text variant="headingMd" as="h3">🚀 API Lance ton E-com v3</Text>
              <Divider />
              
              <BlockStack gap="300">
                <Box>
                  <Text as="p" fontWeight="semibold">🔧 Installation automatique</Text>
                  <Text as="p" tone="subdued">
                    POST /api/install - Installer produits, collections, pages automatiquement par niche
                  </Text>
                </Box>
                
                <Box>
                  <Text as="p" fontWeight="semibold">📊 Tracking</Text>
                  <Text as="p" tone="subdued">
                    GET/POST /api/tracking - Suivre les installations et interactions utilisateurs
                  </Text>
                </Box>
                
                <Box>
                  <Text as="p" fontWeight="semibold">🧹 Reset</Text>
                  <Text as="p" tone="subdued">
                    POST /api/reset - Nettoyer la boutique (produits, collections, pages)
                  </Text>
                </Box>
                
                <Box padding="300" background="bg-surface-secondary">
                  <Text as="p" variant="bodyMd">
                    <strong>Architecture v3:</strong> Shopify CLI native • Services modulaires • 
                    Prisma + SQLite • Support 9 niches • Notifications GoHighLevel • Auth sécurisée
                  </Text>
                </Box>
              </BlockStack>
            </BlockStack>
          </Card>
        </Layout.Section>

        {/* Stats globales */}
        {globalStats && (
          <Layout.Section>
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h3">🌍 Statistiques globales LTE</Text>
                <Divider />
                
                <InlineStack gap="400">
                  <Box>
                    <Text as="p" variant="bodyLg" fontWeight="semibold">
                      {globalStats.totalShops}
                    </Text>
                    <Text as="p" tone="subdued">Boutiques trackées</Text>
                  </Box>
                  
                  <Box>
                    <Text as="p" variant="bodyLg" fontWeight="semibold">
                      {globalStats.installedShops}
                    </Text>
                    <Text as="p" tone="subdued">Apps installées</Text>
                  </Box>
                  
                  <Box>
                    <Text as="p" variant="bodyLg" fontWeight="semibold">
                      {globalStats.totalInstallations}
                    </Text>
                    <Text as="p" tone="subdued">Installations complètes</Text>
                  </Box>
                  
                  <Box>
                    <Text as="p" variant="bodyLg" fontWeight="semibold">
                      {globalStats.completedOnboarding}
                    </Text>
                    <Text as="p" tone="subdued">Onboarding terminés</Text>
                  </Box>
                </InlineStack>
              </BlockStack>
            </Card>
          </Layout.Section>
        )}

        {/* Informations de développement */}
        <Layout.Section>
          <Card>
            <BlockStack gap="300">
              <Text variant="headingMd" as="h3">⚙️ Informations techniques</Text>
              <Divider />
              
              <InlineStack gap="600">
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Framework</Text>
                    <Badge>Remix</Badge>
                  </InlineStack>
                  
                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Base de données</Text>
                    <Badge>Prisma + SQLite</Badge>
                  </InlineStack>
                  
                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Authentification</Text>
                    <Badge tone="success">Shopify CLI Native</Badge>
                  </InlineStack>
                </BlockStack>
                
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Interface</Text>
                    <Badge>Polaris + App Bridge</Badge>
                  </InlineStack>
                  
                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">API</Text>
                    <Badge>GraphQL Admin</Badge>
                  </InlineStack>
                  
                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Version LTE</Text>
                    <Badge tone="info">v3.0</Badge>
                  </InlineStack>
                </BlockStack>
              </InlineStack>
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
