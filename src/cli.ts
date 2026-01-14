#!/usr/bin/env node
/**
 * BTCP-MCP CLI
 *
 * Command-line interface for starting the BTCP-MCP bridge server.
 */

import { createServer } from './server.js';
import type { BTCPMCPConfig } from './types.js';

const HELP_TEXT = `
btcp-mcp - Bridge Browser Tool Calling Protocol (BTCP) to Model Context Protocol (MCP)

Usage:
  btcp-mcp --session <session-id> [options]
  btcp-mcp -s <session-id> [options]

Required:
  -s, --session <id>     BTCP session ID to connect to

Options:
  -u, --url <url>        BTCP server URL (default: http://localhost:8765)
  -n, --name <name>      MCP server name (default: btcp-mcp)
  -v, --version <ver>    MCP server version (default: 0.1.0)
  -d, --debug            Enable debug logging
  -h, --help             Show this help message

Environment Variables:
  BTCP_SERVER_URL        BTCP server URL (overridden by --url)
  BTCP_SESSION_ID        BTCP session ID (overridden by --session)
  BTCP_DEBUG             Enable debug logging (set to "true" or "1")

Examples:
  # Basic usage with a session ID
  btcp-mcp --session my-session

  # Connect to a custom BTCP server
  btcp-mcp --session my-session --url http://my-server:8765

  # Enable debug logging
  btcp-mcp --session my-session --debug

Claude Desktop Configuration:
  Add to your claude_desktop_config.json:

  {
    "mcpServers": {
      "browser-tools": {
        "command": "npx",
        "args": ["btcp-mcp", "--session", "my-session"]
      }
    }
  }
`;

interface ParsedArgs {
  sessionId?: string;
  serverUrl?: string;
  serverName?: string;
  serverVersion?: string;
  debug?: boolean;
  help?: boolean;
}

function parseArgs(args: string[]): ParsedArgs {
  const parsed: ParsedArgs = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case '-s':
      case '--session':
        parsed.sessionId = nextArg;
        i++;
        break;
      case '-u':
      case '--url':
        parsed.serverUrl = nextArg;
        i++;
        break;
      case '-n':
      case '--name':
        parsed.serverName = nextArg;
        i++;
        break;
      case '-v':
      case '--version':
        parsed.serverVersion = nextArg;
        i++;
        break;
      case '-d':
      case '--debug':
        parsed.debug = true;
        break;
      case '-h':
      case '--help':
        parsed.help = true;
        break;
    }
  }

  return parsed;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.error(HELP_TEXT);
    process.exit(0);
  }

  // Get configuration from args and environment
  const sessionId =
    args.sessionId || process.env.BTCP_SESSION_ID;
  const serverUrl =
    args.serverUrl || process.env.BTCP_SERVER_URL || 'http://localhost:8765';
  const debug =
    args.debug ||
    process.env.BTCP_DEBUG === 'true' ||
    process.env.BTCP_DEBUG === '1';

  if (!sessionId) {
    console.error('Error: Session ID is required');
    console.error('Use --session <id> or set BTCP_SESSION_ID environment variable');
    console.error('Run with --help for more information');
    process.exit(1);
  }

  const config: BTCPMCPConfig = {
    btcp: {
      sessionId,
      serverUrl,
      debug,
      autoReconnect: true,
      maxReconnectAttempts: 5,
      connectionTimeout: 10000,
      reconnectDelay: 1000,
    },
    mcp: {
      name: args.serverName || 'btcp-mcp',
      version: args.serverVersion || '0.1.0',
    },
  };

  if (debug) {
    console.error('[BTCP-MCP] Starting with config:', {
      sessionId,
      serverUrl,
      serverName: config.mcp?.name,
      serverVersion: config.mcp?.version,
    });
  }

  try {
    const server = await createServer(config);

    // Handle graceful shutdown
    const shutdown = async () => {
      if (debug) {
        console.error('[BTCP-MCP] Shutting down...');
      }
      await server.stop();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    if (debug) {
      console.error('[BTCP-MCP] Server running. Press Ctrl+C to stop.');
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: Failed to start server: ${message}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
