// Text the user copies into their AI tools to reach their Breadbox database
// through Supabase's official MCP server (https://supabase.com/docs/guides/getting-started/mcp).

export const mcpUrl = (ref: string) => `https://mcp.supabase.com/mcp?project_ref=${ref}&features=database,docs`;

export const claudeCodeCommand = (ref: string) => `claude mcp add --transport http supabase "${mcpUrl(ref)}"`;

export const codexCommand = (ref: string) => `codex mcp add supabase --url "${mcpUrl(ref)}"\ncodex mcp login supabase`;

export const geminiCommand = (ref: string) => `gemini mcp add -t http supabase "${mcpUrl(ref)}"`;

/** Short "house rules" to paste at the start of a chat. The full rules live in the database too. */
export const AI_RULES = `You can use my Breadbox parts inventory through the Supabase MCP connector.
Before anything else, run: select value from breadbox_meta where key = 'ai_guide';
and follow those rules. In short:
- What I own and what is free: the "inventory" view (quantity, reserved, available, used_in).
- My projects: the "project_overview" view. Ideas reserve nothing; building/finished projects reserve their parts.
- Link parts to projects with set_project_part(project_id, part_id, quantity).
- Check for duplicates with find_similar_parts(name, model) before adding a part.
- Ask me before deleting anything. Never drop, truncate or alter tables.`;
