/**
 * Système de logging conditionnel
 * @module utils/logger
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug: (message: string, ...args: any[]) => void;
  info: (message: string, ...args: any[]) => void;
  warn: (message: string, ...args: any[]) => void;
  error: (message: string, ...args: any[]) => void;
  log: (message: string, ...args: any[]) => void;
}

class AppLogger implements Logger {
  private isDev = process.env.NODE_ENV === 'development';
  private minLevel: LogLevel = this.isDev ? 'debug' : 'warn';

  private shouldLog(level: LogLevel): boolean {
    const levels = ['debug', 'info', 'warn', 'error'];
    const currentLevelIndex = levels.indexOf(this.minLevel);
    const messageLevelIndex = levels.indexOf(level);
    
    return messageLevelIndex >= currentLevelIndex;
  }

  debug(message: string, ...args: any[]): void {
    if (this.shouldLog('debug')) {
      console.log(`[DEBUG] ${message}`, ...args);
    }
  }

  info(message: string, ...args: any[]): void {
    if (this.shouldLog('info')) {
      console.log(`[INFO] ${message}`, ...args);
    }
  }

  warn(message: string, ...args: any[]): void {
    if (this.shouldLog('warn')) {
      console.warn(`[WARN] ${message}`, ...args);
    }
  }

  error(message: string, ...args: any[]): void {
    if (this.shouldLog('error')) {
      console.error(`[ERROR] ${message}`, ...args);
    }
  }

  log(message: string, ...args: any[]): void {
    // Alias pour debug en dev, info en prod
    if (this.isDev) {
      this.debug(message, ...args);
    } else {
      this.info(message, ...args);
    }
  }
}

export const logger = new AppLogger();

// Helper pour créer un logger avec préfixe
export function createLogger(prefix: string): Logger {
  return {
    debug: (message: string, ...args: any[]) => logger.debug(`[${prefix}] ${message}`, ...args),
    info: (message: string, ...args: any[]) => logger.info(`[${prefix}] ${message}`, ...args),
    warn: (message: string, ...args: any[]) => logger.warn(`[${prefix}] ${message}`, ...args),
    error: (message: string, ...args: any[]) => logger.error(`[${prefix}] ${message}`, ...args),
    log: (message: string, ...args: any[]) => logger.log(`[${prefix}] ${message}`, ...args),
  };
}