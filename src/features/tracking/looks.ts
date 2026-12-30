// Looks that several parts of the Requirements tab share.

/** A group that can be folded, with its title and its rows. */
export const FOLD = "border border-base-300 rounded-lg";
export const FOLD_TITLE =
  "flex items-center gap-2 py-2 px-3 cursor-pointer text-base font-semibold before:flex-none before:size-1.25 before:my-0 before:mr-0.75 before:ml-px before:border-r-[1.5px] before:border-r-muted before:border-b-[1.5px] before:border-b-muted before:-rotate-45 [[open]>&]:before:rotate-45";
export const FOLD_NAME = "track-title flex-initial min-w-0";
export const FOLD_ROWS = "m-0 p-0 list-none";
export const COUNT = "track-count flex-none text-muted text-sm font-normal [&.warning]:text-warning";

export const ROW = "track-item flex flex-wrap items-center gap-y-1 gap-x-2.5 py-1.75 px-3 border-t border-t-base-300 text-base";
export const ROW_TITLE = "track-title flex-[1_1_200px] min-w-0";
export const REMARK = "track-note m-0 text-muted text-sm leading-[1.5]";
