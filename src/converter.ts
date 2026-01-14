/**
 * Converter utilities for translating between BTCP and MCP formats
 */

import type { BTCPTool, BTCPToolResult } from './types.js';

/**
 * MCP Tool format
 */
export interface MCPTool {
  name: string;
  description?: string;
  inputSchema: {
    type: 'object';
    properties?: Record<string, unknown>;
    required?: string[];
  };
}

/**
 * MCP text content item
 */
export interface MCPTextContent {
  type: 'text';
  text: string;
}

/**
 * MCP image content item
 */
export interface MCPImageContent {
  type: 'image';
  data: string;
  mimeType: string;
}

/**
 * MCP Tool call result content item
 */
export type MCPContentItem = MCPTextContent | MCPImageContent;

/**
 * MCP Tool call result
 */
export interface MCPToolResult {
  content: MCPContentItem[];
  isError?: boolean;
}

/**
 * Convert BTCP tools to MCP format
 */
export function convertBTCPToolsToMCP(btcpTools: BTCPTool[]): MCPTool[] {
  return btcpTools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema || {
      type: 'object' as const,
      properties: {},
      required: [],
    },
  }));
}

/**
 * Convert a single BTCP tool to MCP format
 */
export function convertBTCPToolToMCP(tool: BTCPTool): MCPTool {
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema || {
      type: 'object' as const,
      properties: {},
      required: [],
    },
  };
}

/**
 * Convert BTCP tool result to MCP format
 */
export function convertBTCPResultToMCP(result: BTCPToolResult): MCPToolResult {
  const content: MCPContentItem[] = [];

  if (result.error) {
    return {
      content: [{ type: 'text' as const, text: result.error }],
      isError: true,
    };
  }

  if (result.isError) {
    const errorText =
      typeof result.content === 'string'
        ? result.content
        : JSON.stringify(result.content, null, 2);
    return {
      content: [{ type: 'text' as const, text: errorText }],
      isError: true,
    };
  }

  // Handle different content types
  const contentValue = result.content;

  if (contentValue === undefined || contentValue === null) {
    content.push({ type: 'text' as const, text: 'Success' });
  } else if (typeof contentValue === 'string') {
    content.push({ type: 'text' as const, text: contentValue });
  } else if (typeof contentValue === 'object') {
    // Check if it's an array of content items
    if (Array.isArray(contentValue)) {
      for (const item of contentValue) {
        if (isTextContent(item)) {
          content.push({ type: 'text' as const, text: item.text });
        } else if (isImageContent(item)) {
          content.push({
            type: 'image' as const,
            data: item.data,
            mimeType: item.mimeType,
          });
        } else if (typeof item === 'string') {
          content.push({ type: 'text' as const, text: item });
        } else {
          content.push({ type: 'text' as const, text: JSON.stringify(item, null, 2) });
        }
      }
    } else if (isTextContent(contentValue)) {
      content.push({ type: 'text' as const, text: contentValue.text });
    } else if (isImageContent(contentValue)) {
      content.push({
        type: 'image' as const,
        data: contentValue.data,
        mimeType: contentValue.mimeType,
      });
    } else {
      // Generic object - serialize to JSON
      content.push({ type: 'text' as const, text: JSON.stringify(contentValue, null, 2) });
    }
  } else {
    // Primitive value
    content.push({ type: 'text' as const, text: String(contentValue) });
  }

  return { content, isError: false };
}

/**
 * Type guard for text content
 */
function isTextContent(item: unknown): item is { type: 'text'; text: string } {
  return (
    typeof item === 'object' &&
    item !== null &&
    'type' in item &&
    (item as Record<string, unknown>).type === 'text' &&
    'text' in item &&
    typeof (item as Record<string, unknown>).text === 'string'
  );
}

/**
 * Type guard for image content
 */
function isImageContent(
  item: unknown
): item is { type: 'image'; data: string; mimeType: string } {
  return (
    typeof item === 'object' &&
    item !== null &&
    'type' in item &&
    (item as Record<string, unknown>).type === 'image' &&
    'data' in item &&
    'mimeType' in item
  );
}

/**
 * Convert MCP tool call arguments to BTCP format
 * Currently a pass-through as formats are compatible
 */
export function convertMCPArgsToBTCP(
  args: Record<string, unknown>
): Record<string, unknown> {
  return args;
}
