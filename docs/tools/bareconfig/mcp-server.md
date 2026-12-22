---
layout: default
title: "AI Assistant (MCP)"
parent: "bareConfig User Manual"
nav_order: 4
permalink: /tools/bareconfig/mcp-server/
---

# AI Assistant (MCP — Desktop Only)

On desktop builds, `bareConfig` includes a built-in Model Context Protocol (MCP) server so AI coding assistants can inspect connected boards, read telemetry, tune parameters, scan sensors, and back up or restore runtime INI profiles.

---

## 1. Starting the MCP Server

- **GUI Mode:** Launch `bareConfig` normally and click the **MCP** button in the top bar to start the local HTTP/SSE endpoint at `http://127.0.0.1:8765/sse`.
- **Headless Mode (stdio):** Run `bareconfig --mcp`.

---

## 2. Client Configuration

Add the following to your AI client's MCP configuration:

```json
{
  "mcpServers": {
    "bareconfig": {
      "url": "http://127.0.0.1:8765/sse",
      "command": "bareconfig",
      "args": ["--mcp"]
    }
  }
}
```

---

## 3. Available Capabilities

Through MCP, your assistant can:
- Connect to hardware buses or the built-in simulator and scan for actuator nodes.
- Read live telemetry and inspect or update control-table parameters.
- Trigger on-demand sensor scans and assign discovered sensors to motor slots.
- Run the 6-stage **1-Click Auto-Calibrate** wizard (`bareconfig_auto_calibrate`) and host-side `f64` kinematic model fitting (`bareconfig_fit_kinematics`).
- Validate `.cfg` files and back up or restore `{board_name}-{profile_name}.cfg` runtime profiles.
- Commit settings to Flash or trigger emergency stop.
