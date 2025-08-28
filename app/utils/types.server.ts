/**
 * Types génériques partagés pour éviter les duplications
 */

// Type générique pour tous les résultats de service
export interface ServiceResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  details?: any;
  stats?: {
    total?: number;
    created?: number;
    updated?: number;
    failed?: number;
    duration?: number;
  };
}

// Type pour les résultats d'import des services Shopify
export interface ImportResult extends ServiceResult {
  stats: {
    total: number;
    created: number;
    failed: number;
    duration: number;
  };
}

// Configuration de base pour les services externes
export interface ExternalServiceConfig {
  isConfigured: boolean;
  serviceName: string;
  requiredEnvVars: string[];
}

// Type pour les erreurs standardisées
export interface ServiceError {
  code: string;
  message: string;
  details?: any;
  timestamp: Date;
}

// Type pour les options de pagination
export interface PaginationOptions {
  limit?: number;
  offset?: number;
  cursor?: string;
}

// Type pour les résultats paginés
export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}