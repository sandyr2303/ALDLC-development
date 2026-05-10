// Preferences & extensions mock data — swap for real API responses

export type ExtensionCategory = 'Source Control' | 'Issue Tracker' | 'Communication' | 'Documentation'

export interface ConfigField {
  key: string; label: string
  type: 'text' | 'password' | 'email' | 'textarea'
  placeholder: string
}

export interface Extension {
  id: string; name: string; icon: string
  version: string; author: string
  description: string; category: ExtensionCategory
  enabled: boolean; toolCount: number; tools: string[]
  configFields: ConfigField[]
}

export interface KeyBinding { action: string; key: string }

export const EXTENSIONS: Extension[] = [
  {
    id: 'mcp-github', name: 'GitHub MCP', icon: '🐙', version: '1.2.0', author: 'Anthropic',
    description: 'Connect GitHub repositories for issue tracking, PR management, and code review workflows.',
    category: 'Source Control', enabled: true, toolCount: 6,
    tools: ['list_issues', 'get_issue', 'list_comments', 'search_issues', 'create_issue', 'list_prs'],
    configFields: [
      { key: 'owner', label: 'Repository Owner', type: 'text', placeholder: 'org-name' },
      { key: 'repo', label: 'Repository', type: 'text', placeholder: 'repo-name' },
      { key: 'token', label: 'GitHub Token', type: 'password', placeholder: 'ghp_...' },
    ],
  },
  {
    id: 'mcp-jira', name: 'Jira MCP', icon: '🎯', version: '2.0.1', author: 'Anthropic',
    description: 'Sync requirements from Jira projects and epics directly into spec drafts.',
    category: 'Issue Tracker', enabled: true, toolCount: 8,
    tools: ['list_issues', 'create_issue', 'update_issue', 'list_projects', 'get_epic', 'search', 'transition_issue', 'add_comment'],
    configFields: [
      { key: 'baseUrl', label: 'Jira Base URL', type: 'text', placeholder: 'https://org.atlassian.net' },
      { key: 'email', label: 'Email', type: 'email', placeholder: 'you@company.com' },
      { key: 'token', label: 'API Token', type: 'password', placeholder: 'API token from id.atlassian.com' },
      { key: 'project', label: 'Default Project Key', type: 'text', placeholder: 'PROJ' },
    ],
  },
  {
    id: 'mcp-slack', name: 'Slack MCP', icon: '💬', version: '1.5.2', author: 'Anthropic',
    description: 'Read signal threads, search channels, and post build/incident notifications back to Slack.',
    category: 'Communication', enabled: true, toolCount: 4,
    tools: ['read_channels', 'send_message', 'search', 'list_users'],
    configFields: [
      { key: 'token', label: 'Bot Token', type: 'password', placeholder: 'xoxb-...' },
      { key: 'signingSecret', label: 'Signing Secret', type: 'password', placeholder: 'Slack app signing secret' },
    ],
  },
  {
    id: 'mcp-notion', name: 'Notion MCP', icon: '📄', version: '1.1.0', author: 'Anthropic',
    description: 'Read product specs, PRDs, and decision logs from Notion workspaces.',
    category: 'Documentation', enabled: true, toolCount: 3,
    tools: ['read_page', 'search_pages', 'list_databases'],
    configFields: [
      { key: 'token', label: 'Integration Token', type: 'password', placeholder: 'secret_...' },
      { key: 'databaseId', label: 'Default Database ID', type: 'text', placeholder: 'Notion database ID' },
    ],
  },
  {
    id: 'mcp-gong', name: 'Gong MCP', icon: '📞', version: '0.9.3', author: 'Community',
    description: 'Transcribe sales and CS calls to extract feature requests and pain points from call recordings.',
    category: 'Communication', enabled: false, toolCount: 2,
    tools: ['list_calls', 'get_transcript'],
    configFields: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'Gong API key' },
      { key: 'apiSecret', label: 'API Secret', type: 'password', placeholder: 'Gong API secret' },
    ],
  },
  {
    id: 'mcp-gmail', name: 'Gmail MCP', icon: '📧', version: '1.0.4', author: 'Anthropic',
    description: 'Scan support and feedback email threads to surface user pain points.',
    category: 'Communication', enabled: false, toolCount: 3,
    tools: ['list_threads', 'read_thread', 'search_messages'],
    configFields: [
      { key: 'credentials', label: 'OAuth Credentials JSON', type: 'textarea', placeholder: 'Paste OAuth credentials JSON from Google Cloud Console' },
      { key: 'labelFilter', label: 'Label Filter', type: 'text', placeholder: 'feedback,support (comma-separated Gmail labels)' },
    ],
  },
  {
    id: 'mcp-linear', name: 'Linear MCP', icon: '⚡', version: '1.3.0', author: 'Community',
    description: 'Import Linear issues and cycles as requirement signals and link specs to Linear projects.',
    category: 'Issue Tracker', enabled: false, toolCount: 5,
    tools: ['list_issues', 'get_issue', 'list_cycles', 'create_issue', 'update_issue'],
    configFields: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'lin_api_...' },
      { key: 'teamId', label: 'Team ID', type: 'text', placeholder: 'Linear team ID' },
    ],
  },
  {
    id: 'mcp-confluence', name: 'Confluence MCP', icon: '📚', version: '0.8.1', author: 'Community',
    description: 'Pull documentation, ADRs, and RFCs from Confluence spaces into your knowledge base.',
    category: 'Documentation', enabled: false, toolCount: 4,
    tools: ['get_page', 'search_pages', 'list_spaces', 'get_page_children'],
    configFields: [
      { key: 'baseUrl', label: 'Confluence Base URL', type: 'text', placeholder: 'https://org.atlassian.net/wiki' },
      { key: 'email', label: 'Email', type: 'email', placeholder: 'you@company.com' },
      { key: 'token', label: 'API Token', type: 'password', placeholder: 'Atlassian API token' },
    ],
  },
]

export const KEYBINDINGS: KeyBinding[] = [
  { action: 'Command palette',      key: '⌘ K' },
  { action: 'New project',          key: '⌘ N' },
  { action: 'Jump to Requirements', key: '⌘ 1' },
  { action: 'Jump to Build',        key: '⌘ 2' },
  { action: 'Jump to Monitoring',   key: '⌘ 3' },
  { action: 'Search specs',         key: '⌘ F' },
  { action: 'Approve spec',         key: '⌘ ↩' },
  { action: 'Toggle settings',      key: '⌘ ,' },
  { action: 'Toggle sidebar',       key: '⌘ B' },
]

export const GENERAL_DEFAULTS = {
  defaultRequirementsView: 'split' as 'split' | 'map' | 'pipeline',
  defaultMonitoringView: 'list' as 'list' | 'topology',
  agentVerbosity: 'normal' as 'minimal' | 'normal' | 'verbose',
  autoApproveThreshold: 90,
  compactDensity: false,
}

export const NOTIFICATION_DEFAULTS = {
  emailOnIncident: true,
  emailOnApprovalRequired: true,
  emailOnBuildComplete: false,
  emailOnWeeklyDigest: true,
  browserOnIncident: true,
  browserOnApprovalRequired: true,
  browserOnBuildComplete: true,
  slackWebhookUrl: '',
}
