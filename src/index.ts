/**
 * btcp-mcp
 *
 * An MCP server that bridges Browser Tool Calling Protocol (BTCP) to
 * Model Context Protocol (MCP), enabling AI agents to access browser
 * tools through the MCP interface.
 *
 * @example
 * ```typescript
 * import { createServer } from 'btcp-mcp';
 *
 * const server = await createServer({
 *   btcp: {
 *     sessionId: 'my-session',
 *     serverUrl: 'http://localhost:8765',
 *   },
 * });
 * ```
 */

export { BTCPMCPServer, createServer } from './server.js';
export { BTCPAgent } from './btcp-agent.js';
export {
  convertBTCPToolsToMCP,
  convertBTCPToolToMCP,
  convertBTCPResultToMCP,
  convertMCPArgsToBTCP,
  type MCPTool,
  type MCPContentItem,
  type MCPToolResult,
} from './converter.js';
export type {
  BTCPTool,
  BTCPToolResult,
  BTCPAgentConfig,
  BTCPMCPConfig,
  MCPServerConfig,
  JSONRPCRequest,
  JSONRPCResponse,
  BTCPAgentEvent,
  EventListener,
} from './types.js';
