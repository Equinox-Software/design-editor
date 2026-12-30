// The messages at the edge of the window.

import { createToaster } from "../../ui/toaster.ts";
import { $ } from "./page.ts";

const toaster = createToaster($("#toast"));

export const toast = toaster.show;
export const focusToast = toaster.focus;
