// The settings of what the editor is connected to: Jira and Confluence, and coding agents.

import type { AgentInfo } from "../../api/agents.ts";
import type { Connection } from "../../api/atlassian.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { claudeControls } from "./claude-settings.ts";
import { type AtlassianSettings, type Card, elementRow, type Section, type SettingsSources } from "./settings-model.ts";

const STATE = "inline-flex items-center gap-1.75 text-muted text-sm before:size-1.75 before:rounded-full";

/** Whether something is connected, as a dot and a word. */
const stateOf = (isOn: boolean, text: string): HTMLElement => el("span", `${STATE} ${isOn ? "on before:bg-success" : "before:bg-line-strong"}`, text);

const claudeCommand = ({ mcp }: AgentInfo): string =>
  `claude mcp add --scope user slate-layout -- ${[mcp.command, ...mcp.args].map((part) => (/[\s\\]/.test(part) ? `"${part}"` : part)).join(" ")}`;

/** Ways to give another coding agent the MCP server of the editor. */
function mcpSetups({ mcp }: AgentInfo): Array<{ label: string; hint: string; what: string; text: string }> {
  const server = { command: mcp.command, args: mcp.args };
  return [
    {
      label: "T3 Code",
      hint: m.settings_mcp_t3_hint(),
      what: m.settings_copy_message(),
      text: `Add this MCP server for the agents of T3 Code, under the name "slate-layout":\n\n${JSON.stringify(server, null, 2)}`,
    },
    {
      label: m.settings_mcp_other(),
      hint: m.settings_mcp_other_hint(),
      what: m.settings_copy_settings(),
      text: JSON.stringify({ mcpServers: { "slate-layout": server } }, null, 2),
    },
  ];
}

const productsOf = ({ jira, confluence }: Connection): string =>
  [...(jira === false ? [] : ["Jira"]), ...(confluence === false ? [] : ["Confluence"])].join(", ");

function atlassianControl({ connection, connect, disconnect, openRequirements }: AtlassianSettings): HTMLElement {
  const box = el("div", "flex flex-wrap items-center justify-end gap-y-2 gap-x-2.5 max-sm:justify-start");
  if (!connection?.connected) {
    box.append(stateOf(false, m.claude_not_connected()), button("btn btn-primary btn-sm", m.track_connect(), connect));
    return box;
  }
  box.append(
    stateOf(true, m.settings_jira_connected({ site: connection.site ?? "", products: productsOf(connection) })),
    button("btn btn-outline btn-sm", m.settings_open_requirements(), openRequirements),
    glyphButton("btn btn-outline btn-sm", "unlink", m.track_disconnect(), m.track_disconnect(), disconnect),
  );
  return box;
}

function agentCards(found: AgentInfo, copy: SettingsSources["copy"]): Card[] {
  const claude = claudeControls(() => copy?.(claudeCommand(found), "Claude Code"));
  const setups = mcpSetups(found).map(({ label, hint, what, text }) =>
    elementRow(
      m.settings_mcp_for({ label }),
      hint,
      glyphButton("btn btn-outline btn-sm", "copy", what, what, () => copy?.(text, label)),
    ),
  );
  const t3 = stateOf(found.t3, found.t3 ? m.settings_t3_found() : m.settings_t3_missing());
  return [
    {
      title: "Claude Code",
      rows: [elementRow(m.claude_slate(), m.claude_slate_hint(), claude.slate), elementRow(m.claude_atlassian(), m.claude_atlassian_hint(), claude.atlassian)],
    },
    { title: m.settings_agents_title(), rows: [elementRow(m.settings_t3(), m.settings_t3_hint(), t3), ...setups] },
  ];
}

/** Null on a page that is hosted elsewhere, which can connect nothing. */
export function connectionsSection({ atlassian, agents, copy }: SettingsSources): Section | null {
  const found = agents?.();
  if (!found) return null;
  const jira = atlassian?.();
  const cards: Card[] = jira ? [{ rows: [elementRow(m.settings_jira_title(), m.settings_jira_row_hint(), atlassianControl(jira))] }] : [];
  return { id: "connections", title: m.settings_connections_title(), glyph: "link", cards: [...cards, ...agentCards(found, copy)] };
}
