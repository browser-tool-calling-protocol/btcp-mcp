# btcp-mcp

An MCP server that bridges [Browser Tool Calling Protocol (BTCP)](https://github.com/browser-tool-calling-protocol/btcp-specification) to [Model Context Protocol (MCP)](https://spec.modelcontextprotocol.io), enabling AI agents to access browser tools through the standard MCP interface.

## Overview

BTCP and MCP are designed to work together but remain separate protocols:

- **BTCP**: Enables AI agents to call tools within the browser through client-defined interfaces
- **MCP**: Standardizes how AI applications connect to external tools and data sources

This package bridges the two, allowing MCP-compatible AI applications (like Claude Desktop) to access browser tools exposed via BTCP.

```
┌─────────────────┐     ┌──────────────┐     ┌─────────────────┐
│  Claude Desktop │────▶│   btcp-mcp   │────▶│   BTCP Server   │
│   (MCP Client)  │◀────│ (MCP Server) │◀────│  (Browser Tools)│
└─────────────────┘     └──────────────┘     └─────────────────┘
        MCP                                        BTCP
```

## Installation

```bash
npm install btcp-mcp
```

Or run directly with npx:

```bash
npx btcp-mcp --session <session-id>
```

## Quick Start

### 1. Start a BTCP Server

First, ensure you have a BTCP server running with browser tools registered. See the [btcp-server](https://github.com/browser-tool-calling-protocol/btcp-server) documentation for setup instructions.

### 2. Configure Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "browser-tools": {
      "command": "npx",
      "args": ["btcp-mcp", "--session", "my-session"]
    }
  }
}
```

### 3. Use Browser Tools

Once configured, Claude will have access to all browser tools registered in your BTCP session.

## CLI Usage

```bash
btcp-mcp --session <session-id> [options]
```

### Required

- `-s, --session <id>` - BTCP session ID to connect to

### Options

- `-u, --url <url>` - BTCP server URL (default: `http://localhost:8765`)
- `-n, --name <name>` - MCP server name (default: `btcp-mcp`)
- `-v, --version <ver>` - MCP server version (default: `0.1.0`)
- `-d, --debug` - Enable debug logging
- `-h, --help` - Show help message

### Environment Variables

- `BTCP_SERVER_URL` - BTCP server URL (overridden by `--url`)
- `BTCP_SESSION_ID` - BTCP session ID (overridden by `--session`)
- `BTCP_DEBUG` - Enable debug logging (set to `"true"` or `"1"`)

## Programmatic Usage

```typescript
import { createServer } from 'btcp-mcp';

const server = await createServer({
  btcp: {
    sessionId: 'my-session',
    serverUrl: 'http://localhost:8765',
    debug: true,
  },
  mcp: {
    name: 'my-browser-tools',
    version: '1.0.0',
  },
});

// Server is now running with stdio transport
// Connect via MCP client

// To stop:
await server.stop();
```

### Using the BTCP Agent Directly

```typescript
import { BTCPAgent } from 'btcp-mcp';

const agent = new BTCPAgent({
  sessionId: 'my-session',
  serverUrl: 'http://localhost:8765',
});

await agent.connect();

// List available tools
const tools = await agent.listTools();
console.log('Available tools:', tools);

// Call a tool
const result = await agent.callTool('click', {
  selector: '#my-button',
});
console.log('Result:', result);

agent.disconnect();
```

## How It Works

1. **Connection**: btcp-mcp connects to a BTCP server as an agent using SSE (Server-Sent Events) for receiving messages and HTTP POST for sending requests.

2. **Tool Discovery**: On startup, it fetches the list of available browser tools from the BTCP server.

3. **Tool Registration**: Each BTCP tool is registered as an MCP tool with its schema converted from JSON Schema to Zod format.

4. **Request Forwarding**: When an MCP client calls a tool, btcp-mcp forwards the request to the BTCP server and returns the result in MCP format.

5. **Live Updates**: When the BTCP server notifies of tool updates, btcp-mcp automatically refreshes its tool list.

## Architecture

```
btcp-mcp/
├── src/
│   ├── index.ts        # Main exports
│   ├── cli.ts          # CLI entry point
│   ├── server.ts       # MCP server implementation
│   ├── btcp-agent.ts   # BTCP agent client
│   ├── converter.ts    # BTCP ↔ MCP format conversion
│   └── types.ts        # Type definitions
├── package.json
├── tsconfig.json
└── README.md
```

## API Reference

### `createServer(config: BTCPMCPConfig): Promise<BTCPMCPServer>`

Creates and starts a new BTCP-MCP bridge server.

### `BTCPMCPServer`

- `start(): Promise<void>` - Start the server (called automatically by `createServer`)
- `stop(): Promise<void>` - Stop the server and disconnect from BTCP

### `BTCPAgent`

- `connect(): Promise<void>` - Connect to BTCP server
- `disconnect(): void` - Disconnect from BTCP server
- `isConnected(): boolean` - Check connection status
- `listTools(): Promise<BTCPTool[]>` - Get available tools
- `callTool(name, args): Promise<BTCPToolResult>` - Execute a tool
- `on(event, listener): void` - Subscribe to events
- `off(event, listener): void` - Unsubscribe from events

### Events

- `connect` - Connected to BTCP server
- `disconnect` - Disconnected from BTCP server
- `error` - Error occurred
- `reconnecting` - Attempting to reconnect
- `tools_updated` - Tool list was updated

## License

MIT

## Related Projects

- [btcp-specification](https://github.com/browser-tool-calling-protocol/btcp-specification) - BTCP protocol specification
- [btcp-server](https://github.com/browser-tool-calling-protocol/btcp-server) - BTCP server implementation
- [btcp-client](https://github.com/browser-tool-calling-protocol/btcp-client) - BTCP client library
- [btcp-chrome](https://github.com/browser-tool-calling-protocol/btcp-chrome) - Chrome extension for BTCP
- [@modelcontextprotocol/sdk](https://github.com/modelcontextprotocol/typescript-sdk) - MCP TypeScript SDK
