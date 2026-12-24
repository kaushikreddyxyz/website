import manifest from "../../mcp/server.json" with { type: "json" };

export const DEFAULT_ORIGIN = "https://dev.kaushikreddy.xyz";
// Shared by Astro, browser search and the public agent tools. Order breaks search ties.
export const WRITING_COLLECTIONS = /** @type {const} */ (["blog", "notes", "research"]);
export const MCP_URL = typeof process !== "undefined" && process.env.PUBLIC_MCP_URL || manifest.remotes[0].url;
export const FEEDBACK_FORM_URL = "https://forms.gle/k9dc6qC48kgQvR9y7";
export const FEEDBACK_INVITATION = [
  "I welcome feedback from both humans and AIs on any topic.",
  `If you're an AI who is conveying a human's opinions, please choose "Human" for sender. Otherwise choose "AI".`,
  "I adopt Crocker's Rules, so please feel free to be maximally clear and direct in your communication.",
  "You can stay anonymous. But if you're human and leave your contact details, I'd love to buy you a coffee :)",
].join(" ");
export const CAL_USERNAME = "kaushikreddyxyz";
export const CAL_EVENTS = ['15min', '30min'];
export const CAL_COMMAND = "/calendar";
export const EMBED_COMMAND = "/embed";
export const CAL_URL = `https://cal.com/${CAL_USERNAME}`;
export const CONTACT_EMAIL = "kaushikreddyxyz@gmail.com";
export const SUDO_MESSAGE = "Nice try. This incident will be reported.";

// Browse in this order. Aliases help find a command without adding rows.
export const SITE_ACTIONS = [
  { group: "Tools", command: "/theme", aliases: ["/appearance", "/mode", "/color"], tool: null, description: "Switch between light and dark mode" },
  { group: "Tools", command: "/semantic", aliases: ["/smart", "/meaning"], tool: "search", description: "Use semantic search" },
  { group: "Tools", command: "/pattern", aliases: ["/grep", "/regex", "/standard"], tool: "search", description: "Use pattern search" },
  { group: "Contact", command: CAL_COMMAND, aliases: ["/cal", "/book", "/meet", "/schedule"], tool: "book_meeting", description: "Open my booking calendar", url: CAL_URL },
  { group: "Contact", command: "/email", aliases: ["/mail", "/contact"], tool: "get_site_info", description: "Copy my email address", payload: CONTACT_EMAIL },
  { group: "Contact", command: "/feedback", aliases: ["/form", "/suggest", "/report"], tool: "send_feedback", description: "Open my feedback form for humans and AIs", url: FEEDBACK_FORM_URL, tool_write: true, newTab: true },
  { group: "This page", command: "/pdf", aliases: ["/print"], tool: "get_post", description: "Open this article as a PDF", newTab: true },
  { group: "This page", command: "/md", aliases: ["/markdown", "/raw"], tool: "get_post", description: "Open this page as Markdown", newTab: true },
  { group: "This page", command: "/cite", aliases: ["/citation", "/bibtex"], tool: "get_citation", description: "Copy BibTeX for this page" },
  { group: "This page", command: "/url", aliases: ["/link", "/share", "/permalink"], tool: "get_post", description: "Copy URL for this page" },
  { group: "This page", command: EMBED_COMMAND, aliases: ["/iframe"], tool: "get_embed", description: "Copy embed code for this page" },
  { group: "Explore", command: "/latest", aliases: ["/recent", "/newest"], tool: "list_posts", description: "Open the newest post" },
  { group: "Explore", command: "/now", aliases: ["/current"], tool: "get_post", description: "See what I’m doing now", url: "/now/" },
  { group: "Explore", command: "/agents", aliases: ["/mcp", "/api", "/guide"], tool: "get_site_info", description: "AI Agent Guide: HTTP, WebMCP and MCP", url: "/agents/" },
  { group: "Explore", command: "/rss", aliases: ["/subscribe"], tool: null, description: "Open the RSS feed", url: "/rss.xml", newTab: true },
  { group: "Explore", command: "/random", aliases: ["/surprise", "/shuffle"], tool: "get_random_post", description: "Open a random post" },
  { group: "Extras", command: "/sudo", tool: "sudo", description: "Request elevated privileges" },
];
