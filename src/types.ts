/**
 * Type definitions for BTCP-MCP bridge
 */

/**
 * BTCP Tool definition as returned by the BTCP server
 */
export interface BTCPTool {
  name: string;
  description?: string;
  inputSchema?: {
    type: 'object';
    properties?: Record<string, unknown>;
    required?: string[];
  };
}

/**
 * BTCP Tool call result
 */
export interface BTCPToolResult {
  content?: unknown;
  error?: string;
  isError?: boolean;
}

/**
 * JSON-RPC request format used by BTCP
 */
export interface JSONRPCRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: unknown;
}

/**
 * JSON-RPC response format used by BTCP
 */
export interface JSONRPCResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

/**
 * Configuration options for BTCPAgent
 */
export interface BTCPAgentConfig {
  /** BTCP server URL (default: http://localhost:8765) */
  serverUrl?: string;
  /** Session ID to connect to */
  sessionId: string;
  /** Enable debug logging */
  debug?: boolean;
  /** Connection timeout in milliseconds */
  connectionTimeout?: number;
  /** Auto-reconnect on connection loss */
  autoReconnect?: boolean;
  /** Maximum reconnection attempts */
  maxReconnectAttempts?: number;
  /** Delay between reconnection attempts in milliseconds */
  reconnectDelay?: number;
}

/**
 * Configuration options for the MCP server
 */
export interface MCPServerConfig {
  /** Server name */
  name?: string;
  /** Server version */
  version?: string;
}

/**
 * Combined configuration for btcp-mcp
 */
export interface BTCPMCPConfig {
  btcp: BTCPAgentConfig;
  mcp?: MCPServerConfig;
}

/**
 * Event types emitted by BTCPAgent
 */
export type BTCPAgentEvent =
  | 'connect'
  | 'disconnect'
  | 'error'
  | 'reconnecting'
  | 'tools_updated';

/**
 * Event listener type
 */
export type EventListener<T = unknown> = (data: T) => void;
