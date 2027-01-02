# Requirements

A design can say which requirements, epics and user stories it covers. The
`Screens` > `Requirements` tab shows what is designed and what is still missing.
Requirements are written in the design itself or come from Jira and Confluence.

## Writing requirements

Type what the design has to do into the line at the top of the tab and press `Enter`. The
cursor stays there for the next one. Paste a list to add one requirement per line: bullets,
numbers and check boxes are left out, and a Markdown heading (`## Checkout`) names the group of
the lines below it.

Click a title to change it. `Details` holds what has to be true for the requirement to count as
done, and its group. Deleting a requirement also removes its links.

They are saved in the design, so they need neither a project nor a server:

```
requirement "R-1" title "Pay with a saved card" under "Checkout" details "The card form opens in place"
```

## Linking them to layers

- **On the canvas** - `Link on canvas` shows the canvas. Click every layer, or the title of
  every screen, that covers the requirement; a second click takes the link away. `Esc` or
  `Done` leads back to the list.
- **From a layer** - search the requirements in the inspector, or choose `Link a requirement…`
  in the menu of the layer. What nothing covers yet comes first. A text that is not found
  becomes a new requirement, and a key of Jira is linked as it is.
- **From the list** - `Link selection` links the selected layers, and `New screen` adds a screen
  for the requirement.

A badge on the canvas shows what a layer or screen covers. The preview and exported pictures
leave it out. The design keeps the reference only:

```
frame "Checkout" 0 0 375 812 {
  tracks "R-1"
  tracks "SHOP-12"
}
```

A layer can have several `tracks` lines, and so can a [user story](screens.md#user-stories).
References are passed on to agents, with the title and the details of your own requirements, and
appear in the [PDF](pdf-export.md).

## In a pipeline

`slate requirements` tells the same on the command line, and `requirements_list` tells it to [agents](agents.md#the-mcp-server):

```sh
bun run slate requirements shop.slate              # a list with the layers that cover each
bun run slate requirements shop.slate --json       # the same for other programs
bun run slate requirements shop.slate --fail-open  # exits 1 while something is not designed
```

Requirements written in the design are always counted. Those of Jira and Confluence are when the file belongs to a project
that tracks them and Slate is connected on that machine. Otherwise the answer says what is missing.

## Jira and Confluence

`Connect` in the `Requirements` tab, or in the settings under `Connections`, leads through it:

1. **Site** - paste any link from your Jira or Confluence Cloud, or type its address. Slate checks that it exists.
2. **Sign in** - your email and an API token. The dialog links to the page where Atlassian creates one, and says
   what to do there. Tokens with and without scopes work.
3. **What to track** - search epics, projects and pages by name or key, or paste a link or a JQL query. An epic
   brings everything below it.

What was read is kept for two minutes; the button beside the search reads it again and tells when that last happened.
When a source cannot be read, or a query is wrong, the tab names it and still shows the others. When the token
has expired, it asks you to sign in again. Up to 5,000 issues of a source are read.

Slate only reads. The token is stored in `~/.config/slate/atlassian.json` on the
machine the editor runs on (`SLATE_ATLASSIAN_FILE` names another file). It is never sent to the page or saved
in a project, and only Atlassian sites ever get it. `Disconnect` deletes it. The
connection can only be used from the machine the editor runs on.

Titles and statuses always come from Jira and Confluence. Titles from Jira can contain names of
customers or colleagues. Keep that in mind before you share an exported document.
