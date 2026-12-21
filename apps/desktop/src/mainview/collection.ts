import { checkpoint } from "./resume.ts";
/**
 * The window's access to the user's collection, which lives in the main process.
 */
import { Electroview } from "electrobun/view";
import type { AncheRPC } from "../shared/rpc.ts";

const rpc = Electroview.defineRPC<AncheRPC>({
	maxRequestTime: 125000,
	handlers: { requests: { checkpoint }, messages: {} },
});

// Constructing the Electroview connects this window to the main process.
// oxlint-disable-next-line no-new
new Electroview({ rpc });

export const collection = rpc.request;
