// Looks that more than one file gives its elements.

/** Buttons of which one is chosen. */
export const SEGMENTS =
  "seg flex bg-base-200 rounded-lg p-0.5 gap-0.5 [&_button]:flex-1 [&_button]:inline-flex [&_button]:items-center [&_button]:justify-center [&_button]:border-0 [&_button]:bg-transparent [&_button]:py-0.75 [&_button]:px-1 [&_button]:rounded-[calc(var(--radius-lg)_-_2px)] [&_button]:text-sm [&_button]:text-muted [&_button]:whitespace-nowrap [&_button.active]:bg-base-100 [&_button.active]:text-base-content [&_button.active]:ring [&_button.active]:ring-base-300 [&_button_.glyph]:size-3.5 [&_button]:control-motion [&_button]:press";
const FIELD_LOOK =
  "field flex items-center gap-1.25 bg-base-200 rounded-lg min-h-7 py-0.75 px-2 text-sm min-w-0 hover:bg-row-hover focus-within:bg-base-100 focus-within:shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--accent)_62%,transparent)] [&>span]:text-muted [&>span]:text-xs [&>span]:flex-none [&_input]:border-0 [&_input]:bg-transparent [&_input]:min-w-0 [&_input]:text-sm [&_input]:py-px [&_input]:px-0 [&_input]:outline-none [&_input[type=color]]:size-4 [&_input[type=color]]:p-0 [&_input[type=color]]:border-0 [&_input[type=color]]:rounded-sm [&_input[type=color]]:bg-transparent [&_input[type=color]]:flex-none [&_input[type=color]]:cursor-pointer [&_input[type=color]::-webkit-color-swatch-wrapper]:p-0 [&_input[type=color]::-webkit-color-swatch]:border [&_input[type=color]::-webkit-color-swatch]:border-hairline [&_input[type=color]::-webkit-color-swatch]:rounded-sm [&_input[type=number]]:[appearance:textfield] [&_input[type=number]]:tabular-nums [&_input[type=number]::-webkit-inner-spin-button]:hidden [&_select]:border-0 [&_select]:bg-transparent [&_select]:text-sm [&_select]:w-full [&_select]:outline-none pointer-coarse:py-1.75 pointer-coarse:px-2 pointer-coarse:[&_input]:text-lg pointer-coarse:[&_select]:text-lg";
/** A label with the control it names, on one line. */
export const FIELD = `${FIELD_LOOK} [&_input]:w-full`;
/** A checkbox with its label behind it. */
export const CHECKBOX_FIELD = `${FIELD_LOOK} checkbox-field cursor-pointer [&_input]:w-auto [&_input]:flex-none`;
/** A setting: what it is on the left, its control on the right. */
export const SETTINGS_ROW =
  "settings-row flex items-center justify-between gap-4.5 min-h-10.5 py-1.75 px-0 text-base [.settings-row+&]:border-t [.settings-row+&]:border-t-base-300/60";
/** The name and the hint of a setting. */
export const SETTINGS_LABEL =
  "min-w-0 [.settings-card_&]:flex-[1_1_200px] [.settings-card_.wide>&]:flex-none [&_small]:block [&_small]:max-w-[52ch] [&_small]:mt-0.5 [&_small]:text-muted [&_small]:text-sm [&_small]:leading-[1.45] [.settings-row.off_&]:opacity-55";
/** The key of a requirement, which leads to its page. */
export const SOURCE_LINK = "flex-none min-w-17 text-primary font-mono text-sm no-underline whitespace-nowrap hover:underline [.track-options_&]:min-w-8.5";
/** What a list says in place of its rows. */
export const LIST_NOTE =
  "text-muted text-sm py-2 px-0.5 [&.error]:text-error [.projects-error_&]:[&.error]:p-0 [.projects-error_&]:[&.error]:leading-[1.45] [.code-foot_&]:flex-[1_1_100%] [.code-foot_&]:p-0";
/** When a version was saved. */
export const HISTORY_TIME =
  "flex-none text-xs text-muted tabular-nums [.history-version-head_&]:w-10 [.history-version-head_&]:text-muted [.history-version-head_&]:tabular-nums";
/** Something that is attached and can be taken off. */
export const CHIP =
  "inline-flex items-center max-w-45 rounded-lg bg-primary-soft text-primary text-xs [&_button]:border-0 [&_button]:bg-transparent [&_button]:[color:inherit] [&_button]:text-[inherit] [.track-field-box_&]:max-w-full [.track-places_&]:max-w-full";
/** The name in a chip. */
export const CHIP_NAME = "agent-tag-name min-w-0 py-0.5 px-1.5 truncate";
/** The button in a chip that takes it off. */
export const CHIP_REMOVE = "min-w-6 min-h-6 -my-0.75 p-0";
/** Only for screen readers. */
export const SR_ONLY = "sr-only absolute size-px p-0 -m-px overflow-hidden [clip:rect(0,0,0,0)] whitespace-nowrap";
/** An explanation among the fields of the edit card. */
export const NOTE = "my-1.5 mx-0 text-muted text-sm leading-[1.45]";
/** The buttons below a section of the edit card. */
export const SECTION_ACTIONS = "flex gap-1.5 pt-2 pb-2.5 px-3 border-t border-t-base-300 [&_button]:flex-auto [&_button]:whitespace-nowrap [&_button]:px-1.5";
/** What the bar of a view says about its content. */
export const SUMMARY =
  "overview-summary [#subtabs~&]:flex-[0_1000_auto] [#subtabs~&]:min-w-0 [#subtabs~&]:overflow-hidden [#subtabs~&]:text-ellipsis [#subtabs~&]:whitespace-nowrap text-muted font-sans text-sm max-sm:[#subtabs:not(.hidden)~&]:hidden [&.alert]:py-0.75 [&.alert]:px-2.25 [&.alert]:text-sm [&.alert]:items-center [&.alert]:whitespace-normal";
/** Where the code of a project is. */
export const CODEBASE_PATH =
  "codebase-path flex-[1_1_0] min-w-0 py-0.5 px-1.5 rounded-sm bg-base-100/70 font-mono text-xs text-base-content truncate [.project-live-value_&]:flex-[1_1_100%] [.project-live-value_&]:order-3 [.project-git_&]:text-base-content [.project-git_&]:no-underline [.project-git_&]:hover:underline";
/** The short id of a version. */
export const HISTORY_HASH =
  "history-hash [.history-holder_&]:flex-none [.history-holder_&]:py-px [.history-holder_&]:px-1.25 [.history-holder_&]:rounded-sm [.history-holder_&]:bg-base-200 [.history-holder_&]:text-muted [.history-holder_&]:font-mono [.history-holder_&]:text-xs [.history-holder_&]:leading-[1.5]";
/** What a dialog says about its last action. */
export const DIALOG_STATUS =
  "dialog-status flex-1 min-w-0 m-0 text-muted text-sm [&.alert]:py-0.75 [&.alert]:px-2.25 [&.alert]:text-sm [&.alert]:items-center [&.alert]:whitespace-normal";
/** A list of actions over the page. */
export const MENU =
  "island menu hidden bg-base-100 border border-field-line rounded-xl shadow-island fixed z-50 min-w-52.5 p-1.25 [&_button]:flex [&_button]:items-center [&_button]:justify-between [&_button]:gap-6 [&_button]:w-full [&_button]:py-1.5 [&_button]:px-2.25 [&_button]:border-0 [&_button]:rounded-lg [&_button]:bg-transparent [&_button]:text-base [&_button]:text-left [&_button:not(:disabled)]:hover:bg-primary-soft [&_button:not(:disabled)]:hover:outline-none [&_button]:focus-visible:bg-primary-soft [&_button]:focus-visible:outline-none [&_button]:disabled:opacity-40 [&_button]:disabled:cursor-default [&_kbd]:font-sans [&_kbd]:text-xs [&_kbd]:text-muted";
/** The head of the edit card. */
export const CARD_TITLE =
  "insp-title sticky top-0 z-5 flex items-center gap-0.5 py-2 pr-2 pl-3 border-b border-b-base-300 bg-base-100 [&>.glyph]:flex-none [&>.glyph]:size-3.75 [&>.glyph]:text-primary [&_.btn]:flex-none [&_.btn]:text-muted [&_.btn]:hover:text-base-content [&_.btn[aria-pressed=true]]:text-base-content";
/** The name in the head of the edit card. */
export const CARD_NAME =
  "flex-1 min-w-0 py-1 px-1.5 rounded-lg bg-transparent text-base-content text-base font-semibold text-ellipsis hover:bg-base-200 focus:bg-base-200";
/** What a framework does not have. */
export const FRAMEWORK_MISSING =
  "framework-missing block text-xs leading-[1.4] text-warning max-h-[34dvh] mt-0 mb-3 mx-0 p-0 overflow-auto border border-base-300 rounded-lg list-none [&_li]:grid [&_li]:grid-cols-[minmax(0,1fr)_auto] [&_li]:gap-y-px [&_li]:gap-x-2.5 [&_li]:py-1.75 [&_li]:px-2.5 [&_li]:text-base [&_li+li]:border-t [&_li+li]:border-t-hairline [&_small]:col-span-full [&_small]:wrap-anywhere [&_small]:text-muted";
