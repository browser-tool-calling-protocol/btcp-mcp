/**
 * BTCP Agent Client
 *
 * Connects to a BTCP server as an agent to list and call browser tools.
 * Uses SSE for server→client communication and HTTP POST for client→server.
 */

import EventSource from 'eventsource';
import type {
  BTCPAgentConfig,
  BTCPTool,
  BTCPToolResult,
  JSONRPCRequest,
  JSONRPCResponse,
  BTCPAgentEvent,
  EventListener,
} from './types.js';

const DEFAULT_CONFIG: Partial<BTCPAgentConfig> = {
  serverUrl: 'http://localhost:8765',
  debug: false,
  connectionTimeout: 10000,
  autoReconnect: true,
  maxReconnectAttempts: 5,
  reconnectDelay: 1000,
};

export class BTCPAgent {
  private config: Required<BTCPAgentConfig>;
  private eventSource: EventSource | null = null;
  private connected = false;
  private reconnectAttempts = 0;
  private requestId = 0;
  private pendingRequests = new Map<
    string | number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
      timeout: NodeJS.Timeout;
    }
  >();
  private eventListeners = new Map<BTCPAgentEvent, Set<EventListener>>();
  private cachedTools: BTCPTool[] = [];

  constructor(config: BTCPAgentConfig) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
    } as Required<BTCPAgentConfig>;
  }

  /**
   * Connect to the BTCP server
   */
  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }

    return new Promise((resolve, reject) => {
      const { serverUrl, sessionId, connectionTimeout } = this.config;
      const url = `${serverUrl}/agent/events?sessionId=${encodeURIComponent(sessionId)}`;

      this.debug(`Connecting to BTCP server: ${url}`);

      const timeout = setTimeout(() => {
        if (this.eventSource) {
          this.eventSource.close();
          this.eventSource = null;
        }
        reject(new Error(`Connection timeout after ${connectionTimeout}ms`));
      }, connectionTimeout);

      this.eventSource = new EventSource(url);

      this.eventSource.onopen = () => {
        clearTimeout(timeout);
        this.connected = true;
        this.reconnectAttempts = 0;
        this.debug('Connected to BTCP server');
        this.emit('connect', undefined);
        resolve();
      };

      this.eventSource.onerror = (error) => {
        clearTimeout(timeout);
        this.debug('SSE error:', error);

        if (!this.connected) {
          reject(new Error('Failed to connect to BTCP server'));
          return;
        }

        this.handleDisconnect();
      };

      this.eventSource.onmessage = (event) => {
        this.handleMessage(event.data);
      };

      // Listen for specific event types
      this.eventSource.addEventListener('response', (event: MessageEvent) => {
        this.handleMessage(event.data);
      });

      this.eventSource.addEventListener('tools_updated', () => {
        this.debug('Tools updated notification received');
        this.emit('tools_updated', undefined);
        // Clear cached tools so they're refreshed on next listTools call
        this.cachedTools = [];
      });
    });
  }

  /**
   * Disconnect from the BTCP server
   */
  disconnect(): void {
    this.debug('Disconnecting from BTCP server');

    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }

    this.connected = false;

    // Reject all pending requests
    for (const [id, { reject, timeout }] of this.pendingRequests) {
      clearTimeout(timeout);
      reject(new Error('Disconnected from server'));
    }
    this.pendingRequests.clear();

    this.emit('disconnect', undefined);
  }

  /**
   * Check if connected to the server
   */
  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Get the session ID
   */
  getSessionId(): string {
    return this.config.sessionId;
  }

  /**
   * List available tools from the BTCP server
   */
  async listTools(): Promise<BTCPTool[]> {
    if (this.cachedTools.length > 0) {
      return this.cachedTools;
    }

    const response = await this.sendRequest('tools/list', {});
    const result = response as { tools?: BTCPTool[] };
    this.cachedTools = result.tools || [];
    return this.cachedTools;
  }

  /**
   * Call a tool on the BTCP server
   */
  async callTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<BTCPToolResult> {
    const response = await this.sendRequest('tools/call', {
      name,
      arguments: args,
    });
    return response as BTCPToolResult;
  }

  /**
   * Subscribe to an event
   */
  on<T = unknown>(event: BTCPAgentEvent, listener: EventListener<T>): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(listener as EventListener);
  }

  /**
   * Unsubscribe from an event
   */
  off<T = unknown>(event: BTCPAgentEvent, listener: EventListener<T>): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(listener as EventListener);
    }
  }

  /**
   * Send a JSON-RPC request to the server
   */
  private async sendRequest(
    method: string,
    params: unknown
  ): Promise<unknown> {
    if (!this.connected) {
      throw new Error('Not connected to BTCP server');
    }

    const id = ++this.requestId;
    const request: JSONRPCRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request timeout for method: ${method}`));
      }, this.config.connectionTimeout);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      this.sendHTTPRequest(request).catch((error) => {
        clearTimeout(timeout);
        this.pendingRequests.delete(id);
        reject(error);
      });
    });
  }

  /**
   * Send an HTTP POST request to the server
   */
  private async sendHTTPRequest(request: JSONRPCRequest): Promise<void> {
    const { serverUrl, sessionId } = this.config;
    const url = `${serverUrl}/agent/message?sessionId=${encodeURIComponent(sessionId)}`;

    this.debug(`Sending request: ${request.method}`, request.params);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status} ${response.statusText}`);
    }
  }

  /**
   * Handle incoming SSE message
   */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data) as JSONRPCResponse;
      this.debug('Received message:', message);

      if (message.id !== undefined) {
        const pending = this.pendingRequests.get(message.id);
        if (pending) {
          clearTimeout(pending.timeout);
          this.pendingRequests.delete(message.id);

          if (message.error) {
            pending.reject(
              new Error(message.error.message || 'Unknown error')
            );
          } else {
            pending.resolve(message.result);
          }
        }
      }
    } catch (error) {
      this.debug('Failed to parse message:', error);
    }
  }

  /**
   * Handle disconnection
   */
  private handleDisconnect(): void {
    this.connected = false;
    this.emit('disconnect', undefined);

    if (
      this.config.autoReconnect &&
      this.reconnectAttempts < this.config.maxReconnectAttempts
    ) {
      this.reconnectAttempts++;
      const delay = this.config.reconnectDelay * this.reconnectAttempts;
      this.debug(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
      this.emit('reconnecting', { attempt: this.reconnectAttempts, delay });

      setTimeout(() => {
        this.connect().catch((error) => {
          this.debug('Reconnection failed:', error);
          this.emit('error', error);
        });
      }, delay);
    }
  }

  /**
   * Emit an event to listeners
   */
  private emit(event: BTCPAgentEvent, data: unknown): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const listener of listeners) {
        try {
          listener(data);
        } catch (error) {
          this.debug(`Error in event listener for ${event}:`, error);
        }
      }
    }
  }

  /**
   * Debug logging
   */
  private debug(...args: unknown[]): void {
    if (this.config.debug) {
      console.error('[BTCPAgent]', ...args);
    }
  }
}
