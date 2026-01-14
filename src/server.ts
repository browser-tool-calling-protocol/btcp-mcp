/**
 * BTCP-MCP Server
 *
 * An MCP server that bridges Browser Tool Calling Protocol (BTCP) to
 * Model Context Protocol (MCP), exposing browser tools to MCP clients.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { BTCPAgent } from './btcp-agent.js';
import {
  convertBTCPToolsToMCP,
  convertBTCPResultToMCP,
  convertMCPArgsToBTCP,
  type MCPTool,
} from './converter.js';
import type { BTCPMCPConfig } from './types.js';

export class BTCPMCPServer {
  private mcpServer: McpServer;
  private btcpAgent: BTCPAgent;
  private config: BTCPMCPConfig;
  private registeredTools: Set<string> = new Set();

  constructor(config: BTCPMCPConfig) {
    this.config = config;
    this.btcpAgent = new BTCPAgent(config.btcp);

    const serverName = config.mcp?.name || 'btcp-mcp';
    const serverVersion = config.mcp?.version || '0.1.0';

    this.mcpServer = new McpServer({
      name: serverName,
      version: serverVersion,
    });

    // Listen for tool updates from BTCP
    this.btcpAgent.on('tools_updated', () => {
      this.debug('BTCP tools updated, refreshing...');
      this.refreshTools().catch((error) => {
        this.debug('Failed to refresh tools:', error);
      });
    });
  }

  /**
   * Start the MCP server
   */
  async start(): Promise<void> {
    // Connect to BTCP server first
    this.debug('Connecting to BTCP server...');
    await this.btcpAgent.connect();
    this.debug('Connected to BTCP server');

    // Fetch and register BTCP tools as MCP tools
    await this.refreshTools();

    // Start the MCP server with stdio transport
    this.debug('Starting MCP server with stdio transport...');
    const transport = new StdioServerTransport();
    await this.mcpServer.connect(transport);
    this.debug('MCP server started');
  }

  /**
   * Stop the server
   */
  async stop(): Promise<void> {
    this.debug('Stopping server...');
    this.btcpAgent.disconnect();
    await this.mcpServer.close();
    this.debug('Server stopped');
  }

  /**
   * Refresh tools from BTCP server and register them with MCP
   */
  private async refreshTools(): Promise<void> {
    this.debug('Fetching tools from BTCP server...');
    const btcpTools = await this.btcpAgent.listTools();
    this.debug(`Found ${btcpTools.length} BTCP tools`);

    const mcpTools = convertBTCPToolsToMCP(btcpTools);

    // Register each tool with the MCP server
    for (const tool of mcpTools) {
      await this.registerTool(tool);
    }
  }

  /**
   * Register a single tool with the MCP server
   */
  private async registerTool(tool: MCPTool): Promise<void> {
    // Skip if already registered
    if (this.registeredTools.has(tool.name)) {
      this.debug(`Tool ${tool.name} already registered, skipping`);
      return;
    }

    this.debug(`Registering tool: ${tool.name}`);

    // Build Zod schema from JSON Schema
    const zodSchema = this.buildZodSchema(tool.inputSchema);

    // Register the tool with a handler that forwards to BTCP
    this.mcpServer.tool(
      tool.name,
      tool.description || `BTCP tool: ${tool.name}`,
      zodSchema,
      async (args): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> => {
        this.debug(`Tool call: ${tool.name}`, args);

        try {
          const btcpArgs = convertMCPArgsToBTCP(args as Record<string, unknown>);
          const btcpResult = await this.btcpAgent.callTool(tool.name, btcpArgs);
          const mcpResult = convertBTCPResultToMCP(btcpResult);

          this.debug(`Tool result for ${tool.name}:`, mcpResult);

          // Convert to the expected format with text content only
          const textContent = mcpResult.content.map((item) => {
            if (item.type === 'text') {
              return { type: 'text' as const, text: item.text };
            }
            // For image content, describe it as text
            return { type: 'text' as const, text: `[Image: ${item.mimeType}]` };
          });

          return { content: textContent, isError: mcpResult.isError };
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          this.debug(`Tool error for ${tool.name}:`, errorMessage);
          return {
            content: [{ type: 'text' as const, text: `Error: ${errorMessage}` }],
            isError: true,
          };
        }
      }
    );

    this.registeredTools.add(tool.name);
  }

  /**
   * Build a Zod schema from JSON Schema properties
   */
  private buildZodSchema(
    inputSchema: MCPTool['inputSchema']
  ): Record<string, z.ZodTypeAny> {
    const schema: Record<string, z.ZodTypeAny> = {};
    const properties = inputSchema.properties || {};
    const required = new Set(inputSchema.required || []);

    for (const [key, value] of Object.entries(properties)) {
      let zodType = this.jsonSchemaToZod(value as Record<string, unknown>);

      // Make optional if not required
      if (!required.has(key)) {
        zodType = zodType.optional();
      }

      schema[key] = zodType;
    }

    return schema;
  }

  /**
   * Convert a JSON Schema type to Zod type
   */
  private jsonSchemaToZod(schema: Record<string, unknown>): z.ZodTypeAny {
    const type = schema.type as string;
    const description = schema.description as string | undefined;

    let zodType: z.ZodTypeAny;

    switch (type) {
      case 'string':
        zodType = z.string();
        if (schema.enum) {
          zodType = z.enum(schema.enum as [string, ...string[]]);
        }
        break;
      case 'number':
      case 'integer':
        zodType = z.number();
        break;
      case 'boolean':
        zodType = z.boolean();
        break;
      case 'array':
        const items = schema.items as Record<string, unknown> | undefined;
        if (items) {
          zodType = z.array(this.jsonSchemaToZod(items));
        } else {
          zodType = z.array(z.unknown());
        }
        break;
      case 'object':
        const properties = schema.properties as
          | Record<string, Record<string, unknown>>
          | undefined;
        if (properties) {
          const shape: Record<string, z.ZodTypeAny> = {};
          const required = new Set((schema.required as string[]) || []);
          for (const [key, value] of Object.entries(properties)) {
            let propType = this.jsonSchemaToZod(value);
            if (!required.has(key)) {
              propType = propType.optional();
            }
            shape[key] = propType;
          }
          zodType = z.object(shape);
        } else {
          zodType = z.record(z.unknown());
        }
        break;
      case 'null':
        zodType = z.null();
        break;
      default:
        // Handle union types or unknown types
        if (Array.isArray(type)) {
          const types = type.map((t) =>
            this.jsonSchemaToZod({ ...schema, type: t })
          );
          zodType = z.union(types as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]]);
        } else {
          zodType = z.unknown();
        }
    }

    // Add description if present
    if (description) {
      zodType = zodType.describe(description);
    }

    return zodType;
  }

  /**
   * Debug logging (writes to stderr to avoid corrupting stdio transport)
   */
  private debug(...args: unknown[]): void {
    if (this.config.btcp.debug) {
      console.error('[BTCP-MCP]', ...args);
    }
  }
}

/**
 * Create and start a BTCP-MCP server
 */
export async function createServer(config: BTCPMCPConfig): Promise<BTCPMCPServer> {
  const server = new BTCPMCPServer(config);
  await server.start();
  return server;
}
