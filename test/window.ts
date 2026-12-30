import { Window as HappyWindow } from "happy-dom";

type Options = ConstructorParameters<typeof HappyWindow>[0];

/** A happy-dom page with the types of a browser window, which the code under test expects. */
export type Window = globalThis.Window & typeof globalThis & Pick<HappyWindow, "happyDOM">;
export const Window = HappyWindow as unknown as new (options?: Options) => Window;
