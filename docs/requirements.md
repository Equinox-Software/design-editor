# Requirements from Jira and Confluence

A design can say which epics, user stories and requirements it covers. The
`Screens` > `Requirements` tab shows what is designed and what is still missing.

## Connecting

1. Open the `Requirements` tab and enter the address of your Atlassian Cloud site,
   your email and an API token. The panel links to the page where Atlassian creates one.
2. Add what the project is about: an epic (`SHOP-12`), a whole project (`SHOP`), a
   Confluence page (its address) or a JQL query.

Slate only reads. The token is stored in `~/.config/slate/atlassian.json` on the
machine the editor runs on (`SLATE_ATLASSIAN_FILE` names another file). It is never sent to the page or saved
in a project, and only Atlassian sites ever get it. `Disconnect` deletes it. The
connection can only be used from the machine the editor runs on.

## Tracking

Connect a layer or a whole screen to a requirement in the inspector or in the tab. The
design keeps the reference only; titles and statuses come from Jira and Confluence:

```
frame "Checkout" 0 0 375 812 {
  tracks "SHOP-12"
}
```

A layer can have several `tracks` lines, and so can a [user story](screens.md#user-stories).
References are passed on to agents and appear in the [PDF](pdf-export.md).

Titles from Jira can contain names of customers or colleagues. Keep that in mind before
you share an exported document.
