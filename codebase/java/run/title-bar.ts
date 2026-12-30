// The entries of the title bar, which code registers under an id and changes later.

import { type PageAction, UNKNOWN_PICTURE } from "../widgets.ts";
import { isTagged, shown, Unknown, type Value } from "./values.ts";

export const ACTION_CALL = /ActionConfiguration$|^setAction(Visible|Enabled)$/;

/** What the methods of one entry do. */
export function configureAction(action: PageAction, name: string, [value]: Value[]): Value {
  switch (name) {
    case "setTitle":
      action.title = shown(value);
      return action;
    case "setImage":
      action.picture = isTagged(value, "picture") ? value : UNKNOWN_PICTURE;
      return action;
    case "setVisible":
      if (typeof value === "boolean") action.visible = value;
      return action;
    case "setEnabled":
      if (typeof value === "boolean") action.enabled = value;
      return action;
    case "setPlacementPriority":
      action.isInMenu = value instanceof Unknown && value.label === "LOW";
      return action;
    case "getId":
      return action.id;
    default:
      return new Unknown(name);
  }
}

/** The registry of the entries, which pages and the app share. */
export class TitleBar {
  actions: PageAction[] = [];

  call(name: string, [first, second]: Value[]): Value {
    if (isTagged(first, "action")) {
      if (name.startsWith("add")) this.actions = [...this.actions.filter((entry) => entry.id !== first.id), first];
      return undefined;
    }
    const id = shown(first);
    const action = this.actions.find((entry) => entry.id === id) ?? null;
    if (name.startsWith("remove")) this.actions = this.actions.filter((entry) => entry !== action);
    if (action && name === "setActionVisible" && typeof second === "boolean") action.visible = second;
    if (action && name === "setActionEnabled" && typeof second === "boolean") action.enabled = second;
    return name.startsWith("get") ? action : undefined;
  }
}
